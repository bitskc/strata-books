import { describe, it, expect } from "vitest";
import { buildImagePrompt } from "@/lib/pipeline/imagen";

describe("buildImagePrompt", () => {
  const baseParams = {
    bookTitle: "The Brothers Karamazov",
    author: "Dostoevsky",
    episodeTitle: "The Grand Inquisitor",
    sceneMood: "philosophical",
    atmospherePrompt: "candlelit monastery",
    segmentType: "chapter",
    characters: "Ivan, Alyosha",
    mostQuotedPassages: "If God does not exist, everything is permitted.\n---\nSecond passage.",
  };

  it("includes book title, author, and episode title", () => {
    const prompt = buildImagePrompt(baseParams);
    expect(prompt).toContain('"The Brothers Karamazov" by Dostoevsky');
    expect(prompt).toContain('"The Grand Inquisitor"');
  });

  it("includes mood and atmosphere", () => {
    const prompt = buildImagePrompt(baseParams);
    expect(prompt).toContain("Mood: philosophical");
    expect(prompt).toContain("candlelit monastery");
  });

  it("includes characters when provided", () => {
    const prompt = buildImagePrompt(baseParams);
    expect(prompt).toContain("Characters present: Ivan, Alyosha");
  });

  it("omits characters when null", () => {
    const prompt = buildImagePrompt({ ...baseParams, characters: null });
    expect(prompt).not.toContain("Characters present");
  });

  it("includes first quoted passage (truncated)", () => {
    const prompt = buildImagePrompt(baseParams);
    expect(prompt).toContain("If God does not exist, everything is permitted.");
    expect(prompt).not.toContain("Second passage");
  });

  it("uses default house style when artStyle is null", () => {
    const prompt = buildImagePrompt({ ...baseParams, artStyle: null });
    expect(prompt).toContain("Painterly cinematic illustration");
    expect(prompt).toContain("Art style:");
  });

  it("uses default house style when artStyle is empty", () => {
    const prompt = buildImagePrompt({ ...baseParams, artStyle: "   " });
    expect(prompt).toContain("Painterly cinematic illustration");
  });

  it("uses custom art style when provided", () => {
    const prompt = buildImagePrompt({
      ...baseParams,
      artStyle: "Oil painting, dark palette, chiaroscuro lighting, baroque texture",
    });
    expect(prompt).toContain("Oil painting, dark palette, chiaroscuro lighting, baroque texture");
    expect(prompt).not.toContain("Painterly cinematic illustration");
  });

  it("always includes no-text directive", () => {
    const prompt = buildImagePrompt(baseParams);
    expect(prompt).toContain("No text, no watermark, no UI elements");
  });
});
