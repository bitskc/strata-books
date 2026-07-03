import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { books, episodes, characterVoices } from "@/../shared/schema";
import { eq, asc } from "drizzle-orm";
import { buildElevenLabsProjectJson } from "@/lib/pipeline/claude";
import { requireAdmin } from "@/lib/api-auth";

/**
 * GET /api/admin/books/[bookId]/export/elevenlabs
 *
 * Exports all episodes for a book as an ElevenLabs Studio `from_content_json`
 * structure. The output can be:
 *   1. Downloaded as JSON and pasted into the Studio UI
 *   2. Sent directly to the ElevenLabs Projects API
 *
 * Query params:
 *   - includeCommentary=true|false (default: true)
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ bookId: string }> },
) {
  const { response } = await requireAdmin();
  if (response) return response;

  const { bookId: bookIdStr } = await params;
  const bookId = Number(bookIdStr);
  if (!bookId || isNaN(bookId)) {
    return NextResponse.json({ error: "Invalid bookId" }, { status: 400 });
  }

  const includeCommentary = req.nextUrl.searchParams.get("includeCommentary") !== "false";

  // Fetch book
  const [book] = await db
    .select({ id: books.id, title: books.title, author: books.author, voiceId: books.voiceId })
    .from(books)
    .where(eq(books.id, bookId))
    .limit(1);

  if (!book) {
    return NextResponse.json({ error: "Book not found" }, { status: 404 });
  }

  // Fetch episodes ordered by number
  const eps = await db
    .select({
      title: episodes.title,
      speakerTranscript: episodes.speakerTranscript,
      transcript: episodes.transcript,
      commentary: episodes.commentary,
    })
    .from(episodes)
    .where(eq(episodes.bookId, bookId))
    .orderBy(asc(episodes.episodeNumber));

  if (eps.length === 0) {
    return NextResponse.json({ error: "No episodes found" }, { status: 404 });
  }

  // Fetch character voice assignments
  const cvRows = await db
    .select()
    .from(characterVoices)
    .where(eq(characterVoices.bookId, bookId));

  // Build voice map
  const narratorRow = cvRows.find((r) => r.isNarrator);
  const narratorVoiceId = narratorRow?.voiceId || book.voiceId || "pNInz6obpgDQGcFmaJgB"; // Adam default

  const voiceMap: Record<string, string> = {};
  for (const row of cvRows) {
    if (!row.isNarrator && row.voiceId) {
      voiceMap[row.characterName] = row.voiceId;
    }
  }

  // Build episodes for export — use speakerTranscript if available, else plain transcript
  const exportEps = eps.map((ep) => ({
    title: ep.title,
    speakerTranscript: ep.speakerTranscript || `[SPEAKER:Narrator] ${ep.transcript || ""}`,
    commentary: ep.commentary || undefined,
  }));

  const chapters = buildElevenLabsProjectJson(exportEps, voiceMap, narratorVoiceId, includeCommentary);

  // Return the full project payload ready for the API or copy/paste
  const projectPayload = {
    _meta: {
      bookTitle: book.title,
      author: book.author,
      episodeCount: eps.length,
      characters: cvRows.map((r) => ({
        name: r.characterName,
        isNarrator: r.isNarrator,
        voiceId: r.voiceId,
        hasVoiceAssigned: !!r.voiceId,
      })),
      exportedAt: new Date().toISOString(),
    },
    // This is the value to pass to the `from_content_json` parameter
    from_content_json: chapters,
  };

  return NextResponse.json(projectPayload);
}
