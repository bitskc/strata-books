import { describe, it, expect } from "vitest";
import {
  shouldServeCommentary,
  isCommentaryStatus,
  parseVerification,
  buildVerificationPrompt,
  COMMENTARY_DISCLAIMER,
} from "@/lib/commentary";

describe("shouldServeCommentary (the launch gate)", () => {
  it("serves only approved, non-empty commentary", () => {
    expect(shouldServeCommentary("approved", "Some commentary.")).toBe(true);
  });
  it("withholds pending / rejected / unknown statuses", () => {
    expect(shouldServeCommentary("pending_review", "Some commentary.")).toBe(false);
    expect(shouldServeCommentary("rejected", "Some commentary.")).toBe(false);
    expect(shouldServeCommentary(null, "Some commentary.")).toBe(false);
    expect(shouldServeCommentary("approved", "")).toBe(false);
    expect(shouldServeCommentary("approved", null)).toBe(false);
  });
});

describe("isCommentaryStatus", () => {
  it("accepts the three known statuses", () => {
    expect(isCommentaryStatus("pending_review")).toBe(true);
    expect(isCommentaryStatus("approved")).toBe(true);
    expect(isCommentaryStatus("rejected")).toBe(true);
  });
  it("rejects anything else", () => {
    expect(isCommentaryStatus("deleted")).toBe(false);
    expect(isCommentaryStatus("")).toBe(false);
  });
});

describe("parseVerification (defensive)", () => {
  it("parses a clean grounded verdict", () => {
    const v = parseVerification('{"grounded": true, "issues": [], "confidence": 0.9}');
    expect(v.grounded).toBe(true);
    expect(v.issues).toEqual([]);
    expect(v.confidence).toBe(0.9);
  });
  it("parses an ungrounded verdict with issues", () => {
    const v = parseVerification(
      'noise {"grounded": false, "issues": ["invented a duel"], "confidence": 0.4} trailing'
    );
    expect(v.grounded).toBe(false);
    expect(v.issues).toEqual(["invented a duel"]);
  });
  it("returns a conservative not-grounded verdict on unparseable input", () => {
    const v = parseVerification("the model refused to answer");
    expect(v.grounded).toBe(false);
    expect(v.confidence).toBe(0);
    expect(v.issues.length).toBeGreaterThan(0);
  });
  it("never lets a non-boolean grounded value pass as true", () => {
    const v = parseVerification('{"grounded": "yes", "issues": [], "confidence": 1}');
    expect(v.grounded).toBe(false);
  });
});

describe("buildVerificationPrompt", () => {
  it("includes both the transcript and the commentary and asks for strict JSON", () => {
    const p = buildVerificationPrompt("COMMENTARY_X", "TRANSCRIPT_Y");
    expect(p).toContain("COMMENTARY_X");
    expect(p).toContain("TRANSCRIPT_Y");
    expect(p).toContain("grounded");
  });
});

describe("disclaimer", () => {
  it("frames commentary as interpretation, not fact", () => {
    expect(COMMENTARY_DISCLAIMER.toLowerCase()).toContain("interpretation");
  });
});
