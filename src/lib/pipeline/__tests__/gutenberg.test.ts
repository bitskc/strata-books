import { describe, it, expect } from "vitest";
import { extractGutenbergId } from "@/lib/pipeline/gutenberg";

describe("extractGutenbergId", () => {
  it("parses bare numeric IDs", () => {
    expect(extractGutenbergId("28054")).toBe("28054");
  });

  it("parses /ebooks URLs", () => {
    expect(extractGutenbergId("https://www.gutenberg.org/ebooks/28054")).toBe("28054");
  });

  it("parses /files URLs", () => {
    expect(extractGutenbergId("https://www.gutenberg.org/files/28054/28054-0.txt")).toBe("28054");
  });

  it("parses /cache/epub URLs", () => {
    expect(extractGutenbergId("https://www.gutenberg.org/cache/epub/28054/pg28054.txt")).toBe("28054");
  });

  it("parses pg<ID>.txt style URLs", () => {
    expect(extractGutenbergId("https://www.gutenberg.org/cache/epub/123/pg28054.txt.utf-8")).toBe("28054");
  });

  it("throws for non-Gutenberg URLs", () => {
    expect(() => extractGutenbergId("https://example.com/book.txt")).toThrow(
      /Cannot extract Gutenberg ID/,
    );
  });
});
