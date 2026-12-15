import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { pipelineJobs } from "../../../../../../../shared/schema";
import { requireAdmin } from "@/lib/api-auth";
import { eq, and, desc } from "drizzle-orm";
import { inngest } from "@/lib/inngest/client";

export async function POST(_req: NextRequest, props: { params: Promise<{ bookId: string }> }) {
  const params = await props.params;
  const { response } = await requireAdmin();
  if (response) return response;

  const bookId = parseInt(params.bookId, 10);
  if (isNaN(bookId)) {
    return NextResponse.json({ error: "Invalid bookId" }, { status: 400 });
  }

  const [job] = await db
    .select({ id: pipelineJobs.id, status: pipelineJobs.status })
    .from(pipelineJobs)
    .where(and(eq(pipelineJobs.bookId, bookId), eq(pipelineJobs.status, "paused")))
    .orderBy(desc(pipelineJobs.createdAt))
    .limit(1);

  if (!job) {
    return NextResponse.json({ error: "No paused job found for this book" }, { status: 404 });
  }

  // Set back to running so the pipeline's pause-check sees it's no longer paused
  await db
    .update(pipelineJobs)
    .set({ status: "running", updatedAt: new Date() })
    .where(eq(pipelineJobs.id, job.id));

  // Wake the suspended Inngest function run
  try {
    await inngest.send({
      name: "pipeline/resume",
      data: { bookId, jobId: job.id },
    });
  } catch {
    // Non-critical — DB is already set back to running
  }

  return NextResponse.json({ success: true, message: "Job resumed" });
}
