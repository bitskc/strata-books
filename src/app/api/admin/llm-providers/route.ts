import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { getAvailableProviders, LLM_PROVIDER_OPTIONS } from "@/lib/pipeline/llm";

export async function GET() {
  const { response } = await requireAdmin();
  if (response) return response;

  const available = await getAvailableProviders();

  const providers = LLM_PROVIDER_OPTIONS.map((p) => ({
    ...p,
    available: available.includes(p.value),
  }));

  return NextResponse.json({ providers });
}
