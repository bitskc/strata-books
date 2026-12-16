/**
 * Kokoro-82M TTS driver for a self-hosted Kokoro-FastAPI server
 * (OpenAI-compatible `/v1/audio/speech`). Free and unlimited: no per-char fee
 * and no request quota, so it is the overflow lane when Gemini's daily quota is
 * spent, and the only lane for private books. See docs/kokoro-server.md.
 *
 * The server cannot run on Vercel; Strata reaches it over a tunnel with a
 * shared secret (`KOKORO_API_KEY`, sent as a Bearer token). Before dispatch the
 * driver health-checks the server so an offline box fails fast (letting the
 * fallback chain move on) instead of hanging a render.
 */

import { setTimeout as delay } from "timers/promises";
import { getSetting } from "@/lib/settings";
import { chunkText } from "@/lib/pipeline/chunk";
import { transcodeToMp3 } from "@/lib/pipeline/ffmpeg-encode";
import type { SynthesisRequest, TTSDriver, TTSProvider } from "@/lib/pipeline/tts";

export const KOKORO_CHUNK_CHARS = 3000;
const REQUEST_TIMEOUT_MS = 120_000;
const HEALTH_TIMEOUT_MS = 3_000;
const HEALTH_TTL_MS = 30_000;
/** 128 kbps CBR MP3 → 16 000 bytes per second. */
const MP3_BYTES_PER_SEC = 16_000;

/** Strata voice key → Kokoro voice. */
export const KOKORO_VOICE_MAP: Record<string, string> = {
  adam: "am_michael", // deep, warm, grounded male
  rachel: "af_heart", // warm conversational female
  bella: "af_nicole", // soft, breathy female
};

const VOICE_TERM = "[a-z]{2}_[a-z0-9]+(?:\\(\\d+(?:\\.\\d+)?\\))?";
/** A single voice ("af_heart") or a weighted blend ("af_heart(0.6)+af_bella(0.4)"). */
const KOKORO_VOICE_PATTERN = new RegExp(`^${VOICE_TERM}(?:\\+${VOICE_TERM})*$`);

/** True for a single Kokoro voice id or a weighted blend. */
export function isKokoroVoiceId(id: string): boolean {
  return KOKORO_VOICE_PATTERN.test(id);
}

export function resolveKokoroVoice(voice: string): string {
  if (KOKORO_VOICE_MAP[voice]) return KOKORO_VOICE_MAP[voice];
  if (KOKORO_VOICE_PATTERN.test(voice)) return voice;
  return KOKORO_VOICE_MAP.adam;
}

/** Thrown when the Kokoro server is unreachable (so fallbacks can take over). */
export class KokoroOfflineError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "KokoroOfflineError";
  }
}

export interface KokoroConfig {
  baseUrl: string;
  apiKey?: string;
  model: string;
}

export async function loadKokoroConfig(): Promise<KokoroConfig | null> {
  const raw = await getSetting("KOKORO_BASE_URL");
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  return {
    baseUrl: raw.replace(/\/+$/, ""),
    apiKey: (await getSetting("KOKORO_API_KEY")) || undefined,
    model: (await getSetting("KOKORO_MODEL")) || "kokoro",
  };
}

export interface KokoroDeps {
  fetch: typeof fetch;
  getConfig: () => Promise<KokoroConfig | null>;
  /** Re-encode server MP3 to 128 kbps CBR so durations can be measured from bytes. */
  normalize: (mp3: Buffer) => Promise<Buffer>;
  sleep: (ms: number) => Promise<void>;
  now: () => number;
}

const defaultDeps: KokoroDeps = {
  fetch: (...a) => fetch(...a),
  getConfig: loadKokoroConfig,
  normalize: (mp3) => transcodeToMp3(mp3, ["-f", "mp3"]),
  sleep: (ms) => delay(ms),
  now: () => Date.now(),
};

// Health is cached per base URL so a 30-chunk episode doesn't probe 30 times.
const healthCache = new Map<string, { ok: boolean; at: number; detail: string }>();

export function resetKokoroHealthCache(): void {
  healthCache.clear();
}

export class KokoroTTSDriver implements TTSDriver {
  readonly name: TTSProvider = "kokoro";
  private readonly deps: KokoroDeps;

  constructor(deps: Partial<KokoroDeps> = {}) {
    this.deps = { ...defaultDeps, ...deps };
  }

  private headers(cfg: KokoroConfig): Record<string, string> {
    return cfg.apiKey ? { authorization: `Bearer ${cfg.apiKey}` } : {};
  }

  private async assertHealthy(cfg: KokoroConfig): Promise<void> {
    const cached = healthCache.get(cfg.baseUrl);
    if (cached && this.deps.now() - cached.at < HEALTH_TTL_MS) {
      if (!cached.ok) throw new KokoroOfflineError(cached.detail);
      return;
    }
    let ok = false;
    let detail = "";
    try {
      const res = await this.deps.fetch(`${cfg.baseUrl}/v1/audio/voices`, {
        headers: this.headers(cfg),
        signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS),
      });
      ok = res.ok;
      detail = ok ? "" : `Kokoro server health check returned ${res.status}`;
    } catch (err) {
      detail = `Kokoro server unreachable: ${err instanceof Error ? err.message : String(err)}`;
    }
    healthCache.set(cfg.baseUrl, { ok, at: this.deps.now(), detail });
    if (!ok) throw new KokoroOfflineError(detail);
  }

  async synthesize(req: SynthesisRequest): Promise<Buffer> {
    return (await this.synthesizeWithCues(req)).buffer;
  }

  async synthesizeWithCues(
    req: SynthesisRequest
  ): Promise<{ buffer: Buffer; cues: { text: string; durationSecs: number }[] }> {
    const cfg = await this.deps.getConfig();
    if (!cfg) throw new Error("KOKORO_BASE_URL not set");
    await this.assertHealthy(cfg);

    const voice = resolveKokoroVoice(req.voice);
    const speed = req.pace === "sleep" ? 0.85 : 1.0;
    const chunks = chunkText(req.text, KOKORO_CHUNK_CHARS);

    // Sequential: one GPU/CPU stream is the predictable default.
    const buffers: Buffer[] = [];
    const cues: { text: string; durationSecs: number }[] = [];
    for (let i = 0; i < chunks.length; i++) {
      const mp3 = await this.synthesizeChunk(cfg, chunks[i], voice, speed, i + 1, chunks.length);
      buffers.push(mp3);
      cues.push({ text: chunks[i], durationSecs: mp3.length / MP3_BYTES_PER_SEC });
    }
    return { buffer: Buffer.concat(buffers), cues };
  }

  private async synthesizeChunk(
    cfg: KokoroConfig,
    text: string,
    voice: string,
    speed: number,
    n: number,
    total: number
  ): Promise<Buffer> {
    const label = `Kokoro TTS chunk ${n}/${total}`;
    for (let attempt = 1; attempt <= 2; attempt++) {
      const res = await this.deps.fetch(`${cfg.baseUrl}/v1/audio/speech`, {
        method: "POST",
        headers: { "content-type": "application/json", ...this.headers(cfg) },
        body: JSON.stringify({
          model: cfg.model,
          input: text,
          voice,
          response_format: "mp3",
          speed,
        }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!res.ok) {
        // 503 = server shedding load; one retry, then surface it.
        if ((res.status === 503 || res.status >= 500) && attempt === 1) {
          await this.deps.sleep(Number(res.headers.get("retry-after")) * 1000 || 2000);
          continue;
        }
        const body = (await res.text().catch(() => "")).slice(0, 200).replace(/\s+/g, " ");
        throw new Error(`${label} failed (${res.status})${body ? `: ${body}` : ""}`);
      }
      const raw = Buffer.from(await res.arrayBuffer());
      if (!raw.length) throw new Error(`${label}: empty audio`);
      return this.deps.normalize(raw);
    }
    throw new Error(`${label} failed`); // unreachable
  }
}
