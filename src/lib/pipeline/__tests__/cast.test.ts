import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/settings", () => ({ getSetting: vi.fn() }));

import {
  analyzeSpeakers,
  autoCast,
  planCastChunks,
  speakerPlanIsFaithful,
  type CastMember,
} from "@/lib/pipeline/cast";
import { groupPending } from "@/lib/pipeline/narration-queue";
import { normalizeCastVoice } from "@/lib/pipeline/cast-store";
import { VOICE_CATALOGUE } from "@/lib/voice-catalogue";

const POOL = VOICE_CATALOGUE.filter((v) => v.provider === "gemini" || v.provider === "kokoro");

const member = (name: string, role: CastMember["role"], extra: Partial<CastMember> = {}): CastMember => ({
  name, role, gender: null, ageBand: null, traits: null, linesCount: 0, voiceRef: null, locked: false, ...extra,
});

const seg = (speaker: string, text: string) => ({ speaker, text });

describe("analyzeSpeakers", () => {
  it("counts lines per speaker across episodes, excludes the narrator, busiest first", () => {
    const stats = analyzeSpeakers([
      { episodeId: 1, segments: [seg("Narrator", "n"), seg("Darcy", "a"), seg("Elizabeth", "bb"), seg("Darcy", "c")] },
      { episodeId: 2, segments: [seg("Darcy", "d"), seg("Jane", "e")] },
    ]);
    expect(stats.map((s) => [s.name, s.lines])).toEqual([["Darcy", 3], ["Elizabeth", 1], ["Jane", 1]]);
    expect(stats[0].episodeIds).toEqual([1, 2]);
    expect(stats.find((s) => s.name === "Narrator")).toBeUndefined();
  });
});

describe("autoCast", () => {
  const stats = analyzeSpeakers([
    { episodeId: 1, segments: [seg("Darcy", "x"), seg("Darcy", "x"), seg("Elizabeth", "y"), seg("Bingley", "z")] },
    { episodeId: 2, segments: [seg("Jane", "q"), seg("Mrs Bennet", "r")] },
  ]);
  const base = (): CastMember[] => [
    member("Narrator", "narrator"),
    member("Guide", "guide"),
    member("Darcy", "character", { gender: "M", ageBand: "adult", traits: "stern serious", linesCount: 2 }),
    member("Elizabeth", "character", { gender: "F", ageBand: "young", linesCount: 1 }),
    member("Bingley", "character", { gender: "M", ageBand: "young", linesCount: 1 }),
    member("Jane", "character", { gender: "F", ageBand: "young", linesCount: 1 }),
    member("Mrs Bennet", "character", { gender: "F", ageBand: "senior", linesCount: 1 }),
  ];
  const voices = (cast: CastMember[]) => Object.fromEntries(cast.map((m) => [m.name, m.voiceRef]));

  it("gives narrator and guide different voices, and characters different from both", () => {
    const v = voices(autoCast(base(), stats, { pool: POOL }));
    expect(v.Narrator && v.Guide && v.Narrator !== v.Guide).toBeTruthy();
    for (const n of ["Darcy", "Elizabeth", "Bingley", "Jane", "Mrs Bennet"]) {
      expect(v[n], n).toBeTruthy();
      expect([v.Narrator, v.Guide]).not.toContain(v[n]);
    }
  });

  it("never gives two speakers who share an episode the same voice", () => {
    const v = voices(autoCast(base(), stats, { pool: POOL }));
    const ep1 = ["Darcy", "Elizabeth", "Bingley"].map((n) => v[n]);
    const ep2 = ["Jane", "Mrs Bennet"].map((n) => v[n]);
    expect(new Set(ep1).size).toBe(3);
    expect(new Set(ep2).size).toBe(2);
  });

  it("matches gender when voices exist", () => {
    const cast = autoCast(base(), stats, { pool: POOL });
    const gender = (ref: string | null) => POOL.find((v) => v.ref === ref)?.gender;
    expect(gender(cast.find((m) => m.name === "Darcy")!.voiceRef)).toBe("M");
    expect(gender(cast.find((m) => m.name === "Elizabeth")!.voiceRef)).toBe("F");
    expect(gender(cast.find((m) => m.name === "Mrs Bennet")!.voiceRef)).toBe("F");
  });

  it("never changes a locked member or one that already has a voice", () => {
    const cast = base();
    cast[2] = { ...cast[2], voiceRef: "gemini:Algenib", locked: true };
    const out = autoCast(cast, stats, { pool: POOL });
    expect(out[2].voiceRef).toBe("gemini:Algenib");
    // and nobody else who shares Darcy's episode takes it
    expect(out.filter((m) => m.voiceRef === "gemini:Algenib").map((m) => m.name)).toEqual(["Darcy"]);
  });

  it("minor characters in different episodes may share a voice when the pool is tiny; majors stay distinct", () => {
    const tiny = POOL.filter((v) => v.ref === "kokoro:af_heart" || v.ref === "kokoro:am_michael" || v.ref === "kokoro:bf_emma" || v.ref === "kokoro:bm_george");
    const crowd = analyzeSpeakers([
      { episodeId: 1, segments: [seg("A", "x"), seg("B", "x")] },
      { episodeId: 2, segments: [seg("C", "x"), seg("D", "x")] },
    ]);
    const cast = autoCast(
      [member("Narrator", "narrator"), ...["A", "B", "C", "D"].map((n) => member(n, "character", { linesCount: 1 }))],
      crowd,
      { pool: tiny }
    );
    const v = voices(cast);
    expect(v.A).not.toBe(v.B); // share episode 1
    expect(v.C).not.toBe(v.D); // share episode 2
    expect(Object.values(v).every(Boolean)).toBe(true);
  });

  it("leaves a member unassigned (narrator reads) when no voice can satisfy the rules", () => {
    const one = POOL.filter((v) => v.ref === "kokoro:af_heart");
    const s = analyzeSpeakers([{ episodeId: 1, segments: [seg("A", "x"), seg("B", "x")] }]);
    const cast = autoCast([member("A", "character", { linesCount: 1 }), member("B", "character", { linesCount: 1 })], s, { pool: one });
    expect(cast.filter((m) => m.voiceRef).length).toBe(1);
    expect(cast.filter((m) => !m.voiceRef).length).toBe(1);
  });

  it("is deterministic", () => {
    expect(voices(autoCast(base(), stats, { pool: POOL }))).toEqual(voices(autoCast(base(), stats, { pool: POOL })));
  });
});

describe("cutting a cast episode", () => {
  const voiceFor = (s: string) => ({ Narrator: "gemini:Charon", Darcy: "gemini:Algenib", Elizabeth: "gemini:Leda" }[s] ?? "gemini:Charon");

  it("makes one chunk per run of the same voice, in order, with per-chunk voices", () => {
    const chunks = planCastChunks({
      voiceFor,
      maxChars: 6500,
      segments: [
        seg("Narrator", "He entered."), seg("Darcy", "\u201CGood day.\u201D"), seg("Narrator", "She curtsied."),
        seg("Elizabeth", "\u201CSir.\u201D"), seg("Narrator", "A pause."), seg("Stranger", "\u201CHm.\u201D"),
      ],
    });
    expect(chunks.map((c) => [c.voice, c.text])).toEqual([
      ["gemini:Charon", "He entered."],
      ["gemini:Algenib", "\u201CGood day.\u201D"],
      ["gemini:Charon", "She curtsied."],
      ["gemini:Leda", "\u201CSir.\u201D"],
      ["gemini:Charon", "A pause. \u201CHm.\u201D"], // unknown speaker falls back to the narrator and merges
    ]);
    expect(chunks.map((c) => c.idx)).toEqual([0, 1, 2, 3, 4]);
  });

  it("merges a narrator/character pair that share a voice and splits long runs", () => {
    const long = "Sentence number one. ".repeat(400);
    const chunks = planCastChunks({ voiceFor: () => "kokoro:am_michael", maxChars: 6500, segments: [seg("Narrator", long), seg("Darcy", "tail.")] });
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((c) => c.text.length <= 6500 && c.voice === "kokoro:am_michael")).toBe(true);
  });

  it("trusts an annotation only if it kept the text", () => {
    const transcript = "word ".repeat(1000).trim();
    expect(speakerPlanIsFaithful([{ text: transcript }], transcript)).toBe(true);
    expect(speakerPlanIsFaithful([{ text: transcript.slice(0, 700) }], transcript)).toBe(false); // dropped text
    expect(speakerPlanIsFaithful([{ text: `${transcript} ${transcript}` }], transcript)).toBe(false); // invented text
    expect(speakerPlanIsFaithful([], transcript)).toBe(false);
  });
});

describe("step batching and legacy voices", () => {
  it("groups consecutive pending chunks up to the size budget and skips done ones", () => {
    const c = (id: number, chars: number, status: "pending" | "done" = "pending") => ({ id, chars, status });
    const groups = groupPending([c(1, 3000), c(2, 3000), c(3, 3000), c(4, 100, "done"), c(5, 200)], 6500);
    expect(groups.map((g) => g.map((x) => x.id))).toEqual([[1, 2], [3, 5]]);
    expect(groupPending([c(1, 9000)], 6500).map((g) => g.length)).toEqual([1]); // an oversize chunk is its own group
  });

  it("raw legacy voice ids render on ElevenLabs; refs and Strata keys are untouched", () => {
    expect(normalizeCastVoice("EXAVITQu4vr4xnSDxMaL")).toBe("elevenlabs:EXAVITQu4vr4xnSDxMaL");
    expect(normalizeCastVoice("gemini:Charon")).toBe("gemini:Charon");
    expect(normalizeCastVoice("adam")).toBe("adam");
    expect(normalizeCastVoice(null)).toBeNull();
  });
});
