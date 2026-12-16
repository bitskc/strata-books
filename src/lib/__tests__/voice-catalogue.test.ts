import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/settings", () => ({ getSetting: vi.fn(), setSetting: vi.fn() }));

import { getSetting } from "@/lib/settings";
import { VOICE_CATALOGUE, filterVoices, findVoice, PAID_PROVIDERS } from "@/lib/voice-catalogue";
import { sanitizePrefs } from "@/lib/voice-prefs";
import { GEMINI_VOICE_NAMES, resolveGeminiVoice } from "@/lib/pipeline/tts-gemini";
import { resolveKokoroVoice } from "@/lib/pipeline/tts-kokoro";
import { resolveEdgeVoice } from "@/lib/pipeline/tts-edge";
import { resolveElevenLabsVoiceId } from "@/lib/pipeline/tts-elevenlabs";
import { parseVoiceRef, synthesizeWithFallback, type TTSDriver } from "@/lib/pipeline/tts";

const byProvider = (p: string) => VOICE_CATALOGUE.filter((v) => v.provider === p);

describe("catalogue completeness", () => {
  it("has the full documented sets", () => {
    expect(byProvider("gemini").length).toBe(30);
    expect(byProvider("kokoro").length).toBe(28);
    expect(byProvider("elevenlabs").length).toBe(3);
    expect(byProvider("edge").length).toBe(16);
    expect(new Set(VOICE_CATALOGUE.map((v) => v.ref)).size).toBe(VOICE_CATALOGUE.length);
  });

  it("every voice is fully described", () => {
    for (const v of VOICE_CATALOGUE) {
      expect(v.ref).toBe(`${v.provider}:${v.id}`);
      expect(v.tone.length, v.ref).toBeGreaterThan(0);
      expect(v.bestFor.length, v.ref).toBeGreaterThan(0);
      expect(v.energy, v.ref).toBeGreaterThanOrEqual(1);
      expect(v.energy, v.ref).toBeLessThanOrEqual(10);
      expect(["F", "M", "N"]).toContain(v.gender);
    }
  });

  it("every voice id is accepted AS-IS by its provider's resolver (no silent default)", () => {
    for (const v of byProvider("gemini")) expect(resolveGeminiVoice(v.id), v.ref).toBe(v.id);
    expect(byProvider("gemini").map((v) => v.id).sort()).toEqual([...GEMINI_VOICE_NAMES].sort());
    for (const v of byProvider("kokoro")) expect(resolveKokoroVoice(v.id), v.ref).toBe(v.id);
    for (const v of byProvider("edge")) expect(resolveEdgeVoice(v.id), v.ref).toBe(v.id);
    for (const v of byProvider("elevenlabs")) expect(resolveElevenLabsVoiceId(v.id), v.ref).toMatch(/^[A-Za-z0-9]{20}$/);
  });

  it("the shortlist is a small audition set covering all three roles", () => {
    const short = VOICE_CATALOGUE.filter((v) => v.shortlist);
    expect(short.length).toBeGreaterThanOrEqual(12);
    expect(short.length).toBeLessThanOrEqual(30);
    expect(new Set(short.map((v) => v.shortlist))).toEqual(new Set(["narrator", "guide", "character"]));
    expect(findVoice("gemini:Rasalgethi")?.shortlist).toBe("narrator");
    expect(findVoice("kokoro:bf_emma")?.accent).toBe("UK");
  });

  it("paid providers are the ones that cost quota or money", () => {
    expect([...PAID_PROVIDERS].sort()).toEqual(["elevenlabs", "gemini"]);
  });
});

describe("filtering", () => {
  it("combines provider, gender, accent, role and text queries", () => {
    const ukMaleKokoro = filterVoices(VOICE_CATALOGUE, { provider: "kokoro", gender: "M", accent: "UK" });
    expect(ukMaleKokoro.map((v) => v.id).sort()).toEqual(["bm_daniel", "bm_fable", "bm_george", "bm_lewis"]);
    expect(filterVoices(VOICE_CATALOGUE, { role: "guide" }).every((v) => v.shortlist === "guide")).toBe(true);
    expect(filterVoices(VOICE_CATALOGUE, { query: "gravelly" }).map((v) => v.id)).toContain("Algenib");
    expect(filterVoices(VOICE_CATALOGUE, { provider: "gemini", maxEnergy: 3 }).every((v) => v.energy <= 3)).toBe(true);
    expect(filterVoices(VOICE_CATALOGUE, { shortlistOnly: true }).every((v) => !!v.shortlist)).toBe(true);
  });
});

describe("prefs sanitising", () => {
  it("keeps only catalogue refs, dedupes, lets hide beat favorite, bounds notes", () => {
    const p = sanitizePrefs({
      favorites: ["gemini:Charon", "gemini:Charon", "nope:x", 5, "kokoro:af_heart"],
      hidden: ["kokoro:af_heart", "gemini:Zephyr"],
      notes: { "gemini:Charon": "  steady  ", "nope:x": "ignored", "gemini:Kore": "x".repeat(900), "gemini:Puck": "   " },
    });
    expect(p.favorites).toEqual(["gemini:Charon"]);
    expect(p.hidden).toEqual(["kokoro:af_heart", "gemini:Zephyr"]);
    expect(p.notes["gemini:Charon"]).toBe("steady");
    expect(p.notes["gemini:Kore"].length).toBe(500);
    expect(p.notes["nope:x"]).toBeUndefined();
    expect(p.notes["gemini:Puck"]).toBeUndefined();
    expect(sanitizePrefs(null)).toEqual({ favorites: [], hidden: [], notes: {} });
  });
});

describe("voice refs pin the provider", () => {
  beforeEach(() => vi.mocked(getSetting).mockReset());
  const driver = (name: TTSDriver["name"], tag: string): TTSDriver & { synthesize: ReturnType<typeof vi.fn> } => ({
    name,
    synthesize: vi.fn(async () => Buffer.from(tag)),
    synthesizeWithCues: vi.fn(),
  });

  it("parses prefixes; unprefixed voices stay provider-agnostic", () => {
    expect(parseVoiceRef("gemini:Charon")).toEqual({ provider: "gemini", id: "Charon" });
    expect(parseVoiceRef("kokoro:af_heart(0.6)+af_bella(0.4)")).toEqual({ provider: "kokoro", id: "af_heart(0.6)+af_bella(0.4)" });
    expect(parseVoiceRef("adam")).toEqual({ provider: null, id: "adam" });
    expect(parseVoiceRef("weird:thing")).toEqual({ provider: null, id: "weird:thing" });
  });

  it("a gemini: voice renders on Gemini with the bare id even when TTS_PROVIDER is edge", async () => {
    vi.mocked(getSetting).mockImplementation(async (k) => ({ TTS_PROVIDER: "edge" } as Record<string, string>)[k]);
    const gemini = driver("gemini", "g");
    const edge = driver("edge", "e");
    const r = await synthesizeWithFallback({ text: "hi", voice: "gemini:Charon" }, { gemini, edge });
    expect(r.provider).toBe("gemini");
    expect(gemini.synthesize).toHaveBeenCalledWith({ text: "hi", voice: "Charon" });
    expect(edge.synthesize).not.toHaveBeenCalled();
  });

  it("when the pinned provider fails, the fallback speaks with the default Strata voice and reports itself", async () => {
    vi.mocked(getSetting).mockImplementation(async () => undefined); // default chain for gemini: edge
    const gemini = driver("gemini", "g");
    gemini.synthesize.mockRejectedValue(new Error("down"));
    const edge = driver("edge", "e");
    const r = await synthesizeWithFallback({ text: "hi", voice: "gemini:Charon" }, { gemini, edge });
    expect(r.provider).toBe("edge");
    expect(edge.synthesize).toHaveBeenCalledWith({ text: "hi", voice: "adam" });
  });

  it("ElevenLabs accepts a raw voice id", () => {
    expect(resolveElevenLabsVoiceId("EXAVITQu4vr4xnSDxMaL")).toBe("EXAVITQu4vr4xnSDxMaL");
    expect(resolveElevenLabsVoiceId("rachel")).toBe("21m00Tcm4TlvDq8ikWAM");
    expect(resolveElevenLabsVoiceId("junk")).toBe("pNInz6obpgDQGcFmaJgB"); // adam default
  });
});

// ── Verified-against-bassed fixtures ─────────────────────────────────────
// bassed's api/tts.js GEMINI_VOICES and kit/engine/tts-engine.js KOKORO_VOICES
// (the ids its live shim/API accept). The other 21 Kokoro ids come from the
// Kokoro-82M voice list, not from bassed — see docs/kokoro-server.md.
const BASSED_GEMINI = [
  "Zephyr", "Puck", "Charon", "Kore", "Orus", "Fenrir", "Leda", "Aoede", "Callirrhoe", "Autonoe", "Enceladus",
  "Iapetus", "Umbriel", "Algieba", "Despina", "Erinome", "Algenib", "Rasalgethi", "Laomedeia", "Achernar",
  "Alnilam", "Schedar", "Gacrux", "Pulcherrima", "Achird", "Zubenelgenubi", "Vindemiatrix", "Sadachbia",
  "Sadaltager", "Sulafat",
];
const BASSED_KOKORO = ["af_heart", "af_bella", "af_sky", "am_adam", "am_michael", "bf_emma", "bm_george"];

describe("ids match the verified sources", () => {
  it("Gemini ids equal bassed's verified list exactly", () => {
    expect(byProvider("gemini").map((v) => v.id).sort()).toEqual([...BASSED_GEMINI].sort());
  });

  it("every Kokoro voice bassed has verified is in the catalogue", () => {
    const ids = byProvider("kokoro").map((v) => v.id);
    for (const id of BASSED_KOKORO) expect(ids).toContain(id);
  });
});

import { resolveVoiceProvider, fallbackVoiceFor } from "@/lib/pipeline/tts";

describe("pinned voices and the audio gate", () => {
  beforeEach(() => vi.mocked(getSetting).mockReset());

  it("a gemini: voice resolves to gemini even when the global provider is elevenlabs with no key", async () => {
    vi.mocked(getSetting).mockImplementation(async () => undefined); // default global = elevenlabs
    expect(await resolveVoiceProvider("gemini:Charon")).toBe("gemini");
    expect(await resolveVoiceProvider("kokoro:bf_emma")).toBe("kokoro");
    expect(await resolveVoiceProvider("adam")).toBe("elevenlabs");
    expect(await resolveVoiceProvider(null)).toBe("elevenlabs");
  });

  it("fallback voice follows the pinned voice's gender", () => {
    expect(fallbackVoiceFor("gemini:Sulafat")).toBe("rachel");
    expect(fallbackVoiceFor("gemini:Charon")).toBe("adam");
    expect(fallbackVoiceFor("kokoro:bf_emma")).toBe("rachel");
    expect(fallbackVoiceFor("unknown:x")).toBe("adam");
  });
});
