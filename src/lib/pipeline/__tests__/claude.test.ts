import { describe, it, expect } from "vitest";
import { extractJson, attachTranscripts } from "@/lib/pipeline/claude";

describe("extractJson", () => {
  describe("array mode", () => {
    it("extracts a bare JSON array", () => {
      const input = `[{"a": 1}, {"a": 2}]`;
      expect(extractJson(input, true)).toBe('[{"a": 1}, {"a": 2}]');
    });

    it("extracts JSON array from markdown code fence", () => {
      const input = '```json\n[{"a": 1}]\n```';
      expect(extractJson(input, true)).toBe('[{"a": 1}]');
    });

    it("extracts JSON array from fence without json label", () => {
      const input = '```\n[{"a": 1}]\n```';
      expect(extractJson(input, true)).toBe('[{"a": 1}]');
    });

    it("extracts array from text with surrounding prose", () => {
      const input = 'Here is the result:\n[{"x": 1}]\nHope that helps!';
      expect(extractJson(input, true)).toBe('[{"x": 1}]');
    });

    it("returns null when no array is present", () => {
      expect(extractJson("no json here", true)).toBeNull();
    });

    it("returns null for object when in array mode", () => {
      expect(extractJson('{"key": "value"}', true)).toBeNull();
    });
  });

  describe("object mode", () => {
    it("extracts a bare JSON object", () => {
      const input = '{"standard": "abc", "essentials": "def"}';
      expect(extractJson(input, false)).toBe('{"standard": "abc", "essentials": "def"}');
    });

    it("extracts JSON object from markdown fence", () => {
      const input = '```json\n{"standard": "abc"}\n```';
      expect(extractJson(input, false)).toBe('{"standard": "abc"}');
    });

    it("returns null when no object is present", () => {
      expect(extractJson("just text", false)).toBeNull();
    });

    it("handles nested objects", () => {
      const input = '{"outer": {"inner": true}}';
      const result = extractJson(input, false);
      expect(result).toBe('{"outer": {"inner": true}}');
      expect(JSON.parse(result!)).toEqual({ outer: { inner: true } });
    });
  });
});

describe("attachTranscripts", () => {
  const baseMeta = {
    episodeNumber: 1,
    title: "Test",
    chapterRef: "Ch. 1",
    sceneMood: "reflective",
    atmospherePrompt: "",
    segmentType: "exposition",
    mustRead: false,
    characters: [],
    mostQuotedPassages: [],
  };

  it("attaches transcript from start marker to end of text for single segment", () => {
    const text = "Once upon a time in a land far far away there lived a great king.";
    const metas = [
      { ...baseMeta, startMarker: "Once upon a time in a land far far away there lived a gre" },
    ];

    const result = attachTranscripts(text, metas);
    expect(result).toHaveLength(1);
    expect(result[0].transcript).toBe(text);
  });

  it("splits text between two segments at their markers", () => {
    const seg1 = "AAAA first segment content here that is long enough to contain forty chars easily.";
    const seg2 = "BBBB second segment content here with plenty of additional text padding.";
    const text = seg1 + " " + seg2;
    const metas = [
      { ...baseMeta, episodeNumber: 1, startMarker: seg1 },
      { ...baseMeta, episodeNumber: 2, startMarker: seg2 },
    ];

    const result = attachTranscripts(text, metas);
    expect(result).toHaveLength(2);
    expect(result[0].transcript).toBe(seg1);
    expect(result[1].transcript).toBe(seg2);
  });

  it("skips segments whose marker cannot be found", () => {
    const text = "Some text here.";
    const metas = [
      { ...baseMeta, startMarker: "This marker does not exist in the text at" },
    ];

    const result = attachTranscripts(text, metas);
    expect(result).toHaveLength(0);
  });

  it("handles three segments correctly", () => {
    const seg1 = "AAA content one which is definitely long enough for forty characters.";
    const seg2 = "BBB content two which is also long enough for forty character match.";
    const seg3 = "CCC content three which is certainly long enough for the match test.";
    const text = seg1 + " " + seg2 + " " + seg3;
    const metas = [
      { ...baseMeta, episodeNumber: 1, startMarker: seg1 },
      { ...baseMeta, episodeNumber: 2, startMarker: seg2 },
      { ...baseMeta, episodeNumber: 3, startMarker: seg3 },
    ];

    const result = attachTranscripts(text, metas);
    expect(result).toHaveLength(3);
    expect(result[0].transcript).toBe(seg1);
    expect(result[1].transcript).toBe(seg2);
    expect(result[2].transcript).toBe(seg3);
  });
});
