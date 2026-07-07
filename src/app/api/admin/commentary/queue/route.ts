import { NextResponse } from "next/server";
import { and, asc, eq, isNotNull, ne, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/api-auth";
import { books, episodes } from "../../../../../../shared/schema";

/**
 * GET /api/admin/commentary/queue?status=pending_review
 *
 * The commentary review queue — the launch gate. Lists episodes whose
 * commentary is awaiting (or has had) human review, with the automated
 * grounding verdict so reviewers can triage hallucinations first.
 */
export async function GET(req: Request) {
  const { response } = await requireAdmin();
  if (response) return response;

  const url = new URL(req.url);
  const status = url.searchParams.get("status") ?? "pending_review";
  const limit = Math.min(Math.max(parseInt(url.searchParams.get("limit") ?? "50", 10) || 50, 1), 200);
  const offset = Math.max(parseInt(url.searchParams.get("offset") ?? "0", 10) || 0, 0);

  const whereClause = and(
    eq(episodes.commentaryStatus, status),
    isNotNull(episodes.commentary),
    ne(episodes.commentary, ""),
  );

  const [{ total }] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(episodes)
    .where(whereClause);

  const rows = await db
    .select({
      id: episodes.id,
      bookId: episodes.bookId,
      bookTitle: books.title,
      bookAuthor: books.author,
      episodeNumber: episodes.episodeNumber,
      title: episodes.title,
      commentary: episodes.commentary,
      commentaryStatus: episodes.commentaryStatus,
      commentaryVerification: episodes.commentaryVerification,
      commentaryReviewedAt: episodes.commentaryReviewedAt,
      transcript: episodes.transcript,
      updatedAt: episodes.updatedAt,
    })
    .from(episodes)
    .innerJoin(books, eq(episodes.bookId, books.id))
    .where(whereClause)
    .orderBy(asc(episodes.bookId), asc(episodes.episodeNumber))
    .limit(limit)
    .offset(offset);

  // Surface ungrounded-flagged items first within the list.
  const queue = rows
    .map((r) => {
      const v = r.commentaryVerification as
        | { grounded?: boolean; issues?: string[]; confidence?: number }
        | null;
      return {
        ...r,
        flagged: v ? v.grounded === false : true, // no verdict → treat as needs-attention
      };
    })
    .sort((a, b) => Number(b.flagged) - Number(a.flagged));

  return NextResponse.json({ queue, count: queue.length, total, limit, offset });
}
