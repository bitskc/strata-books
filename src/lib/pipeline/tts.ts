/**
 * TTS driver abstraction.
 *
 * Narration/commentary/intro speech can be produced by Gemini (cheap/free,
 * quota-paced), ElevenLabs (premium, multi-voice) or Microsoft Edge "Read
 * Aloud" neural voices (free, unofficial endpoint). The primary provider is
 * chosen per deployment via the `TTS_PROVIDER` setting (admin-settable) or env
 * var, defaulting to ElevenLabs.
 *
 * Fallback is explicit and never silently paid: `TTS_FALLBACK_CHAIN` (comma
 * list, e.g. "edge") names what to try if the primary throws. Default is
 * gemini → edge; edge and elevenlabs have no fallback unless configured. The
 * provider that actually produced the audio is returned so it can be recorded
 * (`episodes.tts_provider`) and shown honestly.
 *
 * SFX/atmosphere generation is ElevenLabs-only and is NOT routed through this
 * abstraction; it is optional (see `isAtmosphereEnabled`).
 */

import { getSetting } from "@/lib/settings";
import { ElevenLabsTTSDriver } from "@/lib/pipeline/tts-elevenlabs";
import { EdgeTTSDriver } from "@/lib/pipeline/tts-edge";
import { GeminiTTSDriver, GeminiQuotaError } from "@/lib/pipeline/tts-gemini";
import { findVoice } from "@/lib/voice-catalogue";
import { KokoroTTSDriver, loadKokoroConfig } from "@/lib/pipeline/tts-kokoro";

export type TTSProvider = "elevenlabs" | "edge" | "gemini" | "kokoro";

const PROVIDERS: readonly TTSProvider[] = ["elevenlabs", "edge", "gemini", "kokoro"];

export interface SynthesisRequest {
  text: string;
  /** Strata voice key ("adam" | "rachel" | "bella") or a raw provider voice id. */
  voice: string;
  /** wpm-ish control; map to ElevenLabs stability/speed, Edge rate, Gemini style. */
  pace?: "sleep" | "normal";
}

export interface TTSDriver {
  readonly name: TTSProvider;
  synthesize(req: SynthesisRequest): Promise<Buffer>; // MP3 bytes
  /**
   * Synthesize and return per-chunk cues for interactive transcripts.
   * Each cue has the chunk text and its (estimated or measured) duration.
   */
  synthesizeWithCues(req: SynthesisRequest): Promise<{ buffer: Buffer; cues: { text: string; durationSecs: number }[] }>;
}

export type TTSDrivers = Partial<Record<TTSProvider, TTSDriver>>;

function isProvider(v: string | undefined): v is TTSProvider {
  return !!v && (PROVIDERS as readonly string[]).includes(v);
}

/**
 * A voice string may pin a provider with a catalogue prefix
 * ("gemini:Charon", "kokoro:bf_emma"). Unprefixed voices (Strata keys, legacy
 * ids) are provider-agnostic and follow `TTS_PROVIDER`.
 */
export function parseVoiceRef(voice: string): { provider: TTSProvider | null; id: string } {
  const i = voice.indexOf(":");
  if (i > 0) {
    const provider = voice.slice(0, i);
    if (isProvider(provider)) return { provider, id: voice.slice(i + 1) };
  }
  return { provider: null, id: voice };
}

/**
 * Resolve the primary TTS provider.
 * Order: DB setting `TTS_PROVIDER` → `process.env.TTS_PROVIDER` → `"elevenlabs"`.
 */
export async function resolveTTSProvider(): Promise<TTSProvider> {
  const raw = (await getSetting("TTS_PROVIDER")) || process.env.TTS_PROVIDER;
  return isProvider(raw) ? raw : "elevenlabs";
}

/**
 * The provider a book will actually render with: its pinned catalogue voice's
 * provider ("gemini:Charon" → gemini), else the global `TTS_PROVIDER`.
 */
export async function resolveVoiceProvider(voice?: string | null): Promise<TTSProvider> {
  return (voice ? parseVoiceRef(voice).provider : null) ?? (await resolveTTSProvider());
}

/**
 * Default Strata voice a FALLBACK provider uses for a pinned catalogue voice:
 * matched on gender (female → rachel, otherwise adam) instead of always adam.
 */
export function fallbackVoiceFor(pinnedRef: string): string {
  return findVoice(pinnedRef)?.gender === "F" ? "rachel" : "adam";
}

/**
 * Providers to try, in order, after the primary fails. `TTS_FALLBACK_CHAIN`
 * ("edge", "gemini,edge", …) overrides; the primary and unknown names are
 * dropped. Default: gemini → [kokoro (if a server is configured), edge];
 * others → none (no silent paid fallback).
 */
export async function resolveFallbackChain(primary: TTSProvider): Promise<TTSProvider[]> {
  const raw = await getSetting("TTS_FALLBACK_CHAIN");
  if (raw === undefined) {
    if (primary !== "gemini") return [];
    return (await loadKokoroConfig()) ? ["kokoro", "edge"] : ["edge"];
  }
  const seen = new Set<TTSProvider>([primary]);
  const chain: TTSProvider[] = [];
  for (const part of raw.split(",")) {
    const p = part.trim();
    if (isProvider(p) && !seen.has(p)) {
      seen.add(p);
      chain.push(p);
    }
  }
  return chain;
}

/** Does this provider have what it needs to run (credentials)? Edge needs none. */
export async function isTTSProviderConfigured(provider: TTSProvider): Promise<boolean> {
  if (provider === "edge") return true;
  if (provider === "kokoro") return (await loadKokoroConfig()) !== null;
  const key = provider === "gemini" ? "GEMINI_API_KEY" : "ELEVENLABS_API_KEY";
  return !!(await getSetting(key));
}

/**
 * Whether ambient atmosphere should be generated. It needs ElevenLabs SFX, so
 * it is on only when `ATMOSPHERE_SOURCE` is not "none" AND an ElevenLabs key is
 * set. Otherwise episodes are narration-only and still publish as ready.
 */
export async function isAtmosphereEnabled(): Promise<boolean> {
  const source = ((await getSetting("ATMOSPHERE_SOURCE")) || "elevenlabs-sfx").trim();
  if (source === "none") return false;
  return !!(await getSetting("ELEVENLABS_API_KEY"));
}

function makeDriver(provider: TTSProvider): TTSDriver {
  if (provider === "edge") return new EdgeTTSDriver();
  if (provider === "gemini") return new GeminiTTSDriver();
  if (provider === "kokoro") return new KokoroTTSDriver();
  return new ElevenLabsTTSDriver();
}

/**
 * Instantiate the driver for a given provider (default: the resolved primary).
 */
export async function getTTS(provider?: TTSProvider): Promise<TTSDriver> {
  return makeDriver(provider ?? (await resolveTTSProvider()));
}

/**
 * Run `call` on the primary provider, then on each fallback in order. Returns
 * the first success and which provider produced it; throws the primary's error
 * (annotated with the fallback failures) if all fail.
 */
export interface ChainOptions {
  /**
   * When false, a provider QUOTA error (HTTP 429) is rethrown instead of
   * trying the fallback chain, so a paced render waits for the quota rather
   * than silently switching voices. Default true.
   */
  fallbackOnQuota?: boolean;
}

async function runChain<T>(
  voice: string,
  drivers: TTSDrivers | undefined,
  call: (driver: TTSDriver, voice: string) => Promise<T>,
  opts: ChainOptions = {}
): Promise<{ result: T; provider: TTSProvider }> {
  // A catalogue voice pins its provider as primary; fallbacks (a different
  // provider) can't speak that voice, so they use the default Strata voice.
  const ref = parseVoiceRef(voice);
  const primary = ref.provider ?? (await resolveTTSProvider());
  const order = [primary, ...(await resolveFallbackChain(primary))];

  let primaryError: unknown;
  const fallbackFailures: string[] = [];
  for (const provider of order) {
    const driver = drivers?.[provider] ?? makeDriver(provider);
    try {
      return { result: await call(driver, ref.provider ? (provider === ref.provider ? ref.id : fallbackVoiceFor(voice)) : voice), provider };
    } catch (err) {
      if (opts.fallbackOnQuota === false && err instanceof GeminiQuotaError) throw err;
      const msg = err instanceof Error ? err.message : String(err);
      if (provider === primary) {
        primaryError = err;
        console.error(`[TTS] ${provider} synthesis failed${order.length > 1 ? ", trying fallback" : ""}:`, msg);
      } else {
        fallbackFailures.push(`${provider}: ${msg}`);
        console.error(`[TTS] fallback ${provider} failed:`, msg);
      }
    }
  }
  if (fallbackFailures.length && primaryError instanceof Error) {
    primaryError.message += ` (fallbacks failed — ${fallbackFailures.join("; ")})`;
  }
  throw primaryError;
}

/**
 * Synthesize speech via the resolved provider and fallback chain. Returns the
 * buffer and which provider actually produced the audio.
 */
export async function synthesizeWithFallback(
  req: SynthesisRequest,
  drivers?: TTSDrivers,
  opts?: ChainOptions
): Promise<{ buffer: Buffer; provider: TTSProvider }> {
  const { result, provider } = await runChain(req.voice, drivers, (d, voice) => d.synthesize({ ...req, voice }), opts);
  return { buffer: result, provider };
}

/**
 * Like `synthesizeWithFallback` but also returns per-chunk transcript cues
 * (`[{startSec, text}]`) for the interactive transcript feature.
 */
export async function synthesizeWithCuesAndFallback(
  req: SynthesisRequest,
  drivers?: TTSDrivers
): Promise<{ buffer: Buffer; provider: TTSProvider; cues: { startSec: number; text: string }[] }> {
  const { result, provider } = await runChain(req.voice, drivers, (d, voice) => d.synthesizeWithCues({ ...req, voice }));
  // Build cumulative start offsets
  let acc = 0;
  const cues = result.cues.map((c) => {
    const cue = { startSec: Math.round(acc), text: c.text };
    acc += c.durationSecs;
    return cue;
  });
  return { buffer: result.buffer, provider, cues };
}
