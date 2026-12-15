import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { books, episodes, pipelineJobs, userProgress, notes, highlights, characterVoices } from "@/../shared/schema";
import { requireAdmin } from "@/lib/api-auth";
import { eq } from "drizzle-orm";

/**
 * DELETE /api/pipeline/jobs/[bookId]/delete
 * Permanently removes a book and all associated data (episodes, jobs, progress, notes, etc.).
 * This allows re-triggering the pipeline for the same Gutenberg ID.
 */
export async function DELETE(_req: NextRequest, props: { params: Promise<{ bookId: string }> }) {
  const params = await props.params;
  const { response } = await requireAdmin();
  if (response) return response;

  const bookId = parseInt(params.bookId, 10);
  if (isNaN(bookId) || bookId <= 0) {
    return NextResponse.json({ error: "Invalid bookId" }, { status: 400 });
  }

  const [book] = await db
    .select({ id: books.id, title: books.title })
    .from(books)
    .where(eq(books.id, bookId))
    .limit(1);

  if (!book) {
    return NextResponse.json({ error: "Book not found" }, { status: 404 });
  }

  // Delete in dependency order (child tables first).
  // episodes, user_progress, notes, highlights have FK cascades from books,
  // but we delete explicitly to be clear about what's removed.
  await db.delete(characterVoices).where(eq(characterVoices.bookId, bookId));
  await db.delete(pipelineJobs).where(eq(pipelineJobs.bookId, bookId));
  // The rest cascade from books(id) ON DELETE CASCADE, but the book delete handles it:
  await db.delete(books).where(eq(books.id, bookId));

  return NextResponse.json({
    success: true,
    message: `Deleted book "${book.title}" and all associated data`,
  });
}
