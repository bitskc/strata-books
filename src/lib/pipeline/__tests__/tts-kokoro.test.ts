import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/settings", () => ({ getSetting: vi.fn() }));

import {
  KokoroTTSDriver,
  KokoroOfflineError,
  KOKORO_CHUNK_CHARS,
  loadKokoroConfig,
  resetKokoroHealthCache,
  resolveKokoroVoice,
} from "@/lib/pipeline/tts-kokoro";
import { getSetting } from "@/lib/settings";
import { chunkText } from "@/lib/pipeline/chunk";

const CFG = { baseUrl: "https://kokoro.test", apiKey: "sekret", model: "kokoro" };
const mp3 = (secs: number) => Buffer.alloc(secs * 16000, 7);

function driver(fetchImpl: (url: string, init?: RequestInit) => Promise<Response>) {
  const f = vi.fn(fetchImpl);
  const d = new KokoroTTSDriver({
    fetch: f as unknown as typeof fetch,
    getConfig: async () => CFG,
    normalize: async (b) => b, // server MP3 already treated as 128k CBR in tests
    sleep: async () => {},
    now: () => 0,
  });
  return { d, f };
}
const healthy = () => new Response("{}", { status: 200 });
const speech = (secs = 3) => new Response(new Uint8Array(mp3(secs)), { status: 200 });

beforeEach(() => {
  resetKokoroHealthCache();
  vi.mocked(getSetting).mockReset();
});

describe("voices", () => {
  it("maps Strata keys, passes raw voices and weighted blends, rejects junk", () => {
    expect(resolveKokoroVoice("adam")).toBe("am_michael");
    expect(resolveKokoroVoice("af_bella")).toBe("af_bella");
    expect(resolveKokoroVoice("af_heart(0.6)+af_bella(0.4)")).toBe("af_heart(0.6)+af_bella(0.4)");
    expect(resolveKokoroVoice("../../etc/passwd")).toBe("am_michael");
    expect(resolveKokoroVoice("af_heart+")).toBe("am_michael");
  });
});

describe("config", () => {
  it("is null without a URL or with a non-http(s) one; trims trailing slashes", async () => {
    vi.mocked(getSetting).mockImplementation(async (k) => ({} as Record<string, string>)[k]);
    expect(await loadKokoroConfig()).toBeNull();
    vi.mocked(getSetting).mockImplementation(async (k) => ({ KOKORO_BASE_URL: "file:///x" } as Record<string, string>)[k]);
    expect(await loadKokoroConfig()).toBeNull();
    vi.mocked(getSetting).mockImplementation(async (k) => ({ KOKORO_BASE_URL: "https://k.test///", KOKORO_API_KEY: "s" } as Record<string, string>)[k]);
    expect(await loadKokoroConfig()).toEqual({ baseUrl: "https://k.test", apiKey: "s", model: "kokoro" });
  });
});

describe("synthesis", () => {
  it("health-checks first, then posts the OpenAI speech shape with the bearer secret", async () => {
    const { d, f } = driver(async (url) => (url.endsWith("/v1/audio/voices") ? healthy() : speech()));
    await d.synthesize({ text: "Call me Ishmael.", voice: "adam", pace: "sleep" });
    const [healthUrl] = f.mock.calls[0] as unknown as [string];
    expect(healthUrl).toBe("https://kokoro.test/v1/audio/voices");
    const [url, init] = f.mock.calls[1] as unknown as [string, RequestInit];
    expect(url).toBe("https://kokoro.test/v1/audio/speech");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer sekret");
    expect(JSON.parse(init.body as string)).toEqual({
      model: "kokoro", input: "Call me Ishmael.", voice: "am_michael", response_format: "mp3", speed: 0.85,
    });
  });

  it("chunks long text in order and measures cue durations from the bytes", async () => {
    const text = "The quick brown fox jumps over the lazy dog. ".repeat(200); // ~9k chars
    const { d } = driver(async (url) => (url.endsWith("/voices") ? healthy() : speech(5)));
    const { cues, buffer } = await d.synthesizeWithCues({ text, voice: "rachel" });
    expect(cues.map((c) => c.text)).toEqual(chunkText(text, KOKORO_CHUNK_CHARS));
    expect(cues.length).toBeGreaterThan(1);
    expect(cues.every((c) => c.durationSecs === 5)).toBe(true);
    expect(buffer.length).toBe(cues.length * 5 * 16000);
  });

  it("an unhealthy server throws KokoroOfflineError without sending speech, and the verdict is cached", async () => {
    const { d, f } = driver(async () => new Response("", { status: 502 }));
    await expect(d.synthesize({ text: "x", voice: "adam" })).rejects.toBeInstanceOf(KokoroOfflineError);
    await expect(d.synthesize({ text: "x", voice: "adam" })).rejects.toBeInstanceOf(KokoroOfflineError);
    expect(f).toHaveBeenCalledTimes(1); // second call served from the health cache
    expect(f.mock.calls.every(([u]) => String(u).endsWith("/voices"))).toBe(true);
  });

  it("a network failure is offline, not a generic error", async () => {
    const { d } = driver(async () => {
      throw new Error("ECONNREFUSED");
    });
    await expect(d.synthesize({ text: "x", voice: "adam" })).rejects.toThrow(/unreachable: ECONNREFUSED/);
  });

  it("retries a 503 once, then succeeds; a 4xx is final", async () => {
    let speechCalls = 0;
    const { d } = driver(async (url) => {
      if (url.endsWith("/voices")) return healthy();
      return ++speechCalls === 1 ? new Response("busy", { status: 503 }) : speech();
    });
    await expect(d.synthesize({ text: "hi", voice: "adam" })).resolves.toBeInstanceOf(Buffer);
    expect(speechCalls).toBe(2);

    resetKokoroHealthCache();
    const bad = driver(async (url) => (url.endsWith("/voices") ? healthy() : new Response("bad voice", { status: 400 })));
    await expect(bad.d.synthesize({ text: "hi", voice: "adam" })).rejects.toThrow(/400.*bad voice/);
  });

  it("fails clearly when not configured", async () => {
    const d = new KokoroTTSDriver({ getConfig: async () => null });
    await expect(d.synthesize({ text: "x", voice: "adam" })).rejects.toThrow("KOKORO_BASE_URL not set");
  });
});
