import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/api-auth";
import { episodes } from "../../../../../../shared/schema";
import { isCommentaryStatus } from "@/lib/commentary";

interface ReviewBody {
  action: "approve" | "reject";
  /** Optional edited commentary text to save alongside the decision. */
  commentary?: string;
}

/**
 * POST /api/admin/commentary/[episodeId]
 * Approve or reject an episode's commentary (optionally saving an edit).
 * Only "approved" commentary is ever served to users.
 */
export async function POST(req: NextRequest, props: { params: Promise<{ episodeId: string }> }) {
  const params = await props.params;
  const { response } = await requireAdmin();
  if (response) return response;

  const episodeId = Number(params.episodeId);
  if (!Number.isInteger(episodeId) || episodeId <= 0) {
    return NextResponse.json({ error: "Invalid episodeId" }, { status: 400 });
  }

  let body: ReviewBody;
  try {
    body = (await req.json()) as ReviewBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const newStatus = body.action === "approve" ? "approved" : "rejected";
  if (!isCommentaryStatus(newStatus)) {
    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  }

  const set: Record<string, unknown> = {
    commentaryStatus: newStatus,
    commentaryReviewedAt: new Date(),
    updatedAt: new Date(),
  };
  if (typeof body.commentary === "string") {
    set.commentary = body.commentary;
  }

  const [updated] = await db
    .update(episodes)
    .set(set)
    .where(eq(episodes.id, episodeId))
    .returning({ id: episodes.id, commentaryStatus: episodes.commentaryStatus });

  if (!updated) {
    return NextResponse.json({ error: "Episode not found" }, { status: 404 });
  }

  return NextResponse.json({ success: true, ...updated });
}
