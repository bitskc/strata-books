import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/settings", () => ({ getSetting: vi.fn() }));

import {
  GeminiTTSDriver,
  GeminiQuotaError,
  GEMINI_CHUNK_CHARS,
  GEMINI_STYLE,
  GEMINI_SLEEP_STYLE,
  decodeGeminiAudio,
  durationLooksWrong,
  findGeminiAudio,
  geminiErrorDetail,
  resolveGeminiVoice,
  type DecodedAudio,
} from "@/lib/pipeline/tts-gemini";
import { chunkText } from "@/lib/pipeline/chunk";

const b64 = (b: Buffer) => b.toString("base64");
const KEY = "AIza-secret-key";

/** An "MP3" of N seconds at 128 kbps CBR (16 000 B/s). */
const mp3 = (secs: number) => Buffer.alloc(Math.round(secs * 16000), 1);

function okResponse(pcm = Buffer.from([1, 2, 3, 4])) {
  return new Response(
    JSON.stringify({ steps: [{ content: [{ type: "audio", data: b64(pcm), mime_type: "audio/L16;rate=24000" }] }] }),
    { status: 200 }
  );
}

function driver(overrides: Partial<ConstructorParameters<typeof GeminiTTSDriver>[0]> = {}) {
  const fetchMock = vi.fn(async () => okResponse());
  const encode = vi.fn(async (_a: DecodedAudio) => mp3(3));
  const d = new GeminiTTSDriver({
    fetch: fetchMock as unknown as typeof fetch,
    getKey: async () => KEY,
    getModel: async () => "gemini-3.8-flash-lite-tts",
    encode,
    sleep: async () => {},
    ...overrides,
  });
  return { d, fetchMock, encode };
}

describe("voice mapping", () => {
  it("maps Strata keys and accepts raw Gemini names case-insensitively", () => {
    expect(resolveGeminiVoice("adam")).toBe("Rasalgethi");
    expect(resolveGeminiVoice("rachel")).toBe("Sulafat");
    expect(resolveGeminiVoice("charon")).toBe("Charon");
    expect(resolveGeminiVoice("Puck")).toBe("Puck");
    expect(resolveGeminiVoice("nonsense")).toBe("Rasalgethi");
  });
});

describe("audio decoding", () => {
  it("treats unlabelled bytes as PCM even if the first bytes look like an MPEG frame sync", () => {
    const pcm = Buffer.from([0xff, 0xfb, 0x10, 0x00]);
    const out = decodeGeminiAudio({ type: "audio", data: b64(pcm) });
    expect(out.kind).toBe("pcm");
    expect(out.rate).toBe(24000);
  });

  it("reads rate/channels from mime_type and passes real containers through", () => {
    expect(decodeGeminiAudio({ type: "audio", data: b64(Buffer.from([0, 0])), mime_type: "audio/L16;rate=16000;channels=2" })).toMatchObject({ rate: 16000, channels: 2 });
    expect(decodeGeminiAudio({ type: "audio", data: b64(Buffer.from("RIFFxxxx")) }).kind).toBe("wav");
    expect(decodeGeminiAudio({ type: "audio", data: b64(Buffer.from("ID3\u0003xxx")) }).kind).toBe("mp3");
  });

  it("refuses junk base64, Ogg/FLAC and impossible formats", () => {
    expect(() => decodeGeminiAudio({ type: "audio", data: "not base64!!" })).toThrow(/base64/);
    expect(() => decodeGeminiAudio({ type: "audio", data: b64(Buffer.from("OggS...")) })).toThrow(/Ogg/);
    expect(() => decodeGeminiAudio({ type: "audio", data: b64(Buffer.from([0, 0])), sample_rate: 5 })).toThrow(/impossible/);
  });

  it("finds a nested audio block, last one winning", () => {
    const body = { steps: [{ content: [{ type: "audio", data: "AAAA" }] }, { content: [{ type: "audio", data: "BBBB" }] }] };
    expect(findGeminiAudio(body)?.data).toBe("BBBB");
    expect(findGeminiAudio({ steps: [] })).toBeNull();
  });
});

describe("request shape", () => {
  it("sends the text verbatim with style out-of-band, voice+model, key only in a header", async () => {
    const { d, fetchMock } = driver();
    await d.synthesize({ text: "Call me Ishmael.", voice: "adam" });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).not.toContain(KEY);
    expect((init.headers as Record<string, string>)["x-goog-api-key"]).toBe(KEY);
    const body = JSON.parse(init.body as string);
    expect(body.model).toBe("gemini-3.8-flash-lite-tts");
    expect(body.generation_config.speech_config).toEqual([{ voice: "Rasalgethi" }]);
    const part = body.input[0].content[0];
    expect(part.text).toBe("Call me Ishmael."); // no in-text direction
    expect(part.annotations).toEqual([{ type: "speech_metadata", style: GEMINI_STYLE }]);
  });

  it("uses the sleep style for pace=sleep", async () => {
    const { d, fetchMock } = driver();
    await d.synthesize({ text: "Goodnight.", voice: "adam", pace: "sleep" });
    const body = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(body.input[0].content[0].annotations[0].style).toBe(GEMINI_SLEEP_STYLE);
  });

  it("fails clearly without a key", async () => {
    const { d, fetchMock } = driver({ getKey: async () => undefined });
    await expect(d.synthesize({ text: "x", voice: "adam" })).rejects.toThrow("GEMINI_API_KEY not set");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("chunking and cues", () => {
  it("chunks at ~6.5k chars on sentence boundaries, keeps order, and cues carry measured durations", async () => {
    const sentence = "The quick brown fox jumps over the lazy dog. ";
    const text = sentence.repeat(400); // ~18k chars → 3 chunks
    const chunks = chunkText(text, GEMINI_CHUNK_CHARS);
    expect(chunks.length).toBe(3);
    expect(chunks.every((c) => c.length <= GEMINI_CHUNK_CHARS && c.endsWith("."))).toBe(true);

    const encode = vi.fn(async () => mp3(100));
    const { d } = driver({ encode });
    const { buffer, cues } = await d.synthesizeWithCues({ text, voice: "adam" });
    expect(cues.map((c) => c.text)).toEqual(chunks);
    expect(cues.map((c) => c.durationSecs)).toEqual([100, 100, 100]); // measured from bytes, not estimated from text
    expect(buffer.length).toBe(3 * 100 * 16000);
  });

  it("preserves chunk order even when later chunks finish first", async () => {
    const text = "Sentence one. ".repeat(1200); // 3 chunks, all in flight at once
    // The first encode is held open until the last one has finished.
    let releaseFirst!: () => void;
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    let started = 0;
    let finished = 0;
    const encode = vi.fn(async () => {
      const mine = ++started;
      if (mine === 1) await firstGate;
      const tagged = Buffer.alloc(16000 * 3, mine); // 3s, tagged by start order
      finished++;
      if (finished === 2) releaseFirst(); // chunks 2 and 3 done → let chunk 1 finish last
      return tagged;
    });
    const { d } = driver({ encode });
    const { buffer } = await d.synthesizeWithCues({ text, voice: "adam" });
    expect(buffer[0]).toBe(1); // chunk 1's bytes lead despite finishing last
    expect(buffer[16000 * 3]).toBe(2);
    expect(buffer[16000 * 6]).toBe(3);
  });
});

describe("errors, retries and the duration guard", () => {
  it("429 throws GeminiQuotaError with retry-after, scrubbed of the key, and is not retried", async () => {
    const res = new Response(JSON.stringify({ error: { message: `quota for ${KEY} exceeded` } }), {
      status: 429,
      headers: { "retry-after": "42" },
    });
    const { d, fetchMock } = driver({ fetch: vi.fn(async () => res) as unknown as typeof fetch });
    const err = await d.synthesize({ text: "x", voice: "adam" }).catch((e) => e);
    expect(err).toBeInstanceOf(GeminiQuotaError);
    expect(err.retryAfterSecs).toBe(42);
    expect(err.message).not.toContain(KEY);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("retries a 5xx once, then succeeds", async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(new Response("{}", { status: 503 }))
      .mockResolvedValueOnce(okResponse());
    const { d } = driver({ fetch: f as unknown as typeof fetch });
    await expect(d.synthesize({ text: "hello there", voice: "adam" })).resolves.toBeInstanceOf(Buffer);
    expect(f).toHaveBeenCalledTimes(2);
  });

  it("a 4xx is final with a scrubbed message", async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ error: { message: `API key ${KEY} not valid` } }), { status: 400 }));
    const { d } = driver({ fetch: f as unknown as typeof fetch });
    const err = await d.synthesize({ text: "x", voice: "adam" }).catch((e) => e);
    expect(err.message).toContain("400");
    expect(err.message).not.toContain(KEY);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("discards a runaway-long take and retries once; fails if it repeats", async () => {
    // 20 chars of text can't take 60s to say
    const encode = vi.fn().mockResolvedValueOnce(mp3(60)).mockResolvedValueOnce(mp3(2));
    const { d } = driver({ encode });
    const { cues } = await d.synthesizeWithCues({ text: "Short line of text.", voice: "adam" });
    expect(cues[0].durationSecs).toBe(2);
    expect(encode).toHaveBeenCalledTimes(2);

    const always = vi.fn(async () => mp3(60));
    await expect(driver({ encode: always }).d.synthesize({ text: "Short line of text.", voice: "adam" })).rejects.toThrow(/implausibly long/);
  });

  it("duration guard bounds", () => {
    expect(durationLooksWrong(1400, 100)).toBe(false); // exactly expected pace
    expect(durationLooksWrong(1400, 100 * 1.4 + 5)).toBe(true);
    expect(durationLooksWrong(14, 5)).toBe(false); // short text gets +4s slack
  });

  it("geminiErrorDetail scrubs the key and caps length", () => {
    const body = JSON.stringify({ error: { message: `bad ${KEY} ${"x".repeat(500)}` } });
    const out = geminiErrorDetail(body, KEY);
    expect(out).not.toContain(KEY);
    expect(out.length).toBeLessThanOrEqual(200);
  });
});
