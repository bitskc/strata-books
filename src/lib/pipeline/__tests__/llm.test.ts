import { describe, it, expect, vi, afterEach } from "vitest";
import { getAvailableProviders, LLM_PROVIDER_OPTIONS } from "@/lib/pipeline/llm";

// Mock getSetting so tests don't need a database — falls back to process.env
vi.mock("@/lib/settings", () => ({
  getSetting: vi.fn(async (key: string) => process.env[key] || undefined),
}));

describe("LLM_PROVIDER_OPTIONS", () => {
  it("has all four providers", () => {
    const values = LLM_PROVIDER_OPTIONS.map((p) => p.value);
    expect(values).toEqual(["anthropic", "gemini", "groq", "openrouter"]);
  });

  it("each option has label and description", () => {
    for (const option of LLM_PROVIDER_OPTIONS) {
      expect(option.label).toBeTruthy();
      expect(option.description).toBeTruthy();
    }
  });
});

describe("getAvailableProviders", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("returns empty when no keys are set", async () => {
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.GROQ_API_KEY;
    delete process.env.OPENROUTER_API_KEY;

    expect(await getAvailableProviders()).toEqual([]);
  });

  it("returns anthropic when ANTHROPIC_API_KEY is set", async () => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.GROQ_API_KEY;
    delete process.env.OPENROUTER_API_KEY;
    process.env.ANTHROPIC_API_KEY = "test-key";

    expect(await getAvailableProviders()).toEqual(["anthropic"]);
  });

  it("returns multiple providers when multiple keys are set", async () => {
    process.env.ANTHROPIC_API_KEY = "key1";
    process.env.GEMINI_API_KEY = "key2";
    delete process.env.GROQ_API_KEY;
    delete process.env.OPENROUTER_API_KEY;

    expect(await getAvailableProviders()).toEqual(["anthropic", "gemini"]);
  });

  it("returns all four when all keys are set", async () => {
    process.env.ANTHROPIC_API_KEY = "k";
    process.env.GEMINI_API_KEY = "k";
    process.env.GROQ_API_KEY = "k";
    process.env.OPENROUTER_API_KEY = "k";

    expect(await getAvailableProviders()).toEqual([
      "anthropic",
      "gemini",
      "groq",
      "openrouter",
    ]);
  });
});
