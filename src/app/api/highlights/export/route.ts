import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { requirePro } from "@/lib/api-auth";
import { books, episodes, highlights, users } from "../../../../../shared/schema";
import { formatTimeClock } from "@/lib/format";

interface HighlightRow {
  id: number;
  bookId: number;
  bookTitle: string;
  episodeTitle: string;
  episodeNumber: number;
  positionSeconds: number;
  textSnippet: string;
  annotation: string | null;
}

async function fetchHighlights(profileId: number, bookId?: number): Promise<HighlightRow[]> {
  const filters = [eq(highlights.userId, profileId)];
  if (bookId !== undefined) {
    filters.push(eq(highlights.bookId, bookId));
  }

  return db
    .select({
      id: highlights.id,
      bookId: highlights.bookId,
      bookTitle: books.title,
      episodeTitle: episodes.title,
      episodeNumber: episodes.episodeNumber,
      positionSeconds: highlights.positionSeconds,
      textSnippet: highlights.textSnippet,
      annotation: highlights.annotation,
    })
    .from(highlights)
    .innerJoin(books, eq(highlights.bookId, books.id))
    .innerJoin(episodes, eq(highlights.episodeId, episodes.id))
    .where(filters.length > 1 ? and(...filters) : filters[0])
    .orderBy(asc(highlights.bookId), asc(episodes.episodeNumber), asc(highlights.positionSeconds)) as Promise<HighlightRow[]>;
}

function toMarkdown(rows: HighlightRow[]): string {
  if (rows.length === 0) return "# Strata Highlights Export\n\nNo highlights found.\n";

  const lines: string[] = ["# Strata Highlights Export\n"];

  const byBook = new Map<string, HighlightRow[]>();
  for (const row of rows) {
    if (!byBook.has(row.bookTitle)) byBook.set(row.bookTitle, []);
    byBook.get(row.bookTitle)!.push(row);
  }

  for (const [bookTitle, bookRows] of Array.from(byBook.entries())) {
    lines.push(`## ${bookTitle}\n`);

    const byEpisode = new Map<string, HighlightRow[]>();
    for (const row of bookRows) {
      const key = `${row.episodeNumber}: ${row.episodeTitle}`;
      if (!byEpisode.has(key)) byEpisode.set(key, []);
      byEpisode.get(key)!.push(row);
    }

    for (const [epLabel, epRows] of Array.from(byEpisode.entries())) {
      lines.push(`### Episode ${epLabel}\n`);
      for (const row of epRows) {
        lines.push(`**[${formatTimeClock(row.positionSeconds)}]**`);
        lines.push(`> ${row.textSnippet}\n`);
        if (row.annotation) {
          lines.push(`*${row.annotation}*\n`);
        }
        lines.push("---\n");
      }
    }
  }

  return lines.join("\n");
}

function toPdf(rows: HighlightRow[]): Promise<Buffer> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const PDFDocument = require("pdfkit") as typeof import("pdfkit");
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 60, size: "A4" });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    // Title
    doc.fontSize(22).font("Helvetica-Bold").text("Strata Highlights Export", { align: "center" });
    doc.moveDown(1.5);

    if (rows.length === 0) {
      doc.fontSize(12).font("Helvetica").text("No highlights found.");
      doc.end();
      return;
    }

    const byBook = new Map<string, HighlightRow[]>();
    for (const row of rows) {
      if (!byBook.has(row.bookTitle)) byBook.set(row.bookTitle, []);
      byBook.get(row.bookTitle)!.push(row);
    }

    for (const [bookTitle, bookRows] of Array.from(byBook.entries())) {
      doc.fontSize(16).font("Helvetica-Bold").text(bookTitle);
      doc.moveDown(0.5);

      const byEpisode = new Map<string, HighlightRow[]>();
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

          doc.fontSize(12).font("Helvetica-Oblique")
            .text(row.textSnippet, { indent: 20 });
          doc.moveDown(0.3);

          if (row.annotation) {
            doc.fontSize(11).font("Helvetica").fillColor("#555555")
              .text(row.annotation, { indent: 20 });
            doc.fillColor("#000000");
            doc.moveDown(0.3);
          }

          doc.moveDown(0.5);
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
  const { session, response } = await requirePro("Highlights export requires Pro");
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

  const rows = await fetchHighlights(profile.id, bookId);

  if (format === "markdown") {
    const md = toMarkdown(rows);
    return new Response(md, {
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="strata-highlights.md"`,
      },
    });
  }

  // PDF
  const pdfBuffer = await toPdf(rows);
  return new Response(new Uint8Array(pdfBuffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="strata-highlights.pdf"`,
    },
  });
}
