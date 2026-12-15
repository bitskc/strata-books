/**
 * Google Gemini TTS driver (Interactions API).
 *
 * Quotas are counted in requests/day, so Strata (a batch renderer) sends large
 * chunks (~6.5k chars ≈ 7 min of audio) instead of the short segments an
 * interactive player uses. Ported from bassed's `api/tts.js`, where the request
 * and response shapes were verified against the live API.
 *
 * Direction is sent out-of-band as a `speech_metadata` style annotation so the
 * text stays byte-identical to the book: anything written into `text` may be
 * read aloud (in-transcript "do not switch speaker…" headers were spoken
 * between sections in bassed). The same style string is used for every chunk;
 * sameness across chunks is what holds one narrator.
 *
 * Gemini returns raw 16-bit mono PCM @24kHz; each chunk is transcoded to
 * 128 kbps MP3 so the existing concat/mix pipeline (and its 16 000 B/s
 * duration estimate) keeps working. WAVs are never concatenated.
 */

import { spawn } from "child_process";
import { setTimeout as delay } from "timers/promises";
import { getSetting } from "@/lib/settings";
import { ffmpegBinaryPath } from "@/lib/pipeline/ffmpeg-paths";
import { chunkText } from "@/lib/pipeline/chunk";
import type { SynthesisRequest, TTSDriver, TTSProvider } from "@/lib/pipeline/tts";

const GEMINI_INTERACTIONS = "https://generativelanguage.googleapis.com/v1beta/interactions";
const GEMINI_API_REVISION = "2026-05-20";

export const GEMINI_DEFAULT_MODEL = "gemini-3.8-flash-lite-tts";
export const GEMINI_CHUNK_CHARS = 6500;
const REQUEST_TIMEOUT_MS = 180_000;
const CONCURRENCY = 3; // stays inside the 3-RPM free-tier floor per batch
/** 128 kbps CBR MP3 → 16 000 bytes per second. */
const MP3_BYTES_PER_SEC = 16_000;
/** Typical narration pace used by the duration sanity guard (chars/sec). */
const CHARS_PER_SEC = 14;

export const GEMINI_STYLE = "warm, unhurried audiobook narration";
export const GEMINI_SLEEP_STYLE = "soft, slow, calming bedtime narration";

/** Gemini's 30 prebuilt voices. */
export const GEMINI_VOICE_NAMES = [
  "Achernar", "Achird", "Algenib", "Algieba", "Alnilam", "Aoede", "Autonoe",
  "Callirrhoe", "Charon", "Despina", "Enceladus", "Erinome", "Fenrir", "Gacrux",
  "Iapetus", "Kore", "Laomedeia", "Leda", "Orus", "Puck", "Pulcherrima",
  "Rasalgethi", "Sadachbia", "Sadaltager", "Schedar", "Sulafat", "Umbriel",
  "Vindemiatrix", "Zephyr", "Zubenelgenubi",
] as const;

/** Strata voice key → Gemini voice (defaults pending the blind A/B, #135 S6). */
export const GEMINI_VOICE_MAP: Record<string, string> = {
  adam: "Rasalgethi", // measured male, audiobook/history
  rachel: "Sulafat", // warm female
  bella: "Vindemiatrix", // gentle, calming
};

/**
 * Resolve a Strata voice key or a raw Gemini voice name (case-insensitive) to a
 * Gemini voice. Unknown values default to `adam`'s mapping.
 */
export function resolveGeminiVoice(voice: string): string {
  if (GEMINI_VOICE_MAP[voice]) return GEMINI_VOICE_MAP[voice];
  const hit = GEMINI_VOICE_NAMES.find((n) => n.toLowerCase() === voice.toLowerCase());
  return hit ?? GEMINI_VOICE_MAP.adam;
}

/** Thrown on HTTP 429 so callers can pause/resume instead of failing the book. */
export class GeminiQuotaError extends Error {
  constructor(message: string, readonly retryAfterSecs: number | null) {
    super(message);
    this.name = "GeminiQuotaError";
  }
}

interface AudioBlock {
  type: "audio";
  data: string;
  mime_type?: string;
  sample_rate?: number | string;
  channels?: number | string;
}

/**
 * Find the audio block in an Interactions response
 * (steps[].content[] = { type:"audio", data:<base64>, mime_type, … }).
 * Walked rather than indexed so a revision that nests it differently still
 * resolves; the last block wins.
 */
export function findGeminiAudio(node: unknown, depth = 0): AudioBlock | null {
  if (!node || typeof node !== "object" || depth > 6) return null;
  if (Array.isArray(node)) {
    for (let i = node.length - 1; i >= 0; i--) {
      const hit = findGeminiAudio(node[i], depth + 1);
      if (hit) return hit;
    }
    return null;
  }
  const obj = node as Record<string, unknown>;
  if (obj.type === "audio" && typeof obj.data === "string" && obj.data) {
    return obj as unknown as AudioBlock;
  }
  for (const k of Object.keys(obj)) {
    const hit = findGeminiAudio(obj[k], depth + 1);
    if (hit) return hit;
  }
  return null;
}

export interface DecodedAudio {
  bytes: Buffer;
  /** "pcm" = headerless s16le needing rate/channels; others are containers. */
  kind: "pcm" | "wav" | "mp3";
  rate: number;
  channels: number;
}

/**
 * Decode a Gemini audio block. Only the unambiguous container magics count as
 * "already a file" (RIFF, ID3): a frame-sync sniff would misclassify PCM whose
 * first sample happens to be 0xFFxx. Anything else is headerless PCM.
 */
export function decodeGeminiAudio(block: AudioBlock): DecodedAudio {
  if (!/^[A-Za-z0-9+/_\-\s]*={0,2}\s*$/.test(block.data)) {
    throw new Error("Gemini returned audio that is not valid base64");
  }
  const raw = Buffer.from(block.data, "base64");
  const head = raw.subarray(0, 4).toString("latin1");
  if (head === "RIFF") return { bytes: raw, kind: "wav", rate: 24000, channels: 1 };
  if (head.startsWith("ID3")) return { bytes: raw, kind: "mp3", rate: 24000, channels: 1 };
  if (head === "OggS" || head === "fLaC") {
    throw new Error(`Gemini returned ${head === "OggS" ? "Ogg" : "FLAC"} audio, which is not supported`);
  }
  const mime = String(block.mime_type ?? "");
  const rate = Number(block.sample_rate) || Number(/rate=(\d{4,6})/.exec(mime)?.[1]) || 24000;
  const channels = Number(block.channels) || Number(/channels=(\d)/.exec(mime)?.[1]) || 1;
  if (!Number.isInteger(rate) || rate < 8000 || rate > 192000 || !Number.isInteger(channels) || channels < 1 || channels > 8) {
    throw new Error(`Gemini returned audio with an impossible format (rate ${rate}, channels ${channels})`);
  }
  return { bytes: raw, kind: "pcm", rate, channels };
}

/** Transcode decoded Gemini audio to 128 kbps MP3 with ffmpeg (stdin → stdout). */
export function encodeMp3(audio: DecodedAudio): Promise<Buffer> {
  if (audio.kind === "mp3") return Promise.resolve(audio.bytes);
  const input =
    audio.kind === "wav"
      ? ["-f", "wav"]
      : ["-f", "s16le", "-ar", String(audio.rate), "-ac", String(audio.channels)];
  return new Promise((resolve, reject) => {
    const proc = spawn(
      ffmpegBinaryPath,
      ["-hide_banner", "-loglevel", "error", ...input, "-i", "pipe:0", "-codec:a", "libmp3lame", "-b:a", "128k", "-ac", "1", "-f", "mp3", "pipe:1"],
      { stdio: ["pipe", "pipe", "pipe"] }
    );
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    proc.stdout.on("data", (d: Buffer) => out.push(d));
    proc.stderr.on("data", (d: Buffer) => err.push(d));
    proc.on("error", reject);
    proc.on("close", (code) => {
      if (code === 0 && out.length) return resolve(Buffer.concat(out));
      reject(new Error(`ffmpeg PCM→MP3 failed (exit ${code}): ${Buffer.concat(err).toString().slice(-300)}`));
    });
    proc.stdin.on("error", () => {
      /* ffmpeg exited early; the close handler reports it */
    });
    proc.stdin.end(audio.bytes);
  });
}

/** Google's `error.message`, with the key scrubbed and the length capped. */
export function geminiErrorDetail(text: string, key: string): string {
  let msg = "";
  try {
    const j = JSON.parse(text);
    msg = String(j?.error?.message || j?.error?.status || "");
  } catch {
    msg = "";
  }
  if (key) msg = msg.split(key).join("[key]");
  return msg.replace(/\s+/g, " ").trim().slice(0, 200);
}

/** Seconds from a Retry-After header, or from "retry in 12.5s"-style bodies. */
function parseRetryAfter(res: Response, bodyText: string): number | null {
  const h = Number(res.headers.get("retry-after"));
  if (Number.isFinite(h) && h > 0) return Math.ceil(h);
  const m = /retry in ([\d.]+)s/i.exec(bodyText);
  return m ? Math.ceil(Number(m[1])) : null;
}

/** Reject takes far longer than the text could take to say (runaway audio). */
export function durationLooksWrong(chars: number, secs: number): boolean {
  const expected = chars / CHARS_PER_SEC;
  return secs > expected * 1.4 + 4;
}

export interface GeminiDeps {
  fetch: typeof fetch;
  getKey: () => Promise<string | undefined>;
  getModel: () => Promise<string>;
  encode: (audio: DecodedAudio) => Promise<Buffer>;
  sleep: (ms: number) => Promise<void>;
}

const defaultDeps: GeminiDeps = {
  fetch: (...a) => fetch(...a),
  getKey: () => getSetting("GEMINI_API_KEY"),
  getModel: async () => (await getSetting("GEMINI_TTS_MODEL")) || GEMINI_DEFAULT_MODEL,
  encode: encodeMp3,
  sleep: (ms) => delay(ms),
};

export class GeminiTTSDriver implements TTSDriver {
  readonly name: TTSProvider = "gemini";
  private readonly deps: GeminiDeps;

  constructor(deps: Partial<GeminiDeps> = {}) {
    this.deps = { ...defaultDeps, ...deps };
  }

  async synthesize(req: SynthesisRequest): Promise<Buffer> {
    return (await this.synthesizeWithCues(req)).buffer;
  }

  async synthesizeWithCues(
    req: SynthesisRequest
  ): Promise<{ buffer: Buffer; cues: { text: string; durationSecs: number }[] }> {
    const key = await this.deps.getKey();
    if (!key) throw new Error("GEMINI_API_KEY not set");
    const model = await this.deps.getModel();
    const voice = resolveGeminiVoice(req.voice);
    const style = req.pace === "sleep" ? GEMINI_SLEEP_STYLE : GEMINI_STYLE;
    const chunks = chunkText(req.text, GEMINI_CHUNK_CHARS);

    // Bounded-concurrency map that preserves chunk order.
    const results: { mp3: Buffer; secs: number }[] = new Array(chunks.length);
    let next = 0;
    let failure: unknown = null;
    const worker = async () => {
      while (failure === null) {
        const i = next++;
        if (i >= chunks.length) return;
        try {
          results[i] = await this.synthesizeChunk(chunks[i], voice, model, style, key, i + 1, chunks.length);
        } catch (err) {
          failure = err;
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, chunks.length) }, worker));
    if (failure !== null) throw failure;

    return {
      buffer: Buffer.concat(results.map((r) => r.mp3)),
      cues: chunks.map((text, i) => ({ text, durationSecs: results[i].secs })),
    };
  }

  private async synthesizeChunk(
    text: string,
    voice: string,
    model: string,
    style: string,
    key: string,
    n: number,
    total: number
  ): Promise<{ mp3: Buffer; secs: number }> {
    const label = `Gemini TTS chunk ${n}/${total}`;
    // One retry for transient upstream failures and runaway-duration takes.
    for (let attempt = 1; attempt <= 2; attempt++) {
      const res = await this.deps.fetch(GEMINI_INTERACTIONS, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-goog-api-key": key,
          "api-revision": GEMINI_API_REVISION,
        },
        body: JSON.stringify({
          model,
          input: [
            {
              type: "user_input",
              content: [{ type: "text", text, annotations: [{ type: "speech_metadata", style }] }],
            },
          ],
          response_format: { type: "audio" },
          generation_config: { speech_config: [{ voice }] },
        }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });

      if (!res.ok) {
        const body = (await res.text().catch(() => "")).slice(0, 4000);
        const detail = geminiErrorDetail(body, key);
        if (res.status === 429) {
          throw new GeminiQuotaError(`${label} rate limited (429)${detail ? `: ${detail}` : ""}`, parseRetryAfter(res, body));
        }
        if (res.status >= 500 && attempt === 1) {
          await this.deps.sleep(2000);
          continue;
        }
        throw new Error(`${label} failed (${res.status})${detail ? `: ${detail}` : ""}`);
      }

      const block = findGeminiAudio(await res.json());
      if (!block) throw new Error(`${label}: Google answered 200 with no audio block`);
      const mp3 = await this.deps.encode(decodeGeminiAudio(block));
      if (!mp3.length) throw new Error(`${label}: empty audio`);
      const secs = mp3.length / MP3_BYTES_PER_SEC;

      if (durationLooksWrong(text.length, secs)) {
        if (attempt === 1) continue; // discard the take, never store it
        throw new Error(`${label}: audio ${secs.toFixed(0)}s is implausibly long for ${text.length} chars`);
      }
      return { mp3, secs };
    }
    throw new Error(`${label} failed`); // unreachable
  }
}
