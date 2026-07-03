import { describe, it, expect } from "vitest";
import { shapeEpisodes, shapeSummary, isPublished } from "@/lib/haven-catalog";

const now = new Date("2026-07-03T00:00:00Z");
const past = new Date("2026-06-01T00:00:00Z");
const future = new Date("2027-01-01T00:00:00Z");

function ep(overrides: Partial<any>): any {
  return {
    id: 1,
    slug: "ep",
    episodeNumber: 1,
    title: "Ch",
    durationSeconds: 100,
    imageUrl: null,
    publishedAt: past,
    status: "ready",
    audioUrlFull: "audio/book-1/episode-1/full.mp3",
    audioUrlNarration: null,
    ...overrides,
  };
}

describe("isPublished", () => {
  it("requires ready/text_ready status and a past publish date", () => {
    expect(isPublished({ status: "ready", publishedAt: past }, now)).toBe(true);
    expect(isPublished({ status: "text_ready", publishedAt: past }, now)).toBe(true);
    expect(isPublished({ status: "ready", publishedAt: future }, now)).toBe(false);
    expect(isPublished({ status: "ready", publishedAt: null }, now)).toBe(false);
    expect(isPublished({ status: "pending", publishedAt: past }, now)).toBe(false);
  });
});

describe("shapeEpisodes", () => {
  it("marks the first 3 episodes free and the rest paid", () => {
    const all = [1, 2, 3, 4, 5].map((n) => ep({ id: n, episodeNumber: n, slug: `ep-${n}` }));
    const shaped = shapeEpisodes(all, "https://strata.app", now);
    expect(shaped.map((e) => e.isFree)).toEqual([true, true, true, false, false]);
  });

  it("builds an absolute, tier-checked stream URL (full when available, else narration)", () => {
    const shaped = shapeEpisodes(
      [ep({ id: 7, audioUrlFull: null, audioUrlNarration: "audio/x/narration.mp3" })],
      "https://strata.app",
      now
    );
    expect(shaped[0].audioUrl).toBe("https://strata.app/api/episodes/7/audio?variant=narration");
  });

  it("uses the episode id as the shared chapter id", () => {
    const shaped = shapeEpisodes([ep({ id: 42 })], "https://strata.app", now);
    expect(shaped[0].chapterId).toBe(42);
    expect(shaped[0].id).toBe(42);
  });

  it("excludes unpublished, future-dated, and audioless episodes", () => {
    const all = [
      ep({ id: 1 }),
      ep({ id: 2, status: "pending" }),
      ep({ id: 3, publishedAt: future }),
      ep({ id: 4, audioUrlFull: null, audioUrlNarration: null }),
    ];
    const shaped = shapeEpisodes(all, "https://strata.app", now);
    expect(shaped.map((e) => e.id)).toEqual([1]);
  });

  it("keeps free/paid index aligned with ALL episodes, not just published ones", () => {
    // Episodes 1-3 exist but are unpublished; ep 4 is the first published one and
    // must still be treated as PAID (index 3), matching the stream endpoint.
    const all = [
      ep({ id: 1, episodeNumber: 1, status: "pending" }),
      ep({ id: 2, episodeNumber: 2, status: "pending" }),
      ep({ id: 3, episodeNumber: 3, status: "pending" }),
      ep({ id: 4, episodeNumber: 4 }),
    ];
    const shaped = shapeEpisodes(all, "https://strata.app", now);
    expect(shaped).toHaveLength(1);
    expect(shaped[0].isFree).toBe(false);
  });
});

describe("shapeSummary", () => {
  it("counts episodes and sums duration", () => {
    const shaped = shapeEpisodes(
      [ep({ id: 1, durationSeconds: 100 }), ep({ id: 2, episodeNumber: 2, durationSeconds: 50 })],
      "https://s",
      now
    );
    const s = shapeSummary(
      { slug: "b", title: "T", author: "A", description: null, coverImageUrl: null },
      shaped
    );
    expect(s.episodeCount).toBe(2);
    expect(s.totalDurationSeconds).toBe(150);
  });
});
