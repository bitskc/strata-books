import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";

interface GutendexBook {
  id: number;
  title: string;
  authors: { name: string; birth_year: number | null; death_year: number | null }[];
  subjects: string[];
  bookshelves: string[];
  languages: string[];
  formats: Record<string, string>;
  download_count: number;
}

interface GutendexResponse {
  count: number;
  next: string | null;
  previous: string | null;
  results: GutendexBook[];
}

function pickBestTextUrl(book: GutendexBook): string {
  const entries = Object.entries(book.formats || {});

  // Prefer UTF-8 plain text, then any plain text URL.
  const utf8 = entries.find(
    ([mime, url]) => mime.startsWith("text/plain") && /utf-?8/i.test(mime) && !!url,
  );
  if (utf8) return utf8[1];

  const plain = entries.find(([mime, url]) => mime.startsWith("text/plain") && !!url);
  if (plain) return plain[1];

  // Keep the ebook page as the last-resort fallback.
  return `https://www.gutenberg.org/ebooks/${book.id}`;
}

export async function GET(req: NextRequest) {
  const { response } = await requireAdmin();
  if (response) return response;

  const { searchParams } = new URL(req.url);
  const query = searchParams.get("q") || "";
  const topic = searchParams.get("topic") || "";
  const page = searchParams.get("page") || "1";

  if (!query && !topic) {
    return NextResponse.json({ books: [], count: 0 });
  }

  const params = new URLSearchParams();
  params.set("languages", "en");
  params.set("mime_type", "text/plain");
  if (query) params.set("search", query);
  if (topic) params.set("topic", topic);
  params.set("page", page);

  const res = await fetch(`https://gutendex.com/books?${params.toString()}`, {
    next: { revalidate: 300 }, // cache 5 min
  });

  if (!res.ok) {
    return NextResponse.json(
      { error: `Gutendex returned ${res.status}` },
      { status: 502 },
    );
  }

  const data: GutendexResponse = await res.json();

  const books = data.results.map((b) => ({
    id: b.id,
    title: b.title,
    author: b.authors.map((a) => a.name).join(", ") || "Unknown",
    subjects: b.subjects.slice(0, 5),
    bookshelves: b.bookshelves.slice(0, 5),
    coverUrl: b.formats["image/jpeg"] || null,
    downloadCount: b.download_count,
    gutenbergUrl: pickBestTextUrl(b),
  }));

  return NextResponse.json({
    books,
    count: data.count,
    hasMore: !!data.next,
    page: Number(page),
  });
}
