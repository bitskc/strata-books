import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { pipelineJobs } from "../../../../../../../shared/schema";
import { requireAdmin } from "@/lib/api-auth";
import { eq, and, or, desc } from "drizzle-orm";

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
    .where(
      and(
        eq(pipelineJobs.bookId, bookId),
        or(eq(pipelineJobs.status, "running"), eq(pipelineJobs.status, "pending"))
      )
    )
    .orderBy(desc(pipelineJobs.createdAt))
    .limit(1);

  if (!job) {
    return NextResponse.json({ error: "No running/pending job found for this book" }, { status: 404 });
  }

  await db
    .update(pipelineJobs)
    .set({ status: "paused", updatedAt: new Date() })
    .where(eq(pipelineJobs.id, job.id));

  return NextResponse.json({ success: true, message: "Job paused — will suspend at next phase boundary" });
}
