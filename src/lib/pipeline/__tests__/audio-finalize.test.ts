import { describe, it, expect } from "vitest";
import { resolveEpisodeAudio } from "@/lib/pipeline/audio-finalize";

const now = new Date("2026-12-16T00:00:00Z");

describe("resolveEpisodeAudio", () => {
  it("uses the mix when it succeeded", () => {
    const r = resolveEpisodeAudio({ narrationUrl: "n.mp3", mixedUrl: "full.mp3", errorMessage: null, now });
    expect(r).toEqual({ audioUrlFull: "full.mp3", status: "ready", errorMessage: null, publishedAt: now });
  });

  it("good narration stays playable when atmosphere/mix failed, and the failure stays visible", () => {
    const r = resolveEpisodeAudio({
      narrationUrl: "n.mp3",
      mixedUrl: null,
      errorMessage: "Atmosphere failed: SFX quota",
      now,
    });
    expect(r.status).toBe("ready");
    expect(r.audioUrlFull).toBe("n.mp3");
    expect(r.errorMessage).toBe("Atmosphere failed: SFX quota");
    expect(r.publishedAt).toBe(now);
  });

  it("narration-only (nothing went wrong) is ready with no error", () => {
    const r = resolveEpisodeAudio({ narrationUrl: "n.mp3", mixedUrl: null, errorMessage: null, now });
    expect(r).toMatchObject({ status: "ready", audioUrlFull: "n.mp3", errorMessage: null });
  });

  it("missing narration is the only audio_error, never published", () => {
    const r = resolveEpisodeAudio({ narrationUrl: null, mixedUrl: null, errorMessage: "Narration failed: 429", now });
    expect(r).toEqual({ audioUrlFull: null, status: "audio_error", errorMessage: "Narration failed: 429", publishedAt: null });
    expect(resolveEpisodeAudio({ narrationUrl: null, mixedUrl: null, errorMessage: null }).errorMessage).toBe("Narration missing.");
  });
});
