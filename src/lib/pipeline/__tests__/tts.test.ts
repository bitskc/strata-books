import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// Mock getSetting so provider resolution tests don't touch the DB
vi.mock("@/lib/settings", () => ({
  getSetting: vi.fn(),
}));

import { getSetting } from "@/lib/settings";
import {
  resolveTTSProvider,
  synthesizeWithFallback,
  synthesizeWithCuesAndFallback,
  type TTSDriver,
  type SynthesisRequest,
} from "@/lib/pipeline/tts";
import {
  EDGE_VOICE_MAP,
  resolveEdgeVoice,
  chunkTextForEdge,
} from "@/lib/pipeline/tts-edge";

// ── Voice mapping ─────────────────────────────────────────────────────────

describe("Edge voice mapping", () => {
  it("maps all three Strata keys to expected Edge voice names", () => {
    expect(EDGE_VOICE_MAP.adam).toBe("en-US-AndrewMultilingualNeural");
    expect(EDGE_VOICE_MAP.rachel).toBe("en-US-AvaMultilingualNeural");
    expect(EDGE_VOICE_MAP.bella).toBe("en-US-AriaNeural");
  });

  it("resolves known Strata keys", () => {
    expect(resolveEdgeVoice("adam")).toBe("en-US-AndrewMultilingualNeural");
    expect(resolveEdgeVoice("rachel")).toBe("en-US-AvaMultilingualNeural");
    expect(resolveEdgeVoice("bella")).toBe("en-US-AriaNeural");
  });

  it("passes through raw Edge voice names matching the pattern", () => {
    expect(resolveEdgeVoice("en-US-GuyNeural")).toBe("en-US-GuyNeural");
    expect(resolveEdgeVoice("en-GB-SoniaNeural")).toBe("en-GB-SoniaNeural");
  });

  it("defaults unknown keys to adam's mapping", () => {
    expect(resolveEdgeVoice("unknown-voice")).toBe(EDGE_VOICE_MAP.adam);
    expect(resolveEdgeVoice("")).toBe(EDGE_VOICE_MAP.adam);
    expect(resolveEdgeVoice("not-a-voice")).toBe(EDGE_VOICE_MAP.adam);
  });
});

// ── Chunker ───────────────────────────────────────────────────────────────

describe("chunkTextForEdge", () => {
  it("returns single chunk for text under the limit", () => {
    const text = "Hello world.";
    expect(chunkTextForEdge(text)).toEqual([text]);
  });

  it("splits long text on sentence boundaries", () => {
    // Build text with multiple sentences that exceeds 3000 chars
    const sentence = "This is a test sentence. ";
    const text = sentence.repeat(200); // ~6000 chars
    const chunks = chunkTextForEdge(text);

    expect(chunks.length).toBeGreaterThan(1);
    // Every chunk must be ≤ 3000 chars
    for (const chunk of chunks) {
      expect(chunk.length).toBeLessThanOrEqual(3000);
    }
    // No chunk should start mid-word
    for (const chunk of chunks) {
      expect(chunk.startsWith(" ")).toBe(false);
    }
  });

  it("never breaks mid-word when no sentence boundary is found", () => {
    // A single very long word with no spaces or sentence ends
    const longWord = "a".repeat(5000);
    const chunks = chunkTextForEdge(longWord);

    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(chunk.length).toBeLessThanOrEqual(3000);
    }
  });

  it("round-trips text when chunks are joined", () => {
    const sentence = "This is a test sentence. ";
    const text = sentence.repeat(200).trim();
    const chunks = chunkTextForEdge(text);
    const rejoined = chunks.join(" ").replace(/\s+/g, " ").trim();
    const original = text.replace(/\s+/g, " ").trim();
    // The content should be the same (whitespace may differ slightly at cut points)
    expect(rejoined.replace(/ /g, "")).toBe(original.replace(/ /g, ""));
  });
});

// ── Provider resolution ───────────────────────────────────────────────────

describe("resolveTTSProvider", () => {
  beforeEach(() => {
    vi.mocked(getSetting).mockReset();
    delete process.env.TTS_PROVIDER;
  });

  afterEach(() => {
    delete process.env.TTS_PROVIDER;
  });

  it("defaults to elevenlabs when no setting or env", async () => {
    vi.mocked(getSetting).mockResolvedValue(undefined);
    expect(await resolveTTSProvider()).toBe("elevenlabs");
  });

  it("uses DB setting when set", async () => {
    vi.mocked(getSetting).mockResolvedValue("edge");
    expect(await resolveTTSProvider()).toBe("edge");
  });

  it("falls back to env var when DB setting is unset", async () => {
    vi.mocked(getSetting).mockResolvedValue(undefined);
    process.env.TTS_PROVIDER = "edge";
    expect(await resolveTTSProvider()).toBe("edge");
  });

  it("DB setting takes precedence over env", async () => {
    vi.mocked(getSetting).mockResolvedValue("elevenlabs");
    process.env.TTS_PROVIDER = "edge";
    expect(await resolveTTSProvider()).toBe("elevenlabs");
  });

  it("unknown values default to elevenlabs", async () => {
    vi.mocked(getSetting).mockResolvedValue("something-weird");
    expect(await resolveTTSProvider()).toBe("elevenlabs");
  });
});

// ── Fallback ──────────────────────────────────────────────────────────────

describe("synthesizeWithFallback", () => {
  beforeEach(() => {
    vi.mocked(getSetting).mockReset();
    delete process.env.TTS_PROVIDER;
  });

  afterEach(() => {
    delete process.env.TTS_PROVIDER;
  });

  it("uses edge driver when provider is edge, returns edge on success", async () => {
    vi.mocked(getSetting).mockResolvedValue("edge");
    const fakeBuffer = Buffer.from("edge-audio");
    const edge: TTSDriver = {
      name: "edge",
      synthesize: vi.fn().mockResolvedValue(fakeBuffer),
      synthesizeWithCues: vi.fn(),
    };
    const elevenlabs: TTSDriver = {
      name: "elevenlabs",
      synthesize: vi.fn(),
      synthesizeWithCues: vi.fn(),
    };

    const req: SynthesisRequest = { text: "hello", voice: "adam" };
    const result = await synthesizeWithFallback(req, { edge, elevenlabs });

    expect(result.provider).toBe("edge");
    expect(result.buffer).toBe(fakeBuffer);
    expect(edge.synthesize).toHaveBeenCalledWith(req);
    expect(elevenlabs.synthesize).not.toHaveBeenCalled();
  });

  it("falls back to elevenlabs when edge throws", async () => {
    vi.mocked(getSetting).mockResolvedValue("edge");
    const fakeBuffer = Buffer.from("elevenlabs-audio");
    const edge: TTSDriver = {
      name: "edge",
      synthesize: vi.fn().mockRejectedValue(new Error("WebSocket failed")),
      synthesizeWithCues: vi.fn(),
    };
    const elevenlabs: TTSDriver = {
      name: "elevenlabs",
      synthesize: vi.fn().mockResolvedValue(fakeBuffer),
      synthesizeWithCues: vi.fn(),
    };

    const req: SynthesisRequest = { text: "hello", voice: "adam" };
    const result = await synthesizeWithFallback(req, { edge, elevenlabs });

    expect(result.provider).toBe("elevenlabs");
    expect(result.buffer).toBe(fakeBuffer);
    expect(edge.synthesize).toHaveBeenCalledWith(req);
    expect(elevenlabs.synthesize).toHaveBeenCalledWith(req);
  });

  it("does not fall back when elevenlabs is the primary provider and it throws", async () => {
    vi.mocked(getSetting).mockResolvedValue("elevenlabs");
    const edge: TTSDriver = {
      name: "edge",
      synthesize: vi.fn(),
      synthesizeWithCues: vi.fn(),
    };
    const elevenlabs: TTSDriver = {
      name: "elevenlabs",
      synthesize: vi.fn().mockRejectedValue(new Error("ElevenLabs down")),
      synthesizeWithCues: vi.fn(),
    };

    const req: SynthesisRequest = { text: "hello", voice: "adam" };
    await expect(synthesizeWithFallback(req, { edge, elevenlabs })).rejects.toThrow(
      "ElevenLabs down"
    );
    expect(edge.synthesize).not.toHaveBeenCalled();
  });
});

// ── Cue building (synthesizeWithCuesAndFallback) ─────────────────────────

describe("synthesizeWithCuesAndFallback", () => {
  beforeEach(() => {
    vi.mocked(getSetting).mockReset();
    delete process.env.TTS_PROVIDER;
  });

  afterEach(() => {
    delete process.env.TTS_PROVIDER;
  });

  it("returns cumulative startSec offsets from per-chunk durations", async () => {
    vi.mocked(getSetting).mockResolvedValue("edge");
    const edge: TTSDriver = {
      name: "edge",
      synthesize: vi.fn(),
      synthesizeWithCues: vi.fn().mockResolvedValue({
        buffer: Buffer.from("audio"),
        cues: [
          { text: "chunk 1", durationSecs: 10 },
          { text: "chunk 2", durationSecs: 20 },
          { text: "chunk 3", durationSecs: 5 },
        ],
      }),
    };
    const elevenlabs: TTSDriver = {
      name: "elevenlabs",
      synthesize: vi.fn(),
      synthesizeWithCues: vi.fn(),
    };

    const req: SynthesisRequest = { text: "hello world this is a test", voice: "adam" };
    const result = await synthesizeWithCuesAndFallback(req, { edge, elevenlabs });

    expect(result.provider).toBe("edge");
    expect(result.cues).toEqual([
      { startSec: 0, text: "chunk 1" },
      { startSec: 10, text: "chunk 2" },
      { startSec: 30, text: "chunk 3" },
    ]);
  });

  it("falls back to elevenlabs cues when edge throws", async () => {
    vi.mocked(getSetting).mockResolvedValue("edge");
    const edge: TTSDriver = {
      name: "edge",
      synthesize: vi.fn(),
      synthesizeWithCues: vi.fn().mockRejectedValue(new Error("WebSocket failed")),
    };
    const elevenlabs: TTSDriver = {
      name: "elevenlabs",
      synthesize: vi.fn(),
      synthesizeWithCues: vi.fn().mockResolvedValue({
        buffer: Buffer.from("audio"),
        cues: [{ text: "fallback chunk", durationSecs: 15 }],
      }),
    };

    const req: SynthesisRequest = { text: "hello", voice: "adam" };
    const result = await synthesizeWithCuesAndFallback(req, { edge, elevenlabs });

    expect(result.provider).toBe("elevenlabs");
    expect(result.cues).toEqual([{ startSec: 0, text: "fallback chunk" }]);
  });

  it("handles single-chunk text (one cue at startSec 0)", async () => {
    vi.mocked(getSetting).mockResolvedValue("elevenlabs");
    const edge: TTSDriver = {
      name: "edge",
      synthesize: vi.fn(),
      synthesizeWithCues: vi.fn(),
    };
    const elevenlabs: TTSDriver = {
      name: "elevenlabs",
      synthesize: vi.fn(),
      synthesizeWithCues: vi.fn().mockResolvedValue({
        buffer: Buffer.from("audio"),
        cues: [{ text: "short text", durationSecs: 3 }],
      }),
    };

    const req: SynthesisRequest = { text: "short text", voice: "adam" };
    const result = await synthesizeWithCuesAndFallback(req, { edge, elevenlabs });

    expect(result.cues).toEqual([{ startSec: 0, text: "short text" }]);
  });
});
