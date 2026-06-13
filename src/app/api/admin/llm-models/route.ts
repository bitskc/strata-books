import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { listModels, type LLMProvider, LLMModelListError } from "@/lib/pipeline/llm";

const VALID_PROVIDERS = new Set(["anthropic", "gemini", "groq", "openrouter"]);

export async function GET(req: NextRequest) {
  const { response } = await requireAdmin();
  if (response) return response;

  const provider = req.nextUrl.searchParams.get("provider");
  if (!provider || !VALID_PROVIDERS.has(provider)) {
    return NextResponse.json(
      { error: "Invalid provider. Must be one of: anthropic, gemini, groq, openrouter" },
      { status: 400 },
    );
  }

  try {
    const models = await listModels(provider as LLMProvider);
    return NextResponse.json({ provider, models });
  } catch (err) {
    if (err instanceof LLMModelListError) {
      return NextResponse.json(
        { error: err.message, provider, models: [] },
        { status: err.status && err.status >= 400 && err.status < 600 ? err.status : 502 },
      );
    }

    return NextResponse.json(
      { error: `Failed to fetch models for ${provider}`, provider, models: [] },
      { status: 502 },
    );
  }
}
