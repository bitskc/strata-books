import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { characterVoices } from "@/../shared/schema";
import { eq } from "drizzle-orm";
import { requireAdmin } from "@/lib/api-auth";

/**
 * GET /api/admin/character-voices?bookId=123
 * Returns all character voice mappings for a book.
 */
export async function GET(req: NextRequest) {
  const { response } = await requireAdmin();
  if (response) return response;

  const bookId = Number(req.nextUrl.searchParams.get("bookId"));
  if (isNaN(bookId) || bookId <= 0) {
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
  const { response } = await requireAdmin();
  if (response) return response;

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
