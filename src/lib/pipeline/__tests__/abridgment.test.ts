import { describe, it, expect } from "vitest";
import {
  splitIntoSentences,
  applyCutList,
} from "@/lib/pipeline/claude";

describe("splitIntoSentences", () => {
  it("splits on periods", () => {
    const text = "Hello world. This is a test. Goodbye.";
    expect(splitIntoSentences(text)).toEqual([
      "Hello world.",
      "This is a test.",
      "Goodbye.",
    ]);
  });

  it("splits on exclamation and question marks", () => {
    const text = "What? No way! Really. OK.";
    expect(splitIntoSentences(text)).toEqual([
      "What?",
      "No way!",
      "Really.",
      "OK.",
    ]);
  });

  it("handles text without sentence-ending punctuation", () => {
    expect(splitIntoSentences("just some words")).toEqual(["just some words"]);
  });

  it("handles empty string", () => {
    expect(splitIntoSentences("")).toEqual([""]);
  });

  it("trims whitespace around sentences", () => {
    const text = "  First sentence.  Second one.  ";
    const result = splitIntoSentences(text);
    expect(result.every((s) => s === s.trim())).toBe(true);
  });
});

describe("applyCutList", () => {
  const sentences = [
    "First sentence.",
    "Second sentence.",
    "Third sentence.",
    "Fourth sentence.",
    "Fifth sentence.",
  ];

  it("selects a single contiguous range", () => {
    expect(
      applyCutList(sentences, [{ startSentence: 2, endSentence: 4 }])
    ).toBe("Second sentence. Third sentence. Fourth sentence.");
  });

  it("selects multiple non-contiguous ranges", () => {
    expect(
      applyCutList(sentences, [
        { startSentence: 1, endSentence: 1 },
        { startSentence: 5, endSentence: 5 },
      ])
    ).toBe("First sentence. Fifth sentence.");
  });

  it("handles empty cut-list", () => {
    expect(applyCutList(sentences, [])).toBe("");
  });

  it("clamps out-of-bounds indices", () => {
    expect(
      applyCutList(sentences, [{ startSentence: 1, endSentence: 100 }])
    ).toBe("First sentence. Second sentence. Third sentence. Fourth sentence. Fifth sentence.");
  });

  it("handles start greater than end (skips invalid range)", () => {
    expect(
      applyCutList(sentences, [{ startSentence: 5, endSentence: 2 }])
    ).toBe("");
  });

  it("handles negative indices (clamped to 0)", () => {
    expect(
      applyCutList(sentences, [{ startSentence: -1, endSentence: 2 }])
    ).toBe("First sentence. Second sentence.");
  });
});
