/**
 * App-level settings stored in the database.
 *
 * Values set via the admin panel take precedence over environment variables.
 * This allows API keys to be configured through either mechanism.
 */

import { appSettings } from "@shared/schema";
import { eq } from "drizzle-orm";

/** Lazy-import db to avoid throwing at module load when DATABASE_URL isn't set (e.g. in tests) */
async function getDb() {
  const { db } = await import("@/lib/db");
  return db;
}

/**
 * Get a setting value.  DB value wins; falls back to process.env[key].
 */
export async function getSetting(key: string): Promise<string | undefined> {
  try {
    const db = await getDb();
    const row = await db
      .select({ value: appSettings.value })
      .from(appSettings)
      .where(eq(appSettings.key, key))
      .limit(1);
    if (row.length > 0 && row[0].value) return row[0].value;
  } catch {
    // Table may not exist yet during migrations — fall through
  }
  return process.env[key] || undefined;
}

/**
 * Set a setting value in the database (upsert).
 */
export async function setSetting(key: string, value: string): Promise<void> {
  const db = await getDb();
  await db
    .insert(appSettings)
    .values({ key, value, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: appSettings.key,
      set: { value, updatedAt: new Date() },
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
 * Get all settings as a key→value map.
 */
export async function getAllSettings(): Promise<Record<string, string>> {
  try {
    const db = await getDb();
    const rows = await db.select().from(appSettings);
    const map: Record<string, string> = {};
    for (const row of rows) {
      map[row.key] = row.value;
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
    description: "Free tier available — alternative LLM provider",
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
    description: "Required for audio narration and sound effects",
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
  // ── Book Discovery ────────────────────────────────────────────────────────
  {
    key: "YOUTUBE_API_KEY",
    label: "YouTube Data API v3 Key",
    description: "Optional — used by Book Finder to check how many audiobook results exist on YouTube for each title. Without this, YouTube counts are estimated via search URL.",
    category: "Book Discovery",
    isSecret: true,
  },
  // ── Audiobook ─────────────────────────────────────────────────────────────
  {
    key: "AUDIOBOOK_BRAND_INTRO",
    label: "Audiobook Brand Announcement",
    description: "Default spoken intro prepended to audiobooks, e.g. \"You're listening to a Strata Audiobook!\" — use {title} and {author} as placeholders.",
    category: "Audiobook",
    isSecret: false,
  },
] as const;
