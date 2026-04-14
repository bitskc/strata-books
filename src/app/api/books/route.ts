import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { books } from "../../../../shared/schema";
import { eq } from "drizzle-orm";

export async function GET() {
  const rows = await db
    .select({
      id: books.id,
      slug: books.slug,
      title: books.title,
      author: books.author,
      description: books.description,
      coverImageUrl: books.coverImageUrl,
      totalEpisodes: books.totalEpisodes,
      isSleepRated: books.isSleepRated,
      status: books.status,
    })
    .from(books)
    .where(eq(books.status, "ready"))
    .orderBy(books.createdAt);

  return NextResponse.json({ books: rows });
}
