import { describe, it, expect, afterEach } from "vitest";
import { getApprovedProviders, isProviderApproved } from "@/lib/pipeline/llm";

describe("pipeline provider allowlist", () => {
  const original = process.env.PIPELINE_APPROVED_PROVIDERS;
  afterEach(() => {
    if (original === undefined) delete process.env.PIPELINE_APPROVED_PROVIDERS;
    else process.env.PIPELINE_APPROVED_PROVIDERS = original;
  });

  it("defaults to anthropic + gemini (excludes free-Llama providers)", () => {
    delete process.env.PIPELINE_APPROVED_PROVIDERS;
    expect(getApprovedProviders().sort()).toEqual(["anthropic", "gemini"]);
    expect(isProviderApproved("anthropic")).toBe(true);
    expect(isProviderApproved("gemini")).toBe(true);
    expect(isProviderApproved("groq")).toBe(false);
    expect(isProviderApproved("openrouter")).toBe(false);
  });

  it("honors an env override", () => {
    process.env.PIPELINE_APPROVED_PROVIDERS = "anthropic,openrouter";
    expect(isProviderApproved("openrouter")).toBe(true);
    expect(isProviderApproved("gemini")).toBe(false);
  });

  it("ignores unknown providers in the override and falls back if empty", () => {
    process.env.PIPELINE_APPROVED_PROVIDERS = "bogus,   ";
    expect(getApprovedProviders().sort()).toEqual(["anthropic", "gemini"]);
  });
});
