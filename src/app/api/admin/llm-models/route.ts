import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { listModels, type LLMProvider } from "@/lib/pipeline/llm";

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

  const models = await listModels(provider as LLMProvider);

  return NextResponse.json({ provider, models });
}
