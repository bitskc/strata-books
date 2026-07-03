import { describe, it, expect } from "vitest";
import {
  canAccessEpisode,
  isFreePreview,
  FREE_PREVIEW_COUNT,
} from "@/lib/episode-access";

describe("episode access rules", () => {
  it("free preview covers the first FREE_PREVIEW_COUNT episodes", () => {
    expect(FREE_PREVIEW_COUNT).toBe(3);
    expect(isFreePreview(0)).toBe(true);
    expect(isFreePreview(2)).toBe(true);
    expect(isFreePreview(3)).toBe(false);
    expect(isFreePreview(-1)).toBe(false);
  });

  it("anyone can access free-preview episodes regardless of tier", () => {
    expect(canAccessEpisode(0, null)).toBe(true);
    expect(canAccessEpisode(2, "free")).toBe(true);
    expect(canAccessEpisode(2, null)).toBe(true);
  });

  it("only Pro can access episodes past the preview", () => {
    expect(canAccessEpisode(3, "pro")).toBe(true);
    expect(canAccessEpisode(3, "free")).toBe(false);
    expect(canAccessEpisode(3, null)).toBe(false);
    expect(canAccessEpisode(99, "pro")).toBe(true);
    expect(canAccessEpisode(99, "free")).toBe(false);
  });
});
