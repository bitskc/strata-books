/**
 * Voice catalogue: rich descriptions of every voice Strata can render with, so
 * the owner auditions a shortlist instead of ~100 voices. Descriptions are
 * impressions for selection (age/pitch/tone are not provider-published facts);
 * the blind A/B on the shortlist is the verdict (#135 S6).
 *
 * A voice's `ref` ("gemini:Charon", "kokoro:bf_emma", "edge:en-GB-RyanNeural",
 * "elevenlabs:adam") is what `books.voiceId` stores; the TTS layer routes a
 * prefixed voice to that provider (see parseVoiceRef in pipeline/tts.ts).
 */

export type VoiceProvider = "gemini" | "kokoro" | "edge" | "elevenlabs";
export type VoiceGender = "F" | "M" | "N";
export type VoicePitch = "low" | "low-mid" | "mid" | "mid-high" | "high";
export type VoicePace = "slow" | "medium-slow" | "medium" | "medium-fast" | "fast";
export type VoiceRole = "narrator" | "guide" | "character";

export interface CatalogVoice {
  /** `${provider}:${id}` — stored in books.voiceId. */
  ref: string;
  provider: VoiceProvider;
  /** Provider-native voice id. */
  id: string;
  name: string;
  gender: VoiceGender;
  age: string;
  accent: string;
  pitch: VoicePitch;
  tone: string[];
  pace: VoicePace;
  /** 1 (very calm) – 10 (very energetic). */
  energy: number;
  /** Kokoro training-data grade (not pleasantness). */
  grade?: string;
  bestFor: string[];
  avoidFor: string[];
  /** Set for the audition shortlist. */
  shortlist?: VoiceRole;
}

/** Same line for every voice: tests dialogue, names and numbers. */
export const SAMPLE_LINE =
  "Chapter One. \u2018You have come at last,\u2019 said Elizabeth, as the clock struck seven in the quiet house at Pemberley.";

/** Providers whose samples/renders cost money or quota (confirm before generating). */
export const PAID_PROVIDERS: readonly VoiceProvider[] = ["gemini", "elevenlabs"];

const list = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);

// ── Gemini (30; Flash + Flash-Lite share the catalogue) ─────────────────────
// id, gender, pitch, tone, pace, energy, bestFor, avoidFor
type G = [string, VoiceGender, VoicePitch, string, VoicePace, number, string, string];
const GEMINI: G[] = [
  ["Achernar", "F", "high", "soft, calm, soothing", "slow", 3, "quiet storytelling, sleep, devotion", "action, comedy"],
  ["Achird", "M", "low-mid", "friendly, warm, approachable", "medium", 5, "guide, commentary, casual classics", "epic tragedy"],
  ["Algenib", "M", "low", "gravelly, grounded, hard-hitting", "medium", 6, "dramatic narration, villains, sea and war tales", "romance, children"],
  ["Algieba", "M", "low", "smooth, polished, relaxed", "medium-slow", 4, "essays, polished classics", "raw emotion"],
  ["Alnilam", "M", "low-mid", "firm, direct, commanding", "medium", 6, "authoritative history, proclamations", "intimacy"],
  ["Aoede", "F", "mid", "breezy, light, relaxed", "medium", 5, "Austen wit, travel", "grimdark"],
  ["Autonoe", "F", "mid", "bright, enthusiastic", "medium-fast", 7, "intros, guide energy, YA", "solemn"],
  ["Callirrhoe", "F", "mid", "easy-going, casual, relaxed", "medium", 4, "friendly guide, modern classics", "formal epic"],
  ["Charon", "M", "low", "informative, steady", "medium", 5, "documentary, nonfiction, history narration", "romance leads"],
  ["Despina", "F", "mid", "smooth, mellow, polished", "medium", 5, "guide, elegant fiction", "grit"],
  ["Enceladus", "M", "low", "breathy, intimate, soft-spoken", "slow", 3, "intimate narration, poetry, night listening", "dense exposition"],
  ["Erinome", "F", "mid", "clear, articulate, precise", "medium", 5, "guide, philosophy", "character acting"],
  ["Fenrir", "M", "low-mid", "excitable, passionate, high-energy", "fast", 8, "adventure, young male characters", "sleep, solemn"],
  ["Gacrux", "F", "mid", "mature, authoritative, professional", "medium", 6, "serious presentations, matriarch characters", "youthful leads"],
  ["Iapetus", "M", "low-mid", "clear, crisp, articulate", "medium", 5, "guide, science", "warmth-first"],
  ["Kore", "F", "mid", "firm, direct, authoritative", "medium", 6, "guide, strong female leads", "softness"],
  ["Laomedeia", "F", "high", "upbeat, energetic, positive", "fast", 8, "intros, comic female characters", "tragedy"],
  ["Leda", "F", "high", "youthful, vibrant", "fast", 8, "young heroines, YA, children", "mature narration"],
  ["Orus", "M", "low-mid", "firm, serious, no-nonsense", "medium", 6, "stern fathers, judges, reports", "comedy"],
  ["Puck", "M", "low", "upbeat, cheerful, rich, approachable", "medium-fast", 7, "podcast-style guide, comic relief", "solemn epic"],
  ["Pulcherrima", "N", "mid", "forward, confident, direct", "medium", 6, "direct address, guide", "period immersion"],
  ["Rasalgethi", "M", "mid", "informative, measured", "medium-slow", 5, "history lectures, audiobooks", "fast action"],
  ["Sadachbia", "M", "low", "lively, animated, engaging", "medium-fast", 7, "daily digest, Dickens energy", "meditation"],
  ["Sadaltager", "M", "mid", "knowledgeable, steady", "medium", 5, "science and philosophy guide", "fiction leads"],
  ["Schedar", "M", "low-mid", "even, balanced, steady", "medium", 5, "neutral narration, documentation", "emotional peaks"],
  ["Sulafat", "F", "mid", "warm, inviting, comforting", "medium-slow", 4, "warm narration, welcomes, devotion", "authority"],
  ["Umbriel", "M", "low", "easy-going, laid-back, casual", "medium", 4, "relaxed guide, reviews", "formal"],
  ["Vindemiatrix", "F", "mid", "gentle, mild, calming", "slow", 3, "children, meditation, gentle heroines", "conflict"],
  ["Zephyr", "F", "high", "bright, positive, forward", "medium-fast", 7, "intros, bright heroines", "tragedy"],
  ["Zubenelgenubi", "M", "low-mid", "casual, conversational, laid-back", "medium", 4, "modern guide, memoir", "period epic"],
];

// ── Kokoro English (28) ─────────────────────────────────────────────────────
// id, accent, gender, age, pitch, tone, pace, energy, grade, bestFor, avoidFor
type K = [string, string, VoiceGender, string, VoicePitch, string, VoicePace, number, string, string, string];
const KOKORO: K[] = [
  ["af_heart", "US", "F", "young adult", "high", "warm, conversational, breathy, relaxed", "medium", 6, "A", "default female narration", "sibilance in long passages"],
  ["af_bella", "US", "F", "young adult", "high", "natural, intimate, slightly husky", "medium", 6, "A-", "intimate female narration", ""],
  ["af_nicole", "US", "F", "mature", "mid-high", "whisper-soft, ASMR, very breathy", "slow", 2, "B-", "sleep, devotion", "anything but quiet listening"],
  ["af_aoede", "US", "F", "young adult", "mid-high", "warm, velvety, empathetic", "medium", 6, "C+", "gentle heroines", ""],
  ["af_kore", "US", "F", "mature", "mid", "warm, calm, professional", "medium", 6, "C+", "guide, commentary", ""],
  ["af_sarah", "US", "F", "young adult", "high", "polite, approachable, clean", "medium", 6, "C+", "general female", ""],
  ["af_alloy", "US", "F", "mature", "mid", "bright, cheerful, crisp", "fast", 6, "C", "intros", "flagship narration (quality risk)"],
  ["af_nova", "US", "F", "young adult", "mid", "polished, professional, clear", "fast", 6, "C", "guide", "long passages (noise risk)"],
  ["af_sky", "US", "F", "mature", "mid", "professional, smooth", "fast", 6, "C-", "utility guide voice", "flagship narration"],
  ["af_jessica", "US", "F", "young adult", "high", "bright, energetic, breathy", "fast", 8, "D", "young comic characters", "quality risk"],
  ["af_river", "US", "F", "young adult", "mid-high", "relaxed, textured, casual, vocal fry", "fast", 8, "D", "modern casual", ""],
  ["am_fenrir", "US", "M", "young adult", "mid", "confident, energetic, velvety, upbeat", "medium", 6, "C+", "adventure male lead", ""],
  ["am_michael", "US", "M", "mature", "low", "deep, warm, grounded, calm, authoritative", "medium-slow", 5, "C+", "default male narration", ""],
  ["am_puck", "US", "M", "young adult", "low", "youthful, enthusiastic, bouncy", "medium-fast", 8, "C+", "young male, comic", ""],
  ["am_echo", "US", "M", "young adult", "low", "soft, intimate, breathy, gentle", "medium", 6, "D", "intimate male", ""],
  ["am_eric", "US", "M", "young adult", "mid", "relaxed, modern, slight husk", "fast", 8, "D", "modern male", ""],
  ["am_liam", "US", "M", "young adult", "mid", "cheerful, articulate, crisp", "fast", 6, "D", "energetic guide", ""],
  ["am_onyx", "US", "M", "mature", "low", "deep, resonant, patient, calm", "medium-slow", 6, "D", "epic, patriarch characters", ""],
  ["am_adam", "US", "M", "mature", "low", "polished, trustworthy, neighborly, clean", "fast", 6, "F+", "general male, guide (sounds better than its grade)", ""],
  ["am_santa", "US", "M", "senior", "mid", "rich, jolly, theatrical, grandfatherly", "medium", 6, "D-", "grandfather character only", "narration"],
  ["bf_emma", "UK", "F", "young adult", "mid-high", "polished, inviting, clear, friendly", "fast", 6, "B-", "British female default, Austen", ""],
  ["bf_isabella", "UK", "F", "young adult", "high", "warm, articulate, lively", "medium", 7, "C", "British heroines", ""],
  ["bf_alice", "UK", "F", "young adult", "high", "polished, articulate, glass-like (RP)", "medium", 6, "D", "RP character", "long passages (quality risk)"],
  ["bf_lily", "UK", "F", "young adult", "mid-high", "polished, articulate, calm", "medium", 5, "D", "calm British female", ""],
  ["bm_fable", "UK", "M", "young adult", "low", "refined, velvety, storytelling, intimate", "medium", 6, "C", "storyteller", "check sibilance before long renders"],
  ["bm_george", "UK", "M", "mature", "mid", "distinguished, polished, reassuring, authoritative", "medium", 5, "C", "British male narration", ""],
  ["bm_lewis", "UK", "M", "mature", "low", "deep, sophisticated, calm, composed", "medium-slow", 4, "D+", "solemn British male", ""],
  ["bm_daniel", "UK", "M", "young adult", "low", "crisp, articulate, modern, professional", "fast", 6, "D", "modern British guide", ""],
];

// ── ElevenLabs (premade Strata voices) ──────────────────────────────────────
// Library voices are not catalogued: add them by id with your own description.
type E = [string, string, VoiceGender, string, VoicePitch, string, VoicePace, number, string, string];
const ELEVEN: E[] = [
  ["rachel", "Rachel", "F", "young adult", "mid", "calm, composed, warm, resonant", "medium", 5, "audiobooks, memoir, reflective (flagship female)", ""],
  ["adam", "Adam", "M", "middle-aged", "low", "deep, warm, authoritative, cinematic baritone", "medium", 5, "history, documentary, epic (flagship male)", ""],
  ["bella", "Bella", "F", "young adult", "mid", "soft, warm, upbeat, persuasive", "medium", 6, "guide, intros, modern", "period narration"],
];

// ── Edge (curated English subset; the full list is hidden by default) ───────
// id, name, accent, gender, tone, bestFor
type D = [string, string, string, VoiceGender, string, string];
const EDGE: D[] = [
  ["en-US-AriaNeural", "Aria", "US", "F", "positive, confident", "female narration preview"],
  ["en-US-JennyNeural", "Jenny", "US", "F", "friendly, considerate, comforting", "guide"],
  ["en-US-MichelleNeural", "Michelle", "US", "F", "friendly, pleasant", "general female"],
  ["en-US-AnaNeural", "Ana", "US", "F", "cute, childlike", "child character only"],
  ["en-US-GuyNeural", "Guy", "US", "M", "passionate", "male narration preview"],
  ["en-US-ChristopherNeural", "Christopher", "US", "M", "reliable, authoritative", "nonfiction"],
  ["en-US-EricNeural", "Eric", "US", "M", "rational", "guide"],
  ["en-US-RogerNeural", "Roger", "US", "M", "lively", "comic, energetic"],
  ["en-US-SteffanNeural", "Steffan", "US", "M", "rational", "guide alternate"],
  ["en-US-AndrewNeural", "Andrew", "US", "M", "warm, confident, authentic, honest", "modern male guide"],
  ["en-US-AvaMultilingualNeural", "Ava (multilingual)", "US", "F", "expressive, caring, pleasant", "multilingual guide"],
  ["en-GB-SoniaNeural", "Sonia", "UK", "F", "friendly, positive", "British female preview"],
  ["en-GB-LibbyNeural", "Libby", "UK", "F", "friendly, positive", "British female alternate"],
  ["en-GB-RyanNeural", "Ryan", "UK", "M", "friendly, positive", "British male preview"],
  ["en-GB-ThomasNeural", "Thomas", "UK", "M", "friendly, positive", "British male alternate"],
  ["en-AU-NatashaNeural", "Natasha", "AU", "F", "pleasant", "Australian character"],
];

/** Audition shortlist: (ref → role). ~25 voices instead of 77. */
const SHORTLIST: Record<string, VoiceRole> = {
  "gemini:Rasalgethi": "narrator", "gemini:Charon": "narrator", "gemini:Sulafat": "narrator", "gemini:Kore": "narrator",
  "kokoro:am_michael": "narrator", "kokoro:af_heart": "narrator", "kokoro:bf_emma": "narrator", "kokoro:bm_george": "narrator",
  "gemini:Puck": "guide", "gemini:Callirrhoe": "guide", "gemini:Sadaltager": "guide", "kokoro:af_kore": "guide", "kokoro:am_adam": "guide",
  "gemini:Algenib": "character", "gemini:Leda": "character", "gemini:Fenrir": "character", "gemini:Gacrux": "character",
  "gemini:Enceladus": "character", "gemini:Achernar": "character", "gemini:Vindemiatrix": "character",
  "kokoro:am_santa": "character", "kokoro:am_onyx": "character",
};

function build(): CatalogVoice[] {
  const out: CatalogVoice[] = [];
  const add = (v: Omit<CatalogVoice, "ref" | "shortlist">) => {
    const ref = `${v.provider}:${v.id}`;
    out.push({ ...v, ref, shortlist: SHORTLIST[ref] });
  };
  for (const [id, gender, pitch, tone, pace, energy, best, avoid] of GEMINI) {
    add({ provider: "gemini", id, name: id, gender, age: "adult", accent: "US (neutral)", pitch, tone: list(tone), pace, energy, bestFor: list(best), avoidFor: list(avoid) });
  }
  for (const [id, accent, gender, age, pitch, tone, pace, energy, grade, best, avoid] of KOKORO) {
    add({ provider: "kokoro", id, name: id, gender, age, accent, pitch, tone: list(tone), pace, energy, grade, bestFor: list(best), avoidFor: list(avoid) });
  }
  for (const [id, name, gender, age, pitch, tone, pace, energy, best, avoid] of ELEVEN) {
    add({ provider: "elevenlabs", id, name, gender, age, accent: "US", pitch, tone: list(tone), pace, energy, bestFor: list(best), avoidFor: list(avoid) });
  }
  for (const [id, name, accent, gender, tone, best] of EDGE) {
    add({ provider: "edge", id, name, gender, age: "adult", accent, pitch: "mid", tone: list(tone), pace: "medium", energy: 5, bestFor: list(best), avoidFor: [] });
  }
  return out;
}

export const VOICE_CATALOGUE: readonly CatalogVoice[] = build();

const BY_REF = new Map(VOICE_CATALOGUE.map((v) => [v.ref, v]));

export function findVoice(ref: string): CatalogVoice | undefined {
  return BY_REF.get(ref);
}

export interface VoiceFilter {
  provider?: VoiceProvider;
  gender?: VoiceGender;
  accent?: string;
  role?: VoiceRole;
  shortlistOnly?: boolean;
  /** Matches name, tone, best-for (case-insensitive substring). */
  query?: string;
  maxEnergy?: number;
  minEnergy?: number;
}

export function filterVoices(voices: readonly CatalogVoice[], f: VoiceFilter): CatalogVoice[] {
  const q = f.query?.trim().toLowerCase();
  return voices.filter((v) => {
    if (f.provider && v.provider !== f.provider) return false;
    if (f.gender && v.gender !== f.gender) return false;
    if (f.accent && !v.accent.toLowerCase().startsWith(f.accent.toLowerCase())) return false;
    if (f.role && v.shortlist !== f.role) return false;
    if (f.shortlistOnly && !v.shortlist) return false;
    if (f.minEnergy !== undefined && v.energy < f.minEnergy) return false;
    if (f.maxEnergy !== undefined && v.energy > f.maxEnergy) return false;
    if (q && ![v.name, v.id, ...v.tone, ...v.bestFor].some((s) => s.toLowerCase().includes(q))) return false;
    return true;
  });
}
