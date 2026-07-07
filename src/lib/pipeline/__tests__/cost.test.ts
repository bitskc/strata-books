import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock settings + db
vi.mock("@/lib/settings", () => ({
  getSetting: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/db", () => ({
  db: { update: vi.fn().mockReturnValue({ set: vi.fn().mockReturnValue({ where: vi.fn() }) }) },
}));

vi.mock("../../../../shared/schema", () => ({
  pipelineJobs: { id: "id" },
}));

import {
  createCostAccumulator,
  addLlmTokens,
  addAudioSeconds,
  estimateCostCents,
  isOverQuota,
} from "@/lib/pipeline/cost";
import { getSetting } from "@/lib/settings";

describe("cost tracking", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("CostAccumulator", () => {
    it("starts at zero", () => {
      const acc = createCostAccumulator();
      expect(acc.llmTokensUsed).toBe(0);
      expect(acc.audioSecondsGenerated).toBe(0);
    });

    it("accumulates LLM tokens", () => {
      const acc = createCostAccumulator();
      addLlmTokens(acc, 1000);
      addLlmTokens(acc, 500);
      expect(acc.llmTokensUsed).toBe(1500);
    });

    it("accumulates audio seconds", () => {
      const acc = createCostAccumulator();
      addAudioSeconds(acc, 60);
      addAudioSeconds(acc, 120);
      expect(acc.audioSecondsGenerated).toBe(180);
    });
  });

  describe("estimateCostCents", () => {
    it("estimates cost for Claude Sonnet", () => {
      const acc = createCostAccumulator();
      addLlmTokens(acc, 10000); // 10K tokens
      // Claude Sonnet: 3 cents per 1K tokens = 30 cents
      expect(estimateCostCents(acc, "claude-sonnet-4-20250514")).toBe(30);
    });

    it("estimates cost for Gemini Flash", () => {
      const acc = createCostAccumulator();
      addLlmTokens(acc, 10000);
      // Gemini Flash: 0.1 cents per 1K tokens = 1 cent
      expect(estimateCostCents(acc, "gemini-2.0-flash")).toBe(1);
    });

    it("uses default rate for unknown model", () => {
      const acc = createCostAccumulator();
      addLlmTokens(acc, 10000);
      // Default: 1 cent per 1K tokens = 10 cents
      expect(estimateCostCents(acc, "unknown-model")).toBe(10);
    });

    it("includes TTS cost", () => {
      const acc = createCostAccumulator();
      addAudioSeconds(acc, 600); // 10 minutes
      // TTS: 18 cents/min * 10 min = 180 cents
      expect(estimateCostCents(acc)).toBe(180);
    });

    it("combines LLM + TTS cost", () => {
      const acc = createCostAccumulator();
      addLlmTokens(acc, 10000); // 30 cents (Sonnet)
      addAudioSeconds(acc, 600); // 180 cents (TTS)
      expect(estimateCostCents(acc, "claude-sonnet-4-20250514")).toBe(210);
    });
  });

  describe("isOverQuota", () => {
    it("returns false when no quota is set", async () => {
      vi.mocked(getSetting).mockResolvedValue(undefined);
      const acc = createCostAccumulator();
      addLlmTokens(acc, 1000000);
      expect(await isOverQuota(acc)).toBe(false);
    });

    it("returns false when quota is 0", async () => {
      vi.mocked(getSetting).mockResolvedValue("0");
      const acc = createCostAccumulator();
      addLlmTokens(acc, 1000000);
      expect(await isOverQuota(acc)).toBe(false);
    });

    it("returns true when cost exceeds quota", async () => {
      vi.mocked(getSetting).mockResolvedValue("50");
      const acc = createCostAccumulator();
      addLlmTokens(acc, 100000); // 300 cents (Sonnet) >> 50 cent limit
      expect(await isOverQuota(acc, "claude-sonnet-4-20250514")).toBe(true);
    });

    it("returns false when cost is under quota", async () => {
      vi.mocked(getSetting).mockResolvedValue("500");
      const acc = createCostAccumulator();
      addLlmTokens(acc, 1000); // 3 cents (Sonnet) << 500 cent limit
      expect(await isOverQuota(acc, "claude-sonnet-4-20250514")).toBe(false);
    });
  });
});
