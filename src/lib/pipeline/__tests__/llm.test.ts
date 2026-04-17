import { describe, it, expect, vi, afterEach } from "vitest";
import { getAvailableProviders, LLM_PROVIDER_OPTIONS, listModels, LLMModelListError } from "@/lib/pipeline/llm";
import { getSetting } from "@/lib/settings";

// Mock getSetting so tests don't need a database — falls back to process.env
vi.mock("@/lib/settings", () => ({
  getSetting: vi.fn(async (key: string) => process.env[key] || undefined),
}));

const getSettingMock = vi.mocked(getSetting);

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
    vi.unstubAllGlobals();
    getSettingMock.mockReset();
    getSettingMock.mockImplementation(async (key: string) => process.env[key] || undefined);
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

describe("listModels", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    getSettingMock.mockReset();
    getSettingMock.mockImplementation(async (key: string) => process.env[key] || undefined);
  });

  it("returns [] when provider API key is missing", async () => {
    getSettingMock.mockResolvedValueOnce(undefined);
    expect(await listModels("gemini")).toEqual([]);
  });

  it("parses and sorts gemini models from API response", async () => {
    getSettingMock.mockResolvedValueOnce("gemini-key");

    vi.stubGlobal("fetch", vi.fn(async () =>
      new Response(
        JSON.stringify({
          models: [
            {
              name: "models/gemini-1.5-pro",
              displayName: "Gemini 1.5 Pro",
              description: "A pro model",
              supportedGenerationMethods: ["generateContent"],
            },
            {
              name: "models/gemini-2.0-flash",
              displayName: "Gemini 2.0 Flash",
              description: "A flash model",
              supportedGenerationMethods: ["generateContent"],
            },
            {
              name: "models/embedding-001",
              displayName: "Embeddings",
              supportedGenerationMethods: ["embedContent"],
            },
          ],
        }),
        { status: 200 },
      ),
    ));

    const models = await listModels("gemini");
    expect(models.map((m) => m.id)).toEqual(["gemini-2.0-flash", "gemini-1.5-pro"]);
  });

  it("throws LLMModelListError when provider returns non-OK", async () => {
    getSettingMock.mockResolvedValueOnce("bad-key");

    vi.stubGlobal("fetch", vi.fn(async () =>
      new Response(JSON.stringify({ error: { message: "invalid key" } }), { status: 401 }),
    ));

    await expect(listModels("gemini")).rejects.toBeInstanceOf(LLMModelListError);
  });
});
