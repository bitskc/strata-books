import { describe, it, expect } from "vitest";
import { buildTranscriptText } from "@/lib/transcript-text";
import { commentaryExcerpt } from "@/lib/commentary";

const ep = (status: string | null) => ({
  episodeNumber: 4,
  title: "Chapter IV",
  transcript: "Call me Ishmael.",
  commentary: "UNREVIEWED interpretation",
  commentaryStatus: status,
  mostQuotedPassages: null,
});
const book = { title: "Moby Dick", author: "Melville" };

describe("trust gate on podcast text surfaces", () => {
  it.each(["pending_review", "rejected", null])("transcript omits %s commentary", (status) => {
    const out = buildTranscriptText(book, ep(status));
    expect(out).toContain("Call me Ishmael.");
    expect(out).not.toContain("COMMENTARY");
    expect(out).not.toContain("UNREVIEWED");
  });

  it("transcript includes approved commentary", () => {
    expect(buildTranscriptText(book, ep("approved"))).toContain("UNREVIEWED interpretation");
  });

  it("show-note excerpt is null unless approved, and truncates", () => {
    expect(commentaryExcerpt("pending_review", "x")).toBeNull();
    expect(commentaryExcerpt("approved", "   ")).toBeNull();
    expect(commentaryExcerpt("approved", "a".repeat(400))).toBe("a".repeat(300) + "…");
    expect(commentaryExcerpt("approved", "short")).toBe("short");
  });
});
