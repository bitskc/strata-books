/**
 * App-level settings stored in the database.
 *
 * Values set via the admin panel take precedence over environment variables.
 * This allows API keys to be configured through either mechanism.
 */

import { appSettings } from "@shared/schema";
import { eq } from "drizzle-orm";
import { encryptSecret, decryptSecret } from "@/lib/crypto";

/** Lazy-import db to avoid throwing at module load when DATABASE_URL isn't set (e.g. in tests) */
async function getDb() {
  const { db } = await import("@/lib/db");
  return db;
}

/** Keys whose DB value is a secret (API key etc.) and must be encrypted at rest. */
function isSecretKey(key: string): boolean {
  return SETTING_KEYS.some((s) => s.key === key && s.isSecret);
}

/**
 * Get a setting value.  DB value wins; falls back to process.env[key].
 * Secret values are transparently decrypted.
 */
export async function getSetting(key: string): Promise<string | undefined> {
  try {
    const db = await getDb();
    const row = await db
      .select({ value: appSettings.value })
      .from(appSettings)
      .where(eq(appSettings.key, key))
      .limit(1);
    if (row.length > 0 && row[0].value) return decryptSecret(row[0].value);
  } catch {
    // Table may not exist yet during migrations — fall through
  }
  return process.env[key] || undefined;
}

/**
 * Set a setting value in the database (upsert). Secret values are encrypted
 * at rest.
 */
export async function setSetting(key: string, value: string): Promise<void> {
  const db = await getDb();
  const stored = isSecretKey(key) ? encryptSecret(value) : value;
  await db
    .insert(appSettings)
    .values({ key, value: stored, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: appSettings.key,
      set: { value: stored, updatedAt: new Date() },
    });
}

/**
 * Delete a setting from the database (reverts to env var fallback).
 */
export async function deleteSetting(key: string): Promise<void> {
  const db = await getDb();
  await db.delete(appSettings).where(eq(appSettings.key, key));
}

/**
 * Get all settings as a key→value map. Secret values are decrypted; callers
 * that expose these (e.g. the admin API) are responsible for masking.
 */
export async function getAllSettings(): Promise<Record<string, string>> {
  try {
    const db = await getDb();
    const rows = await db.select().from(appSettings);
    const map: Record<string, string> = {};
    for (const row of rows) {
      map[row.key] = isSecretKey(row.key) ? decryptSecret(row.value) : row.value;
    }
    return map;
  } catch {
    return {};
  }
}

/** Known setting keys for the admin UI */
export const SETTING_KEYS = [
  // ── LLM Providers ────────────────────────────────────────────────────────
  {
    key: "ANTHROPIC_API_KEY",
    label: "Anthropic API Key",
    description: "For Claude LLM (segmentation, commentary, chat)",
    category: "LLM Providers",
    isSecret: true,
  },
  {
    key: "GEMINI_API_KEY",
    label: "Google Gemini API Key",
    description: "Free tier available — LLM provider, image generation, and Gemini TTS narration",
    category: "LLM Providers",
    isSecret: true,
  },
  {
    key: "GROQ_API_KEY",
    label: "Groq API Key",
    description: "Fast inference, free tier — alternative LLM provider",
    category: "LLM Providers",
    isSecret: true,
  },
  {
    key: "OPENROUTER_API_KEY",
    label: "OpenRouter API Key",
    description: "Access many models — alternative LLM provider",
    category: "LLM Providers",
    isSecret: true,
  },
  // ── Audio ─────────────────────────────────────────────────────────────────
  {
    key: "ELEVENLABS_API_KEY",
    label: "ElevenLabs API Key",
    description: "Required for ElevenLabs narration and for atmosphere sound effects (optional if narrating with Gemini/Edge and atmosphere is off)",
    category: "Audio",
    isSecret: true,
  },
  {
    key: "ELEVENLABS_NARRATOR_VOICE_ID",
    label: "Default Narrator Voice ID",
    description: "ElevenLabs voice ID for narration (default: Adam)",
    category: "Audio",
    isSecret: false,
  },
  {
    key: "TTS_PROVIDER",
    label: "TTS Provider",
    description: 'Primary narration provider: "elevenlabs" (default, premium), "gemini" (cheap/free tier, needs GEMINI_API_KEY) "kokoro" (self-hosted, free, unlimited) or "edge" (free Microsoft neural voices). Atmosphere/SFX is ElevenLabs-only and optional (see ATMOSPHERE_SOURCE).',
    category: "Audio",
    isSecret: false,
  },
  {
    key: "TTS_FALLBACK_CHAIN",
    label: "TTS Fallback Chain",
    description: 'Comma-separated providers to try if the primary fails, e.g. "edge". Default: gemini → kokoro (if configured) → edge; none for other primaries. ElevenLabs is only used as a fallback if you list it here (it is paid).',
    category: "Audio",
    isSecret: false,
  },
  {
    key: "TTS_ON_QUOTA",
    label: "When a TTS quota is hit",
    description: '"wait" (default): pause the render and resume automatically when the quota resets (no silent provider substitution). "fallback": switch to the fallback chain immediately.',
    category: "Audio",
    isSecret: false,
  },
  {
    key: "GEMINI_TTS_MODEL",
    label: "Gemini TTS Model",
    description: "Default: gemini-3.8-flash-lite-tts (cheapest). Use gemini-3.8-flash-tts for more expressive narration. Quotas are per model.",
    category: "Audio",
    isSecret: false,
  },
  {
    key: "KOKORO_BASE_URL",
    label: "Kokoro Server URL",
    description: "Self-hosted Kokoro-FastAPI server (free, unlimited TTS), reached over a tunnel, e.g. https://kokoro.example.com. See docs/kokoro-server.md. Set TTS_PROVIDER=kokoro or list it in TTS_FALLBACK_CHAIN.",
    category: "Audio",
    isSecret: false,
  },
  {
    key: "KOKORO_API_KEY",
    label: "Kokoro Server Secret",
    description: "Shared secret sent as a Bearer token to the Kokoro server/tunnel.",
    category: "Audio",
    isSecret: true,
  },
  {
    key: "GEMINI_RPD",
    label: "Gemini requests per day",
    description: "Your Gemini project's daily request limit for the TTS model (free tier ~10, Tier 1 ~100). Used only for render time estimates; check AI Studio for the real number.",
    category: "Audio",
    isSecret: false,
  },
  {
    key: "ATMOSPHERE_SOURCE",
    label: "Atmosphere Source",
    description: '"elevenlabs-sfx" (default; needs ELEVENLABS_API_KEY) or "none" (narration-only episodes, no ElevenLabs needed).',
    category: "Audio",
    isSecret: false,
  },
  // ── Pipeline ──────────────────────────────────────────────────────────────
  {
    key: "PIPELINE_MAX_COST_CENTS",
    label: "Pipeline Max Cost (cents)",
    description: "Hard stop: the pipeline aborts a job when its estimated cost exceeds this many cents. 0 = no limit. Useful for bounding spend on large books.",
    category: "Pipeline",
    isSecret: false,
  },
  // ── Image Generation ──────────────────────────────────────────────────────
  {
    key: "GEMINI_IMAGE_MODEL",
    label: "Image Generation Model (Nano Banana)",
    description: "Imagen/Nano Banana model for per-episode artwork. Uses GEMINI_API_KEY — no separate key needed. Default: imagen-4.0-generate-001 (Nano Banana 2). Check Google AI Studio for latest model names.",
    category: "Image Generation",
    isSecret: false,
  },
  // ── Podcast RSS Feed ─────────────────────────────────────────────────────
  {
    key: "PODCAST_FEED_TITLE",
    label: "Podcast Title",
    description: "Displayed in podcast apps and RSS readers",
    category: "Podcast RSS Feed",
    isSecret: false,
  },
  {
    key: "PODCAST_FEED_AUTHOR",
    label: "Podcast Author",
    description: "Author name shown in podcast directories",
    category: "Podcast RSS Feed",
    isSecret: false,
  },
  {
    key: "PODCAST_FEED_EMAIL",
    label: "Author Email",
    description: "Required by Apple Podcasts for directory listing",
    category: "Podcast RSS Feed",
    isSecret: false,
  },
  {
    key: "PODCAST_FEED_BASE_URL",
    label: "Podcast Base URL",
    description: "Public base URL for the RSS feed (e.g. https://strata.fm)",
    category: "Podcast RSS Feed",
    isSecret: false,
  },
  // ── Podcast 2.0 / Value4Value ────────────────────────────────────────────
  {
    key: "PODCAST_LIGHTNING_ADDRESS",
    label: "Lightning Address",
    description: "Your Lightning address for Value4Value donations (e.g. you@getalby.com)",
    category: "Podcast 2.0",
    isSecret: false,
  },
  {
    key: "PODCAST_V4V_SPLIT_NAME",
    label: "V4V Split Recipient Name",
    description: "Optional co-host or creator name to split sats with",
    category: "Podcast 2.0",
    isSecret: false,
  },
  {
    key: "PODCAST_V4V_SPLIT_ADDRESS",
    label: "V4V Split Recipient Lightning Address",
    description: "Lightning address for the split recipient (stub — not yet wired)",
    category: "Podcast 2.0",
    isSecret: false,
  },
] as const;
