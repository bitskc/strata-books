import { describe, it, expect, vi, beforeEach } from "vitest";

const llmCompleteMock = vi.fn();

vi.mock("@/lib/pipeline/llm", () => ({
  llmComplete: (...args: unknown[]) => llmCompleteMock(...args),
}));

import { segmentBook } from "@/lib/pipeline/claude";

function buildSegmentationResponse(startMarker: string): string {
  return JSON.stringify([
    {
      episodeNumber: 1,
      title: "Episode 1",
      chapterRef: "Chapter 1",
      startMarker,
      sceneMood: "reflective",
      atmospherePrompt: "Soft rain and distant city hum",
      segmentType: "exposition",
      mustRead: false,
      characters: [],
      mostQuotedPassages: [],
    },
  ]);
}

describe("segmentBook atmosphere style prompt handling", () => {
  beforeEach(() => {
    llmCompleteMock.mockReset();
  });

  it("includes atmosphere style instruction when provided", async () => {
    const text = "This is a sample chapter opening with enough text to cover the marker requirement.";
    const startMarker = text.slice(0, 60);
    llmCompleteMock.mockResolvedValueOnce(buildSegmentationResponse(startMarker));

    await segmentBook(
      text,
      "Test Book",
      "Test Author",
      { provider: "anthropic" },
      undefined,
      "long",
      "Noir rain-soaked city ambience",
    );

    const prompt = llmCompleteMock.mock.calls[0][1] as string;
    expect(prompt).toContain("Atmosphere style for this book: Noir rain-soaked city ambience.");
    expect(prompt).toContain("All atmospherePrompt values must reflect this style.");
  });

  it("omits atmosphere style instruction when not provided", async () => {
    const text = "This is another sample chapter opening with enough text to cover marker usage.";
    const startMarker = text.slice(0, 60);
    llmCompleteMock.mockResolvedValueOnce(buildSegmentationResponse(startMarker));

    await segmentBook(
      text,
      "Test Book",
      "Test Author",
      { provider: "anthropic" },
    );

    const prompt = llmCompleteMock.mock.calls[0][1] as string;
    expect(prompt).not.toContain("Atmosphere style for this book:");
    expect(prompt).not.toContain("All atmospherePrompt values must reflect this style.");
  });
});

