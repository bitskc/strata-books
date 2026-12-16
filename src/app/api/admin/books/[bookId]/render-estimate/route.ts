/** GET → per-provider render estimate (requests, days, cost) for a book (admin only). */
import { NextRequest, NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { books, episodes } from "../../../../../../../shared/schema";
import { requireAdmin } from "@/lib/api-auth";
import { getSetting } from "@/lib/settings";
import { DEFAULT_GEMINI_RPD, estimateRender } from "@/lib/pipeline/render-estimate";

export async function GET(_req: NextRequest, props: { params: Promise<{ bookId: string }> }) {
  const { response } = await requireAdmin();
  if (response) return response;
  const bookId = Number((await props.params).bookId);
  if (!Number.isInteger(bookId) || bookId <= 0) return NextResponse.json({ error: "Invalid bookId" }, { status: 400 });

  const [eps] = await db
    .select({
      chars: sql<number>`coalesce(sum(length(coalesce(${episodes.transcript}, '')) + length(coalesce(${episodes.commentary}, ''))), 0)`,
    })
    .from(episodes)
    .where(eq(episodes.bookId, bookId));
  let chars = Number(eps?.chars ?? 0);
  let source: "episodes" | "book text" = "episodes";
  if (chars === 0) {
    const [b] = await db.select({ len: sql<number>`length(coalesce(${books.rawText}, ''))` }).from(books).where(eq(books.id, bookId));
    chars = Number(b?.len ?? 0);
    source = "book text";
  }

  const rpd = parseInt((await getSetting("GEMINI_RPD")) ?? "", 10);
  const geminiRpd = rpd > 0 ? rpd : DEFAULT_GEMINI_RPD;
  return NextResponse.json({ chars, source, geminiRpd, estimates: estimateRender({ chars, geminiRpd }) });
}
