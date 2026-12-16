import { describe, it, expect, vi } from "vitest";

vi.mock("@/lib/settings", () => ({ getSetting: vi.fn() }));

import {
  BudgetExceededError,
  ChunkFailedError,
  MAX_CHUNK_ATTEMPTS,
  buildCues,
  bytesPerSecond,
  chunkCharsFor,
  chunkCostCents,
  msUntilPacificMidnight,
  planChunks,
  quotaWaitMs,
  renderChunk,
  renderEpisodeChunks,
  summarizeProviders,
  hashChunk,
  type ChunkRecord,
  type ChunkStore,
  type QueueIO,
  type Synthesizer,
} from "@/lib/pipeline/narration-queue";
import { GeminiQuotaError } from "@/lib/pipeline/tts-gemini";

// ── In-memory collaborators ────────────────────────────────────────────────

function memoryStore() {
  const rows = new Map<number, ChunkRecord>();
  let nextId = 1;
  const store: ChunkStore = {
    async plan(episodeId, voice, chunks) {
      const keep = new Set<string>();
      for (const c0 of chunks) {
        const c = { ...c0, text: c0.text };
        const v = c0.voice ?? voice;
        keep.add(`${c.kind}:${c.idx}`);
        const existing = [...rows.values()].find((r) => r.episodeId === episodeId && r.kind === c.kind && r.idx === c.idx);
        if (!existing) {
          rows.set(nextId, { id: nextId, episodeId, kind: c.kind, idx: c.idx, text: c.text, voice: v, status: "pending", provider: null, storageKey: null, durationSecs: null, attempts: 0 });
          nextId++;
        } else if (hashChunk(existing.voice, existing.text) !== hashChunk(v, c.text)) {
          Object.assign(existing, { text: c.text, voice: v, status: "pending", provider: null, storageKey: null, durationSecs: null, attempts: 0 });
        } else if (existing.status !== "done") {
          Object.assign(existing, { status: "pending", attempts: 0 });
        }
      }
      for (const [id, r] of rows) if (r.episodeId === episodeId && !keep.has(`${r.kind}:${r.idx}`)) rows.delete(id);
      return [...rows.values()]
        .filter((r) => r.episodeId === episodeId)
        .sort((a, b) => (a.kind === b.kind ? a.idx - b.idx : a.kind === "narration" ? -1 : 1))
        .map(({ id, kind, idx, status, text }) => ({ id, kind, idx, status, chars: text.length }));
    },
    async get(id) {
      return rows.get(id) ?? null;
    },
    async recordAttempt(id) {
      const r = rows.get(id)!;
      return ++r.attempts;
    },
    async markDone(id, d) {
      Object.assign(rows.get(id)!, { status: "done", provider: d.provider, storageKey: d.storageKey, durationSecs: d.durationSecs });
    },
    async markFailed(id) {
      rows.get(id)!.status = "failed";
    },
    async markError() {},
  };
  return { store, rows };
}

const blobs = { put: vi.fn(async (_b: number, e: number, f: string) => `audio/e${e}/${f}`) };
const mp3 = (secs: number) => Buffer.alloc(secs * 16000, 1);

/** Direct-execution step adapter that records sleeps. */
function fakeIO(overrides: Partial<QueueIO> = {}) {
  const sleeps: { id: string; until: Date }[] = [];
  const progress: string[] = [];
  const ids: string[] = [];
  const io: QueueIO = {
    run: async (id, fn) => {
      ids.push(id);
      return fn();
    },
    sleepUntil: async (id, until) => void sleeps.push({ id, until }),
    progress: async (m) => void progress.push(m),
    checkCancelled: async () => {},
    overBudget: async () => false,
    ...overrides,
  };
  return { io, sleeps, progress, ids };
}

const NOW = new Date("2026-12-16T20:00:00Z"); // 12:00 in America/Los_Angeles (PST)
const baseArgs = {
  prefix: "audio-1",
  episodeId: 7,
  bookId: 1,
  voice: "adam",
  primary: "gemini" as const,
  fallbackOnQuota: false,
  now: () => NOW,
};
const LONG = Array.from({ length: 480 }, (_, i) => `Sentence number ${i} of the long test text.`).join(" "); // ~21k chars → 4 distinct gemini chunks

// ── Pure helpers ───────────────────────────────────────────────────────────

describe("planning and pure helpers", () => {
  it("chunks narration then commentary, indexed per kind, never empty", () => {
    const plan = planChunks(LONG, "A short commentary.", chunkCharsFor("gemini"));
    const narr = plan.filter((c) => c.kind === "narration");
    expect(narr.length).toBe(4);
    expect(narr.map((c) => c.idx)).toEqual([0, 1, 2, 3]);
    expect(plan.filter((c) => c.kind === "commentary")).toEqual([{ kind: "commentary", idx: 0, text: "A short commentary." }]);
    expect(plan.every((c) => c.text.length > 0 && c.text.length <= 6500)).toBe(true);
    expect(planChunks("text", "   ", 100).some((c) => c.kind === "commentary")).toBe(false);
  });

  it("provider tables", () => {
    expect(chunkCharsFor("gemini")).toBe(6500);
    expect(chunkCharsFor("kokoro")).toBe(6500); // one step per chunk: keep step counts low
    expect(chunkCharsFor("elevenlabs")).toBe(9000);
    expect(bytesPerSecond("edge")).toBe(12000);
    expect(bytesPerSecond("gemini")).toBe(16000);
    expect(chunkCostCents("gemini", 600)).toBe(10); // 10 min at 1¢/min
    expect(chunkCostCents("kokoro", 600)).toBe(0);
    expect(chunkCostCents("elevenlabs", 60)).toBe(18);
  });

  it("time until the next Pacific midnight", () => {
    expect(msUntilPacificMidnight(NOW)).toBe(12 * 3600 * 1000); // noon PST → 12h
    expect(msUntilPacificMidnight(new Date("2026-12-16T07:59:00Z"))).toBe(60 * 1000); // 23:59 PST
  });

  it("quota wait policy: short hint, first hintless = per-minute, repeated = daily reset", () => {
    expect(quotaWaitMs(1, 20, NOW)).toBe(25_000);
    expect(quotaWaitMs(1, null, NOW)).toBe(65_000);
    expect(quotaWaitMs(2, null, NOW)).toBe(12 * 3600 * 1000 + 5 * 60_000);
    expect(quotaWaitMs(1, 7200, NOW)).toBe(12 * 3600 * 1000 + 5 * 60_000); // hint too long to trust as RPM
  });

  it("summarizes providers honestly and builds cumulative cues", () => {
    expect(summarizeProviders(["gemini", "gemini"])).toBe("gemini");
    expect(summarizeProviders(["gemini", "edge"])).toBe("mixed");
    expect(summarizeProviders([null])).toBeNull();
    expect(buildCues([{ text: "a", durationSecs: 10.4 }, { text: "b", durationSecs: 20 }, { text: "c", durationSecs: 5 }])).toEqual([
      { startSec: 0, text: "a" },
      { startSec: 10, text: "b" },
      { startSec: 30, text: "c" },
    ]);
  });
});

// ── renderChunk ────────────────────────────────────────────────────────────

describe("renderChunk", () => {
  async function seeded() {
    const { store, rows } = memoryStore();
    const [c] = await store.plan(7, "adam", [{ kind: "narration", idx: 0, text: "Hello there." }]);
    return { store, rows, id: c.id };
  }
  const ctx = (id: number) => ({ id, bookId: 1, fallbackOnQuota: false });

  it("renders, stores the blob, and records the ACTUAL provider, measured duration and cost", async () => {
    const { store, rows, id } = await seeded();
    const synth: Synthesizer = vi.fn(async () => ({ buffer: mp3(120), provider: "edge" as const }));
    expect(await renderChunk({ store, synth, blobs }, ctx(id))).toEqual({ status: "done" });
    const r = rows.get(id)!;
    expect(r).toMatchObject({ status: "done", provider: "edge", durationSecs: 160 }); // 120*16000 B at edge's 12000 B/s
    expect(r.storageKey).toMatch(/^audio\/e7\/chunk-narration-0000-[0-9a-f]{8}\.mp3$/);
    expect(synth).toHaveBeenCalledWith({ text: "Hello there.", voice: "adam" }, { fallbackOnQuota: false });
  });

  it("is idempotent: a done chunk makes no provider call", async () => {
    const { store, id } = await seeded();
    const synth = vi.fn(async () => ({ buffer: mp3(5), provider: "gemini" as const }));
    await renderChunk({ store, synth, blobs }, ctx(id));
    await renderChunk({ store, synth, blobs }, ctx(id));
    expect(synth).toHaveBeenCalledTimes(1);
  });

  it("a quota error is RETURNED (not thrown) and not counted as a failure", async () => {
    const { store, rows, id } = await seeded();
    const synth: Synthesizer = async () => {
      throw new GeminiQuotaError("429", 42);
    };
    expect(await renderChunk({ store, synth, blobs }, ctx(id))).toEqual({ status: "quota", retryAfterSecs: 42, detail: "429" });
    expect(rows.get(id)).toMatchObject({ status: "pending", attempts: 1 });
  });

  it("counts the attempt before calling, retries transient errors, fails after the budget", async () => {
    const { store, rows, id } = await seeded();
    const seen: number[] = [];
    const synth: Synthesizer = async () => {
      seen.push(rows.get(id)!.attempts); // attempts already incremented when the provider is called
      throw new Error("ws failed");
    };
    for (let i = 1; i < MAX_CHUNK_ATTEMPTS; i++) {
      expect(await renderChunk({ store, synth, blobs }, ctx(id))).toEqual({ status: "retry", error: "ws failed" });
    }
    expect(await renderChunk({ store, synth, blobs }, ctx(id))).toEqual({ status: "failed", error: "ws failed" });
    expect(seen).toEqual([1, 2, 3]);
    expect(rows.get(id)!.status).toBe("failed");
  });
});

// ── renderEpisodeChunks ────────────────────────────────────────────────────

describe("renderEpisodeChunks", () => {
  const deps = (store: ChunkStore, synth: Synthesizer) => ({ store, synth, blobs });

  it("renders every chunk in playback order, one step each", async () => {
    const { store, rows } = memoryStore();
    const order: string[] = [];
    const synth: Synthesizer = async ({ text }) => {
      order.push(text.slice(0, 3));
      return { buffer: mp3(10), provider: "gemini" };
    };
    const { io, ids } = fakeIO();
    await renderEpisodeChunks(io, deps(store, synth), { ...baseArgs, transcript: LONG, commentary: "Guide words here." });
    expect([...rows.values()].every((r) => r.status === "done")).toBe(true);
    expect(rows.size).toBe(5); // 4 narration + 1 commentary
    expect(order.length).toBe(5);
    expect(order[4]).toBe("Gui"); // commentary last
    // Steps are per GROUP of chunks (≤ one chunk's worth of text), never more than one per chunk.
    const groupSteps = ids.filter((i) => /-g\d+-r0$/.test(i)).length;
    expect(groupSteps).toBeGreaterThanOrEqual(4);
    expect(groupSteps).toBeLessThanOrEqual(5);
  });

  it("RESUMES without re-rendering: chunks already done are skipped on a new run", async () => {
    const { store, rows } = memoryStore();
    const synth = vi.fn<Synthesizer>(async () => ({ buffer: mp3(10), provider: "gemini" as const }));
    // First run: the 3rd chunk always fails (a provider outage on that text).
    const failingText = planChunks(LONG, "", chunkCharsFor("gemini"))[2].text;
    const dying: Synthesizer = async (req, opts) => {
      if (req.text === failingText) throw new Error("outage");
      return synth(req, opts);
    };
    await expect(
      renderEpisodeChunks(fakeIO().io, deps(store, dying), { ...baseArgs, transcript: LONG, commentary: "" })
    ).rejects.toThrow(); // 3 attempts → ChunkFailedError eventually
    const doneBefore = [...rows.values()].filter((r) => r.status === "done").length;
    expect(doneBefore).toBe(2);
    synth.mockClear();

    await renderEpisodeChunks(fakeIO().io, deps(store, synth), { ...baseArgs, transcript: LONG, commentary: "" });
    expect(synth).toHaveBeenCalledTimes(4 - doneBefore); // only the missing chunks pay again
    expect([...rows.values()].every((r) => r.status === "done")).toBe(true);
  });

  it("pauses on a quota, sleeps the hinted time, resumes the SAME chunk, never re-renders earlier ones", async () => {
    const { store } = memoryStore();
    const textsRendered: string[] = [];
    let quotaOnce = true;
    const synth: Synthesizer = async ({ text }) => {
      textsRendered.push(text);
      if (textsRendered.length === 2 && quotaOnce) {
        quotaOnce = false;
        throw new GeminiQuotaError("per-minute", 20);
      }
      return { buffer: mp3(10), provider: "gemini" };
    };
    const { io, sleeps, progress } = fakeIO();
    await renderEpisodeChunks(io, deps(store, synth), { ...baseArgs, transcript: LONG, commentary: "" });
    expect(sleeps.length).toBe(1);
    expect(sleeps[0].until.getTime()).toBe(NOW.getTime() + 25_000);
    expect(progress.some((m) => m.startsWith("paused: provider quota reached"))).toBe(true);
    expect(textsRendered.length).toBe(5); // 4 chunks + 1 retry of chunk 2
    expect(textsRendered[1]).toBe(textsRendered[2]); // the quota'd chunk was retried, not skipped
    expect(textsRendered[0]).not.toBe(textsRendered[1]);
  });

  it("a repeated quota means the daily limit: sleeps until the next Pacific midnight", async () => {
    const { store } = memoryStore();
    let n = 0;
    const synth: Synthesizer = async () => {
      if (++n <= 2) throw new GeminiQuotaError("quota", null);
      return { buffer: mp3(10), provider: "gemini" };
    };
    const { io, sleeps } = fakeIO();
    await renderEpisodeChunks(io, deps(store, synth), { ...baseArgs, transcript: "One short chunk.", commentary: "" });
    expect(sleeps.map((s) => s.until.getTime() - NOW.getTime())).toEqual([65_000, 12 * 3600_000 + 5 * 60_000]);
  });

  it("stops before spending when the cost cap is reached", async () => {
    const { store } = memoryStore();
    const synth = vi.fn(async () => ({ buffer: mp3(10), provider: "gemini" as const }));
    const { io } = fakeIO({ overBudget: async () => true });
    await expect(renderEpisodeChunks(io, deps(store, synth), { ...baseArgs, transcript: LONG, commentary: "" })).rejects.toBeInstanceOf(BudgetExceededError);
    expect(synth).not.toHaveBeenCalled();
  });

  it("surfaces a permanently failing chunk and an empty transcript", async () => {
    const { store } = memoryStore();
    const bad: Synthesizer = async () => {
      throw new Error("boom");
    };
    const err = await renderEpisodeChunks(fakeIO().io, deps(store, bad), { ...baseArgs, transcript: "Short.", commentary: "" }).catch((e) => e);
    expect(err).toBeInstanceOf(ChunkFailedError);
    expect(err.message).toMatch(/Chunk 1\/1 failed: boom/);

    await expect(renderEpisodeChunks(fakeIO().io, deps(memoryStore().store, bad), { ...baseArgs, transcript: "  ", commentary: "x" })).rejects.toThrow(/no transcript/);
  });

  it("a cancelled job stops the render without calling the provider", async () => {
    const { store } = memoryStore();
    const synth = vi.fn(async () => ({ buffer: mp3(1), provider: "gemini" as const }));
    const { io } = fakeIO({
      checkCancelled: async () => {
        throw new Error("cancelled");
      },
    });
    await expect(renderEpisodeChunks(io, deps(store, synth), { ...baseArgs, transcript: LONG, commentary: "" })).rejects.toThrow("cancelled");
    expect(synth).not.toHaveBeenCalled();
  });

  it("a changed voice re-plans: the old audio is not reused", async () => {
    const { store, rows } = memoryStore();
    const synth = vi.fn(async () => ({ buffer: mp3(10), provider: "gemini" as const }));
    await renderEpisodeChunks(fakeIO().io, deps(store, synth), { ...baseArgs, transcript: "One chunk of text.", commentary: "" });
    expect(synth).toHaveBeenCalledTimes(1);
    await renderEpisodeChunks(fakeIO().io, deps(store, synth), { ...baseArgs, voice: "rachel", transcript: "One chunk of text.", commentary: "" });
    expect(synth).toHaveBeenCalledTimes(2);
    expect([...rows.values()][0].voice).toBe("rachel");
  });
});

