import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { episodes, books } from "../../../../../../../shared/schema";
import { requireAdmin } from "@/lib/api-auth";
import { inngest } from "@/lib/inngest/client";
import { eq, asc } from "drizzle-orm";

export async function POST(
  _req: NextRequest,
  { params }: { params: { bookId: string } }
) {
  const { response } = await requireAdmin();
  if (response) return response;

  const bookId = parseInt(params.bookId, 10);
  if (isNaN(bookId)) {
    return NextResponse.json({ error: "Invalid bookId" }, { status: 400 });
  }

  const [book] = await db
    .select({ id: books.id, status: books.status })
    .from(books)
    .where(eq(books.id, bookId))
    .limit(1);

  if (!book) return NextResponse.json({ error: "Book not found" }, { status: 404 });

  const audioEps = await db
    .select({ id: episodes.id, audioUrlFull: episodes.audioUrlFull })
    .from(episodes)
    .where(eq(episodes.bookId, bookId))
    .orderBy(asc(episodes.episodeNumber));

  const withAudio = audioEps.filter((e) => !!e.audioUrlFull);
  if (withAudio.length === 0) {
    return NextResponse.json({ error: "No episodes with audio found — generate audio first" }, { status: 409 });
  }

  await inngest.send({ name: "book/generate-youtube-video", data: { bookId } });

  return NextResponse.json(
    { success: true, message: "Book video generation queued", episodesWithAudio: withAudio.length },
    { status: 202 }
  );
}
