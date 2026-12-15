import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { pipelineJobs } from "../../../../../../../shared/schema";
import { requireAdmin } from "@/lib/api-auth";
import { eq, and, or, desc } from "drizzle-orm";

const VALID_PROVIDERS = new Set(["anthropic", "gemini", "groq", "openrouter"]);

export async function PATCH(req: NextRequest, props: { params: Promise<{ bookId: string }> }) {
  const params = await props.params;
  const { response } = await requireAdmin();
  if (response) return response;

  const bookId = parseInt(params.bookId, 10);
  if (isNaN(bookId)) {
    return NextResponse.json({ error: "Invalid bookId" }, { status: 400 });
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const { llmProvider, llmModel, customInstructions, commentaryPrompt } = body as Record<string, unknown>;

  if (llmProvider !== undefined && (typeof llmProvider !== "string" || !VALID_PROVIDERS.has(llmProvider))) {
    return NextResponse.json({ error: "Invalid llmProvider" }, { status: 400 });
  }

  // Build the patch — only include fields that were actually sent
  const patch: Partial<typeof pipelineJobs.$inferInsert> = { updatedAt: new Date() };
  if (llmProvider !== undefined) patch.llmProvider = llmProvider as string;
  if (llmModel !== undefined) patch.llmModel = (llmModel as string | null) || null;
  if (customInstructions !== undefined) patch.customInstructions = (customInstructions as string | null) || null;
  if (commentaryPrompt !== undefined) patch.commentaryPrompt = (commentaryPrompt as string | null) || null;

  // Find the active (running, pending, or paused) job
  const [job] = await db
    .select({ id: pipelineJobs.id })
    .from(pipelineJobs)
    .where(
      and(
        eq(pipelineJobs.bookId, bookId),
        or(
          eq(pipelineJobs.status, "running"),
          eq(pipelineJobs.status, "pending"),
          eq(pipelineJobs.status, "paused")
        )
      )
    )
    .orderBy(desc(pipelineJobs.createdAt))
    .limit(1);

  if (!job) {
    return NextResponse.json({ error: "No active/paused job found for this book" }, { status: 404 });
  }

  await db.update(pipelineJobs).set(patch).where(eq(pipelineJobs.id, job.id));

  return NextResponse.json({ success: true, message: "Job parameters updated" });
}
