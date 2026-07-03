/**
 * Multi-provider LLM abstraction for the pipeline.
 *
 * Supports:
 *  - anthropic  — Claude (requires ANTHROPIC_API_KEY)
 *  - gemini     — Google Gemini (requires GEMINI_API_KEY)
 *  - groq       — Groq (requires GROQ_API_KEY)
 *  - openrouter — OpenRouter (requires OPENROUTER_API_KEY)
 *
 * Each provider exposes the same `complete(system, user) → string` interface
 * so the pipeline functions don't care which backend is running.
 */

import { getSetting } from "@/lib/settings";

export type LLMProvider = "anthropic" | "gemini" | "groq" | "openrouter";

export interface LLMConfig {
  provider: LLMProvider;
  /** Override the default model for this provider */
  model?: string;
}

/** Default models per provider (good free-tier or cost-effective choices) */
const DEFAULT_MODELS: Record<LLMProvider, { fast: string; quality: string }> = {
  anthropic: { fast: "claude-haiku-4-5", quality: "claude-sonnet-4-5" },
  gemini: { fast: "gemini-2.0-flash", quality: "gemini-2.5-pro-preview-05-06" },
  groq: { fast: "llama-3.3-70b-versatile", quality: "llama-3.3-70b-versatile" },
  openrouter: { fast: "meta-llama/llama-3.3-70b-instruct:free", quality: "meta-llama/llama-3.3-70b-instruct:free" },
};

/** Human-readable labels for the admin UI */
export const LLM_PROVIDER_OPTIONS: Array<{
  value: LLMProvider;
  label: string;
  description: string;
}> = [
  { value: "anthropic", label: "Anthropic (Claude)", description: "Best quality — requires ANTHROPIC_API_KEY" },
  { value: "gemini", label: "Google Gemini", description: "Strong free tier — requires GEMINI_API_KEY" },
  { value: "groq", label: "Groq", description: "Fast inference, free tier — requires GROQ_API_KEY" },
  { value: "openrouter", label: "OpenRouter", description: "Many free models — requires OPENROUTER_API_KEY" },
];

/**
 * Providers approved for flagship content generation (segmentation,
 * commentary). Groq and OpenRouter default to free Llama models, whose quality
 * is not acceptable for the product's differentiating commentary, so they are
 * NOT approved by default. Override with PIPELINE_APPROVED_PROVIDERS
 * (comma-separated), e.g. "anthropic,gemini,openrouter".
 */
export function getApprovedProviders(): LLMProvider[] {
  const raw = process.env.PIPELINE_APPROVED_PROVIDERS;
  if (raw && raw.trim()) {
    const all: LLMProvider[] = ["anthropic", "gemini", "groq", "openrouter"];
    const set = new Set(
      raw
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter((s): s is LLMProvider => (all as string[]).includes(s))
    );
    if (set.size > 0) return Array.from(set);
  }
  return ["anthropic", "gemini"];
}

export function isProviderApproved(provider: string): boolean {
  return (getApprovedProviders() as string[]).includes(provider);
}

function getEnvKey(provider: LLMProvider): string {
  const keys: Record<LLMProvider, string> = {
    anthropic: "ANTHROPIC_API_KEY",
    gemini: "GEMINI_API_KEY",
    groq: "GROQ_API_KEY",
    openrouter: "OPENROUTER_API_KEY",
  };
  return keys[provider];
}

async function requireKey(provider: LLMProvider): Promise<string> {
  const envName = getEnvKey(provider);
  const key = await getSetting(envName);
  if (!key) throw new Error(`${envName} is not set`);
  return key;
}

// ---------------------------------------------------------------------------
// Provider-specific completion implementations
// ---------------------------------------------------------------------------

async function completeAnthropic(
  userContent: string,
  model: string,
  maxTokens: number,
): Promise<string> {
  // Dynamic import so we don't require the SDK if using a different provider
  const { default: Anthropic } = await import("@anthropic-ai/sdk");
  const client = new Anthropic({ apiKey: await requireKey("anthropic") });

  const msg = await client.messages.create({
    model,
    max_tokens: maxTokens,
    messages: [{ role: "user", content: userContent }],
  });

  const first = msg.content[0];
  return first.type === "text" ? first.text : "";
}

async function completeGemini(
  userContent: string,
  model: string,
  maxTokens: number,
): Promise<string> {
  const apiKey = await requireKey("gemini");
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: userContent }] }],
      generationConfig: { maxOutputTokens: maxTokens },
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Gemini API error (${res.status}): ${err}`);
  }

  const data = await res.json();
  return data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
}

async function completeOpenAICompat(
  baseUrl: string,
  apiKey: string,
  userContent: string,
  model: string,
  maxTokens: number,
): Promise<string> {
  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      max_tokens: maxTokens,
      messages: [{ role: "user", content: userContent }],
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`LLM API error (${res.status}): ${err}`);
  }

  const data = await res.json();
  return data?.choices?.[0]?.message?.content ?? "";
}

// ---------------------------------------------------------------------------
// Retry helper — exponential backoff for transient API errors (429, 503, etc.)
// ---------------------------------------------------------------------------

const MAX_RETRIES = 4;
const BASE_DELAY_MS = 2000;
const RETRYABLE_STATUS = /429|500|502|503|529/;

async function withRetry<T>(fn: () => Promise<T>, label: string): Promise<T> {
  let lastError: Error | undefined;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      return await fn();
    } catch (err: any) {
      lastError = err instanceof Error ? err : new Error(String(err));
      const msg = lastError.message || "";
      const isRetryable =
        RETRYABLE_STATUS.test(msg) ||
        msg.includes("RESOURCE_EXHAUSTED") ||
        msg.includes("rate") ||
        msg.includes("overloaded") ||
        msg.includes("capacity");

      if (!isRetryable || attempt === MAX_RETRIES) {
        throw lastError;
      }

      const delay = BASE_DELAY_MS * Math.pow(2, attempt) + Math.random() * 1000;
      console.warn(
        `[LLM] ${label} attempt ${attempt + 1}/${MAX_RETRIES + 1} failed: ${msg.slice(0, 120)}. Retrying in ${Math.round(delay / 1000)}s…`
      );
      await new Promise((r) => setTimeout(r, delay));
    }
  }
  throw lastError!;
}

// ---------------------------------------------------------------------------
// Unified completion interface
// ---------------------------------------------------------------------------

/**
 * Send a prompt to the configured LLM and get a text response.
 * Automatically retries on transient errors (429, 503, rate limits) with
 * exponential backoff up to 4 retries.
 *
 * @param config   Provider + optional model override
 * @param content  The full user message (prompts are inlined here, not system)
 * @param tier     "fast" for segmentation/abridgment, "quality" for commentary
 * @param maxTokens  Max output tokens
 */
export async function llmComplete(
  config: LLMConfig,
  content: string,
  tier: "fast" | "quality" = "fast",
  maxTokens = 4096,
): Promise<string> {
  const { provider } = config;
  const model = config.model || DEFAULT_MODELS[provider][tier];

  return withRetry(async () => {
    switch (provider) {
      case "anthropic":
        return completeAnthropic(content, model, maxTokens);

      case "gemini":
        return completeGemini(content, model, maxTokens);

      case "groq":
        return completeOpenAICompat(
          "https://api.groq.com/openai/v1",
          await requireKey("groq"),
          content,
          model,
          maxTokens,
        );

      case "openrouter":
        return completeOpenAICompat(
          "https://openrouter.ai/api/v1",
          await requireKey("openrouter"),
          content,
          model,
          maxTokens,
        );

      default:
        throw new Error(`Unsupported LLM provider: ${provider}`);
    }
  }, `${provider}/${model}`);
}

/**
 * Check which providers have API keys configured (DB or env).
 */
export async function getAvailableProviders(): Promise<LLMProvider[]> {
  const all: LLMProvider[] = ["anthropic", "gemini", "groq", "openrouter"];
  const results = await Promise.all(
    all.map(async (p) => {
      const key = await getSetting(getEnvKey(p));
      return key ? p : null;
    })
  );
  return results.filter((p): p is LLMProvider => p !== null);
}

// ---------------------------------------------------------------------------
// Model listing — query each provider's API for available models
// ---------------------------------------------------------------------------

export interface ModelInfo {
  id: string;
  name: string;
  description?: string;
}

export class LLMModelListError extends Error {
  status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = "LLMModelListError";
    this.status = status;
  }
}

async function assertModelListOk(provider: LLMProvider, res: Response): Promise<void> {
  if (res.ok) return;

  const bodyText = (await res.text()).slice(0, 240);
  throw new LLMModelListError(
    `Failed to list ${provider} models (${res.status})${bodyText ? `: ${bodyText}` : ""}`,
    res.status,
  );
}

async function listAnthropicModels(apiKey: string): Promise<ModelInfo[]> {
  const res = await fetch("https://api.anthropic.com/v1/models?limit=100", {
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    signal: AbortSignal.timeout(10000),
  });
  await assertModelListOk("anthropic", res);
  const data = await res.json();
  const models: ModelInfo[] = (data.data ?? [])
    .filter((m: any) => m.id && typeof m.id === "string")
    .map((m: any) => ({
      id: m.id,
      name: m.display_name || m.id,
      description: m.description || undefined,
    }));
  // Sort: newest / most relevant first (by id reverse-alpha as a proxy)
  models.sort((a, b) => b.id.localeCompare(a.id));
  return models;
}

async function listGeminiModels(apiKey: string): Promise<ModelInfo[]> {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}&pageSize=100`,
    { signal: AbortSignal.timeout(10000) },
  );
  await assertModelListOk("gemini", res);
  const data = await res.json();
  const models: ModelInfo[] = (data.models ?? [])
    .filter((m: any) => {
      const name: string = m.name ?? "";
      // Only include generateContent-capable models
      return m.supportedGenerationMethods?.includes("generateContent") && name.startsWith("models/");
    })
    .map((m: any) => ({
      id: (m.name as string).replace("models/", ""),
      name: m.displayName || (m.name as string).replace("models/", ""),
      description: m.description?.slice(0, 120) || undefined,
    }));
  models.sort((a, b) => b.id.localeCompare(a.id));
  return models;
}

async function listGroqModels(apiKey: string): Promise<ModelInfo[]> {
  const res = await fetch("https://api.groq.com/openai/v1/models", {
    headers: { Authorization: `Bearer ${apiKey}` },
    signal: AbortSignal.timeout(10000),
  });
  await assertModelListOk("groq", res);
  const data = await res.json();
  const models: ModelInfo[] = (data.data ?? [])
    .filter((m: any) => m.id && m.active !== false)
    .map((m: any) => ({
      id: m.id,
      name: m.id,
      description: m.owned_by ? `by ${m.owned_by}` : undefined,
    }));
  models.sort((a, b) => a.id.localeCompare(b.id));
  return models;
}

async function listOpenRouterModels(apiKey: string): Promise<ModelInfo[]> {
  const res = await fetch("https://openrouter.ai/api/v1/models", {
    headers: { Authorization: `Bearer ${apiKey}` },
    signal: AbortSignal.timeout(10000),
  });
  await assertModelListOk("openrouter", res);
  const data = await res.json();
  const models: ModelInfo[] = (data.data ?? [])
    .filter((m: any) => m.id)
    .map((m: any) => ({
      id: m.id,
      name: m.name || m.id,
      description: m.pricing
        ? `$${(Number(m.pricing.prompt) * 1_000_000).toFixed(2)}/M in · $${(Number(m.pricing.completion) * 1_000_000).toFixed(2)}/M out`
        : undefined,
    }));
  // Put free models first, then sort by name
  models.sort((a, b) => {
    const aFree = a.description?.startsWith("$0.00") ? 0 : 1;
    const bFree = b.description?.startsWith("$0.00") ? 0 : 1;
    if (aFree !== bFree) return aFree - bFree;
    return a.name.localeCompare(b.name);
  });
  return models;
}

/**
 * List available models for a given provider by querying its API.
 */
export async function listModels(provider: LLMProvider): Promise<ModelInfo[]> {
  const apiKey = await getSetting(getEnvKey(provider));
  if (!apiKey) return [];

  try {
    switch (provider) {
      case "anthropic":
        return await listAnthropicModels(apiKey);
      case "gemini":
        return await listGeminiModels(apiKey);
      case "groq":
        return await listGroqModels(apiKey);
      case "openrouter":
        return await listOpenRouterModels(apiKey);
      default:
        return [];
    }
  } catch (err) {
    if (err instanceof LLMModelListError) {
      throw err;
    }
    console.error(`[LLM] Failed to list models for ${provider}:`, err instanceof Error ? err.message : err);
    throw new LLMModelListError(`Failed to list ${provider} models`, undefined);
  }
}
