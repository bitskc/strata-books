import { describe, it, expect } from "vitest";
import {
  audioObjectKey,
  normalizeAudioKey,
  isExternalUrl,
  isAudioVariant,
} from "@/lib/storage/keys";

describe("audioObjectKey", () => {
  it("builds the canonical key", () => {
    expect(audioObjectKey(4, 1, "full.mp3")).toBe("audio/book-4/episode-1/full.mp3");
  });
});

describe("normalizeAudioKey", () => {
  it("strips a leading slash from legacy public paths", () => {
    expect(normalizeAudioKey("/audio/book-4/episode-1/full.mp3")).toBe(
      "audio/book-4/episode-1/full.mp3"
    );
  });
  it("passes a bare key through", () => {
    expect(normalizeAudioKey("audio/book-4/episode-1/full.mp3")).toBe(
      "audio/book-4/episode-1/full.mp3"
    );
  });
  it("returns null for empty/whitespace/nullish", () => {
    expect(normalizeAudioKey(null)).toBeNull();
    expect(normalizeAudioKey(undefined)).toBeNull();
    expect(normalizeAudioKey("")).toBeNull();
    expect(normalizeAudioKey("   ")).toBeNull();
  });
  it("returns null for external URLs (caller passes them through)", () => {
    expect(normalizeAudioKey("https://cdn.example.com/a.mp3")).toBeNull();
  });
});

describe("isExternalUrl", () => {
  it("detects http(s) URLs", () => {
    expect(isExternalUrl("https://x/a.mp3")).toBe(true);
    expect(isExternalUrl("http://x/a.mp3")).toBe(true);
  });
  it("rejects keys and paths", () => {
    expect(isExternalUrl("/audio/a.mp3")).toBe(false);
    expect(isExternalUrl("audio/a.mp3")).toBe(false);
    expect(isExternalUrl(null)).toBe(false);
  });
});

describe("isAudioVariant", () => {
  it("accepts known variants", () => {
    for (const v of ["full", "narration", "atmosphere", "standard", "essentials", "highlights"]) {
      expect(isAudioVariant(v)).toBe(true);
    }
  });
  it("rejects unknown/injection-y variants", () => {
    expect(isAudioVariant("evil")).toBe(false);
    expect(isAudioVariant("full; rm -rf")).toBe(false);
    expect(isAudioVariant("")).toBe(false);
  });
});
