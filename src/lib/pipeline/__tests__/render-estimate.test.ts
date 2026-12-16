import { describe, it, expect } from "vitest";
import { estimateRender, DEFAULT_GEMINI_RPD } from "@/lib/pipeline/render-estimate";

const by = (chars: number, rpd?: number) => Object.fromEntries(estimateRender({ chars, geminiRpd: rpd }).map((e) => [e.provider, e]));

describe("estimateRender", () => {
  it("a typical novel (~424k chars): Gemini is paced on the free tier, one day on a higher tier", () => {
    const free = by(424_000);
    expect(free.gemini.requests).toBe(66); // ceil(424000 / 6500)
    expect(free.gemini.days).toBe(Math.ceil(66 / DEFAULT_GEMINI_RPD)); // 7 days
    expect(free.gemini.audioHours).toBeCloseTo(8.41, 1);
    expect(free.gemini.costUsd).toBeGreaterThan(3);
    expect(free.gemini.costUsd).toBeLessThan(6);
    expect(by(424_000, 100).gemini.days).toBe(1);
  });

  it("Kokoro and Edge are free with no daily limit; ElevenLabs is priced per character", () => {
    const e = by(424_000);
    expect(e.kokoro).toMatchObject({ days: 0, costUsd: 0 });
    expect(e.kokoro.computeHours).toBeGreaterThan(1); // CPU hours
    expect(e.edge).toMatchObject({ days: 0, costUsd: 0 });
    expect(e.elevenlabs.costUsd).toBeCloseTo(33.92, 2); // 424k chars x $80/1M
  });

  it("zero text is zero everything, and a nonsense rpd is clamped", () => {
    const z = by(0);
    expect(Object.values(z).every((x) => x.requests === 0 && x.costUsd === 0)).toBe(true);
    expect(z.gemini.days).toBe(0);
    expect(by(1000, 0).gemini.days).toBe(1);
  });
});
