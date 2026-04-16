import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { characterVoices } from "@/../shared/schema";
import { eq } from "drizzle-orm";

/**
 * GET /api/admin/character-voices?bookId=123
 * Returns all character voice mappings for a book.
 */
export async function GET(req: NextRequest) {
  const bookId = Number(req.nextUrl.searchParams.get("bookId"));
  if (!bookId || isNaN(bookId)) {
    return NextResponse.json({ error: "bookId is required" }, { status: 400 });
  }

  const rows = await db
    .select()
    .from(characterVoices)
    .where(eq(characterVoices.bookId, bookId))
    .orderBy(characterVoices.isNarrator, characterVoices.characterName);

  return NextResponse.json(rows);
}

/**
 * PUT /api/admin/character-voices
 * Body: { id: number, voiceId: string | null }
 * Updates the voice assignment for a character.
 */
export async function PUT(req: NextRequest) {
  const body = await req.json();
  const { id, voiceId } = body as { id: number; voiceId: string | null };

  if (!id || typeof id !== "number") {
    return NextResponse.json({ error: "id is required" }, { status: 400 });
  }

  await db
    .update(characterVoices)
    .set({ voiceId: voiceId || null, updatedAt: new Date() })
    .where(eq(characterVoices.id, id));

  return NextResponse.json({ ok: true });
}
