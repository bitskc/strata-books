import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { books, episodes } from "../../../../../../../shared/schema";
import { requireAdmin } from "@/lib/api-auth";
import { inngest } from "@/lib/inngest/client";
import { eq, and, inArray } from "drizzle-orm";

// Which episode statuses need audio (re)generation
const NEEDS_AUDIO_STATUSES = ["pending", "commentary_done", "text_ready", "audio_error", "error"] as const;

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

  const needsAudio = await db
    .select({ id: episodes.id })
    .from(episodes)
    .where(and(
      eq(episodes.bookId, bookId),
      inArray(episodes.status, NEEDS_AUDIO_STATUSES as unknown as string[]),
    ));

  if (needsAudio.length === 0) {
    return NextResponse.json({ queued: 0, message: "No episodes need audio" });
  }

  // Fire one retry event per episode. inngest.send is a single batched call —
  // it either enqueues the whole batch or throws, so report success/failure
  // explicitly rather than assuming every episode was queued.
  const episodeIds = needsAudio.map(({ id }) => id);
  try {
    await inngest.send(
      episodeIds.map((id) => ({ name: "episode/retry-audio" as const, data: { episodeId: id } }))
    );
  } catch (err) {
    console.error(`[BulkAudio] dispatch failed book=${bookId}:`, err);
    return NextResponse.json(
      { error: "Failed to queue audio jobs", queued: 0 },
      { status: 502 }
    );
  }

  return NextResponse.json({ queued: episodeIds.length, episodeIds }, { status: 202 });
}
