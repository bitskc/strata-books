import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { episodes, books } from "../../../../../../../shared/schema";
import { requireAdmin } from "@/lib/api-auth";
import { eq, asc } from "drizzle-orm";

export async function GET(
  req: NextRequest,
  { params }: { params: { bookId: string } }
) {
  const { response } = await requireAdmin();
  if (response) return response;

  const bookId = parseInt(params.bookId, 10);
  if (isNaN(bookId)) {
    return NextResponse.json({ error: "Invalid bookId" }, { status: 400 });
  }

  const type = req.nextUrl.searchParams.get("type") ?? "transcripts";
  if (type !== "transcripts" && type !== "commentary") {
    return NextResponse.json({ error: "Invalid type. Must be 'transcripts' or 'commentary'." }, { status: 400 });
  }

  const [book] = await db
    .select({ title: books.title, author: books.author })
    .from(books)
    .where(eq(books.id, bookId))
    .limit(1);

  if (!book) return NextResponse.json({ error: "Book not found" }, { status: 404 });

  const epList = await db
    .select({
      episodeNumber: episodes.episodeNumber,
      title: episodes.title,
      transcript: episodes.transcript,
      commentary: episodes.commentary,
      introText: episodes.introText,
      durationSeconds: episodes.durationSeconds,
    })
    .from(episodes)
    .where(eq(episodes.bookId, bookId))
    .orderBy(asc(episodes.episodeNumber));

  const safeTitle = book.title.replace(/[^a-zA-Z0-9\s-]/g, "").trim().slice(0, 50) || "Untitled";

  if (type === "commentary") {
    // All commentary as one text file
    const lines: string[] = [
      `${book.title}`,
      `by ${book.author}`,
      `\n${"=".repeat(60)}\n`,
    ];
    for (const ep of epList) {
      if (!ep.commentary) continue;
      lines.push(`Episode ${ep.episodeNumber}: ${ep.title}`);
      lines.push("-".repeat(40));
      lines.push(ep.commentary);
      lines.push("\n");
    }
    const content = lines.join("\n");
    return new NextResponse(content, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": `attachment; filename="${safeTitle} - Commentary.txt"`,
      },
    });
  }

  // Default: all transcripts as one text file
  const lines: string[] = [
    `${book.title}`,
    `by ${book.author}`,
    `\n${"=".repeat(60)}\n`,
  ];

  for (const ep of epList) {
    const dur = ep.durationSeconds
      ? `  [${Math.floor(ep.durationSeconds / 60)}m ${ep.durationSeconds % 60}s]`
      : "";
    lines.push(`\nEPISODE ${ep.episodeNumber}: ${ep.title}${dur}`);
    lines.push("=".repeat(60));
    if (ep.introText) {
      lines.push(`[Intro]\n${ep.introText}\n`);
    }
    if (ep.transcript) {
      lines.push(ep.transcript);
    } else {
      lines.push("[No transcript]");
    }
    lines.push("\n");
  }

  const content = lines.join("\n");

  return new NextResponse(content, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": `attachment; filename="${safeTitle} - Transcripts.txt"`,
    },
  });
}
