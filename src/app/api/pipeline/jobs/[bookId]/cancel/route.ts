import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { books, episodes, pipelineJobs } from "../../../../../../../shared/schema";
import { requireAdmin } from "@/lib/api-auth";
import { eq, and, or, ne, desc } from "drizzle-orm";
import { inngest } from "@/lib/inngest/client";

export async function POST(_req: NextRequest, props: { params: Promise<{ bookId: string }> }) {
  const params = await props.params;
  const { response } = await requireAdmin();
  if (response) return response;

  const bookId = parseInt(params.bookId, 10);
  if (isNaN(bookId)) {
    return NextResponse.json({ error: "Invalid bookId" }, { status: 400 });
  }

  // Find active job for this book (including paused)
  const [job] = await db
    .select({ id: pipelineJobs.id, status: pipelineJobs.status, currentStep: pipelineJobs.currentStep })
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
    return NextResponse.json({ error: "No active job found for this book" }, { status: 404 });
  }

  // Mark job as cancelled
  await db
    .update(pipelineJobs)
    .set({
      status: "error",
      errorMessage: `Cancelled by admin (was at step: ${job.currentStep ?? "unknown"})`,
      currentStep: "cancelled",
      completedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(pipelineJobs.id, job.id));

  // Mark book as error so it can be retried or deleted
  await db
    .update(books)
    .set({ status: "error", processingStage: "cancelled", updatedAt: new Date() })
    .where(eq(books.id, bookId));

  // Mirror pipeline failure behavior so partial episodes don't look playable.
  await db
    .update(episodes)
    .set({ status: "error", updatedAt: new Date() })
    .where(and(eq(episodes.bookId, bookId), ne(episodes.status, "ready")));

  // Attempt to cancel the Inngest function run (best effort).
  // If the job was paused, also send pipeline/resume so the suspended Inngest
  // function wakes up and observes the cancelled DB state.
  try {
    await inngest.send({
      name: job.status === "paused" ? "pipeline/resume" : "pipeline/cancel",
      data: { bookId, jobId: job.id },
    });
  } catch {
    // Non-critical — the DB state is already updated
  }

  return NextResponse.json({ success: true, message: "Job cancelled" });
}
