import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { requirePro } from "@/lib/api-auth";
import { books, episodes, notes, users } from "../../../../../shared/schema";
import { formatTimeClock } from "@/lib/format";

interface NoteRow {
  id: number;
  bookId: number;
  bookTitle: string;
  episodeTitle: string;
  episodeNumber: number;
  positionSeconds: number;
  textSnippet: string | null;
  annotation: string;
}

async function fetchNotes(profileId: number, bookId?: number): Promise<NoteRow[]> {
  const filters = [eq(notes.userId, profileId)];
  if (bookId !== undefined) {
    filters.push(eq(notes.bookId, bookId));
  }

  return db
    .select({
      id: notes.id,
      bookId: notes.bookId,
      bookTitle: books.title,
      episodeTitle: episodes.title,
      episodeNumber: episodes.episodeNumber,
      positionSeconds: notes.positionSeconds,
      textSnippet: notes.textSnippet,
      annotation: notes.annotation,
    })
    .from(notes)
    .innerJoin(books, eq(notes.bookId, books.id))
    .innerJoin(episodes, eq(notes.episodeId, episodes.id))
    .where(filters.length > 1 ? and(...filters) : filters[0])
    .orderBy(asc(notes.bookId), asc(episodes.episodeNumber), asc(notes.positionSeconds)) as Promise<NoteRow[]>;
}

function toMarkdown(rows: NoteRow[]): string {
  if (rows.length === 0) return "# Strata Notes Export\n\nNo notes found.\n";

  const lines: string[] = ["# Strata Notes Export\n"];

  // Group by book title
  const byBook = new Map<string, NoteRow[]>();
  for (const row of rows) {
    const book = row.bookTitle;
    if (!byBook.has(book)) byBook.set(book, []);
    byBook.get(book)!.push(row);
  }

  for (const [bookTitle, bookRows] of Array.from(byBook.entries())) {
    lines.push(`## ${bookTitle}\n`);

    // Group by episode within a book
    const byEpisode = new Map<string, NoteRow[]>();
    for (const row of bookRows) {
      const key = `${row.episodeNumber}: ${row.episodeTitle}`;
      if (!byEpisode.has(key)) byEpisode.set(key, []);
      byEpisode.get(key)!.push(row);
    }

    for (const [epLabel, epRows] of Array.from(byEpisode.entries())) {
      lines.push(`### Episode ${epLabel}\n`);
      for (const row of epRows) {
        lines.push(`**[${formatTimeClock(row.positionSeconds)}]**`);
        if (row.textSnippet) {
          lines.push(`> ${row.textSnippet}\n`);
        }
        lines.push(`${row.annotation}\n`);
        lines.push("---\n");
      }
    }
  }

  return lines.join("\n");
}

function toPdf(rows: NoteRow[]): Promise<Buffer> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const PDFDocument = require("pdfkit") as typeof import("pdfkit");
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 60, size: "A4" });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    // Title
    doc.fontSize(22).font("Helvetica-Bold").text("Strata Notes Export", { align: "center" });
    doc.moveDown(1.5);

    if (rows.length === 0) {
      doc.fontSize(12).font("Helvetica").text("No notes found.");
      doc.end();
      return;
    }

    const byBook = new Map<string, NoteRow[]>();
    for (const row of rows) {
      if (!byBook.has(row.bookTitle)) byBook.set(row.bookTitle, []);
      byBook.get(row.bookTitle)!.push(row);
    }

    for (const [bookTitle, bookRows] of Array.from(byBook.entries())) {
      doc.fontSize(16).font("Helvetica-Bold").text(bookTitle);
      doc.moveDown(0.5);

      const byEpisode = new Map<string, NoteRow[]>();
      for (const row of bookRows) {
        const key = `${row.episodeNumber}: ${row.episodeTitle}`;
        if (!byEpisode.has(key)) byEpisode.set(key, []);
        byEpisode.get(key)!.push(row);
      }

      for (const [epLabel, epRows] of Array.from(byEpisode.entries())) {
        doc.fontSize(13).font("Helvetica-Bold").text(`Episode ${epLabel}`);
        doc.moveDown(0.4);

        for (const row of epRows) {
          doc.fontSize(10).font("Helvetica-Bold").fillColor("#888888")
            .text(`[${formatTimeClock(row.positionSeconds)}]`);
          doc.fillColor("#000000");

          if (row.textSnippet) {
            doc.fontSize(11).font("Helvetica-Oblique")
              .text(row.textSnippet, { indent: 20 });
            doc.moveDown(0.3);
          }

          doc.fontSize(11).font("Helvetica").text(row.annotation);
          doc.moveDown(0.8);
          doc.moveTo(doc.page.margins.left, doc.y)
            .lineTo(doc.page.width - doc.page.margins.right, doc.y)
            .strokeColor("#cccccc").stroke();
          doc.moveDown(0.6);
        }
        doc.moveDown(0.5);
      }
      doc.moveDown(0.5);
    }

    doc.end();
  });
}

export async function GET(req: NextRequest) {
  const { session, response } = await requirePro("Notes export requires Pro");
  if (response) return response;

  const [profile] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.authId, session.userId))
    .limit(1);

  if (!profile) {
    return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }

  const url = new URL(req.url);
  const format = url.searchParams.get("format") ?? "markdown";
  const bookIdParam = url.searchParams.get("bookId");
  const bookId =
    bookIdParam && !Number.isNaN(Number(bookIdParam))
      ? Number(bookIdParam)
      : undefined;

  if (format !== "markdown" && format !== "pdf") {
    return NextResponse.json({ error: "Invalid format. Use 'markdown' or 'pdf'" }, { status: 400 });
  }

  const rows = await fetchNotes(profile.id, bookId);

  if (format === "markdown") {
    const md = toMarkdown(rows);
    return new Response(md, {
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="strata-notes.md"`,
      },
    });
  }

  // PDF
  const pdfBuffer = await toPdf(rows);
  return new Response(new Uint8Array(pdfBuffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="strata-notes.pdf"`,
    },
  });
}
