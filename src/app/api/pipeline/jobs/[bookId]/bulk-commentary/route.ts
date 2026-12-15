import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { books, episodes } from "../../../../../../../shared/schema";
import { requireAdmin } from "@/lib/api-auth";
import { inngest } from "@/lib/inngest/client";
import { eq, and, isNotNull } from "drizzle-orm";

export async function POST(_req: NextRequest, props: { params: Promise<{ bookId: string }> }) {
  const params = await props.params;
  const { response } = await requireAdmin();
  if (response) return response;

  const bookId = parseInt(params.bookId, 10);
  if (isNaN(bookId)) {
    return NextResponse.json({ error: "Invalid bookId" }, { status: 400 });
  }

  const [book] = await db
    .select({ id: books.id })
    .from(books)
    .where(eq(books.id, bookId))
    .limit(1);

  if (!book) {
    return NextResponse.json({ error: "Book not found" }, { status: 404 });
  }

  // Queue commentary regen for every episode that has a transcript
  const withTranscript = await db
    .select({ id: episodes.id })
    .from(episodes)
    .where(and(eq(episodes.bookId, bookId), isNotNull(episodes.transcript)));

  if (withTranscript.length === 0) {
    return NextResponse.json({ queued: 0, message: "No episodes have transcripts yet" });
  }

  await inngest.send(
    withTranscript.map(({ id }) => ({
      name: "episode/regenerate-commentary" as const,
      data: { episodeId: id },
    }))
  );

  return NextResponse.json({ queued: withTranscript.length }, { status: 202 });
}
