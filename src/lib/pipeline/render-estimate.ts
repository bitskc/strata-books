/**
 * Pre-flight estimate for rendering a book's narration on each provider:
 * requests, calendar days and money, so the owner picks "patient and free",
 * "minutes on Kokoro" or "paid tomorrow" before spending anything.
 *
 * Figures are estimates built from published prices/limits (Dec 2026), not
 * quotes: Gemini limits are readings, not guarantees — set GEMINI_RPD to your
 * project's real daily request limit.
 */

import { chunkCharsFor } from "@/lib/pipeline/narration-queue";
import type { TTSProvider } from "@/lib/pipeline/tts";

/** Narration pace used to turn characters into audio time (chars/second). */
const CHARS_PER_SEC = 14;
/** Gemini free-tier requests/day/model when GEMINI_RPD isn't set. */
export const DEFAULT_GEMINI_RPD = 10;

export interface EstimateInput {
  /** Total characters to narrate (transcripts + commentary). */
  chars: number;
  /** Gemini requests/day for the chosen model (free tier = 10, Tier 1 = 100). */
  geminiRpd?: number;
}

export interface ProviderEstimate {
  provider: TTSProvider;
  requests: number;
  audioHours: number;
  /** Calendar days if quota-limited; 0 when there is no daily limit. */
  days: number;
  /** Rough hours of compute for self-hosted providers; null otherwise. */
  computeHours: number | null;
  costUsd: number;
  note: string;
}

const round = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

export function estimateRender(input: EstimateInput): ProviderEstimate[] {
  const chars = Math.max(0, Math.round(input.chars));
  const audioHours = chars / CHARS_PER_SEC / 3600;
  const rpd = Math.max(1, input.geminiRpd ?? DEFAULT_GEMINI_RPD);
  const requests = (p: TTSProvider) => (chars === 0 ? 0 : Math.ceil(chars / chunkCharsFor(p)));

  const gemini = requests("gemini");
  const eleven = requests("elevenlabs");

  return [
    {
      provider: "gemini",
      requests: gemini,
      audioHours: round(audioHours),
      days: Math.ceil(gemini / rpd),
      computeHours: null,
      // Flash-Lite ~$0.55 per audio hour (doubles Jan 1 2027); Flash ~$0.82.
      costUsd: round(audioHours * 0.55),
      note: `${gemini} requests at ${rpd}/day. Free tier is paced; a higher tier finishes sooner. Rate rises on 2027-01-01.`,
    },
    {
      provider: "kokoro",
      requests: requests("kokoro"),
      audioHours: round(audioHours),
      days: 0,
      // ~35x realtime on a GPU, ~5x on a many-core CPU.
      computeHours: round(audioHours / 5),
      costUsd: 0,
      note: `No quota. ~${round(audioHours / 35, 1)} h on a GPU, ~${round(audioHours / 5, 1)} h on CPU (published figures; verify on your hardware).`,
    },
    {
      provider: "edge",
      requests: requests("edge"),
      audioHours: round(audioHours),
      days: 0,
      computeHours: null,
      costUsd: 0,
      note: "Free, unofficial endpoint; preview-quality fallback.",
    },
    {
      provider: "elevenlabs",
      requests: eleven,
      audioHours: round(audioHours),
      days: 0,
      computeHours: null,
      // $80 per 1M characters (Multilingual v2), before plan allowance.
      costUsd: round((chars / 1_000_000) * 80),
      note: "Per-character pricing before your plan's included characters; atmosphere/SFX is extra.",
    },
  ];
}
