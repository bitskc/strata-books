import { describe, it, expect } from "vitest";
import { buildMixFilterGraph } from "@/lib/pipeline/audio";

describe("buildMixFilterGraph", () => {
  it("produces single-atmosphere filter for count=1", () => {
    const filters = buildMixFilterGraph(1, 0.15);
    expect(filters).toHaveLength(3);
    expect(filters[0]).toContain("aloop");
    expect(filters[1]).toContain("volume=0.15");
    expect(filters[2]).toContain("amix=inputs=2:duration=shortest");
  });

  it("produces single-atmosphere filter for count=0 (defensive)", () => {
    const filters = buildMixFilterGraph(0, 0.15);
    expect(filters).toHaveLength(3);
  });

  it("produces crossfade chain for 2 atmospheres", () => {
    const filters = buildMixFilterGraph(2, 0.2);
    // 2 loops + 1 crossfade + 1 volume + 1 amix = 5
    expect(filters).toHaveLength(5);
    expect(filters[0]).toBe("[1:a]aloop=loop=-1:size=2e+09[loop0]");
    expect(filters[1]).toBe("[2:a]aloop=loop=-1:size=2e+09[loop1]");
    expect(filters[2]).toContain("acrossfade");
    expect(filters[2]).toContain("[loop0][loop1]");
    expect(filters[3]).toContain("volume=0.2");
    expect(filters[4]).toContain("amix=inputs=2:duration=shortest");
  });

  it("produces crossfade chain for 3 atmospheres", () => {
    const filters = buildMixFilterGraph(3, 0.1);
    // 3 loops + 2 crossfades + 1 volume + 1 amix = 7
    expect(filters).toHaveLength(7);
    expect(filters[0]).toContain("[loop0]");
    expect(filters[1]).toContain("[loop1]");
    expect(filters[2]).toContain("[loop2]");
    expect(filters[3]).toContain("acrossfade");
    expect(filters[3]).toContain("[loop0][loop1]");
    expect(filters[4]).toContain("acrossfade");
    expect(filters[4]).toContain("[cross0][loop2]");
    expect(filters[5]).toContain("volume=0.1");
    expect(filters[6]).toContain("amix");
  });

  it("uses correct volume in all cases", () => {
    const f1 = buildMixFilterGraph(1, 0.05);
    expect(f1[1]).toContain("volume=0.05");

    const f3 = buildMixFilterGraph(3, 0.3);
    expect(f3[5]).toContain("volume=0.3");
  });
});
