/**
 * Owner's picks over the voice catalogue: favorites, hidden voices and notes.
 * Stored as JSON in the `VOICE_PREFS` app setting (admin-only).
 */
import { getSetting, setSetting } from "@/lib/settings";
import { findVoice } from "@/lib/voice-catalogue";

export interface VoicePrefs {
  favorites: string[];
  hidden: string[];
  /** ref → free-text note */
  notes: Record<string, string>;
}

const KEY = "VOICE_PREFS";
const MAX_NOTE = 500;

export const EMPTY_PREFS: VoicePrefs = { favorites: [], hidden: [], notes: {} };

/** Coerce untrusted input to valid prefs: only catalogue refs, bounded notes. */
export function sanitizePrefs(input: unknown): VoicePrefs {
  const o = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const refs = (v: unknown): string[] =>
    Array.isArray(v) ? [...new Set(v.filter((r): r is string => typeof r === "string" && !!findVoice(r)))] : [];
  const notes: Record<string, string> = {};
  if (o.notes && typeof o.notes === "object") {
    for (const [ref, note] of Object.entries(o.notes as Record<string, unknown>)) {
      if (findVoice(ref) && typeof note === "string" && note.trim()) notes[ref] = note.trim().slice(0, MAX_NOTE);
    }
  }
  const hidden = refs(o.hidden);
  // A voice can't be both: hiding wins over favoriting.
  const favorites = refs(o.favorites).filter((r) => !hidden.includes(r));
  return { favorites, hidden, notes };
}

export async function loadVoicePrefs(): Promise<VoicePrefs> {
  const raw = await getSetting(KEY);
  if (!raw) return EMPTY_PREFS;
  try {
    return sanitizePrefs(JSON.parse(raw));
  } catch {
    return EMPTY_PREFS;
  }
}

export async function saveVoicePrefs(input: unknown): Promise<VoicePrefs> {
  const prefs = sanitizePrefs(input);
  await setSetting(KEY, JSON.stringify(prefs));
  return prefs;
}
