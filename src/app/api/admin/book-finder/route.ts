import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { getSetting } from "@/lib/settings";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface GutendexBook {
  id: number;
  title: string;
  authors: Array<{ name: string; birth_year: number | null; death_year: number | null }>;
  subjects: string[];
  languages: string[];
  download_count: number;
  formats: Record<string, string>;
}

interface GutendexResponse {
  count: number;
  results: GutendexBook[];
}

export interface BookFinderResult {
  gutenbergId: number;
  gutenbergUrl: string;
  title: string;
  author: string;
  subjects: string[];
  downloadCount: number;
  downloadRank: number; // 0–100, relative to others in the result set
  hasLibriVox: boolean;
  youtubeResultCount: number | null; // null = API not configured
  youtubeSearchUrl: string;
  opportunityScore: number; // 0–100
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function checkLibriVox(title: string): Promise<boolean> {
  try {
    const encoded = encodeURIComponent(title.slice(0, 60));
    const res = await fetch(
      `https://librivox.org/api/feed/audiobooks?title=${encoded}&format=json&limit=1`,
      { signal: AbortSignal.timeout(5000) }
    );
    if (!res.ok) return false;
    const data = await res.json();
    return Array.isArray(data?.books) && data.books.length > 0;
  } catch {
    return false;
  }
}

async function getYouTubeResultCount(
  title: string,
  author: string,
  apiKey: string
): Promise<number> {
  const query = encodeURIComponent(`${title} ${author} audiobook`);
  const url = `https://www.googleapis.com/youtube/v3/search?part=id&maxResults=50&type=video&q=${query}&key=${apiKey}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`YouTube API ${res.status}: ${body.slice(0, 200)}`);
  }
  const data = await res.json();
  return (data?.pageInfo?.totalResults as number) ?? 0;
}

function youtubeSearchUrl(title: string, author: string): string {
  const q = encodeURIComponent(`${title} ${author} audiobook`);
  return `https://www.youtube.com/results?search_query=${q}`;
}

function computeOpportunityScore(params: {
  downloadRank: number;       // 0–100 (higher = more downloads)
  hasLibriVox: boolean;
  youtubeResultCount: number | null;
}): number {
  const { downloadRank, hasLibriVox, youtubeResultCount } = params;

  // Downloads component (50%)
  const downloadsScore = downloadRank * 0.5;

  // LibriVox absence component (30%): 30 if NOT on LibriVox, 0 if it is
  const libriVoxScore = hasLibriVox ? 0 : 30;

  // YouTube component (20%): low result count = high opportunity
  let youtubeScore = 10; // neutral if no API key
  if (youtubeResultCount !== null) {
    if (youtubeResultCount === 0) youtubeScore = 20;
    else if (youtubeResultCount < 500) youtubeScore = 16;
    else if (youtubeResultCount < 2000) youtubeScore = 12;
    else if (youtubeResultCount < 10000) youtubeScore = 8;
    else youtubeScore = 2;
  }

  return Math.round(downloadsScore + libriVoxScore + youtubeScore);
}

// ---------------------------------------------------------------------------
// GET /api/admin/book-finder
// Query params:
//   search  — title / author / keyword search (passed to Gutendex as-is)
//   subject — subject/topic filter
//   limit   — max results (default 20, max 32)
// ---------------------------------------------------------------------------

export async function GET(req: NextRequest) {
  const { response } = await requireAdmin();
  if (response) return response;

  const { searchParams } = new URL(req.url);
  const search = searchParams.get("search") ?? "";
  const subject = searchParams.get("subject") ?? "";
  const limit = Math.min(Number(searchParams.get("limit") ?? "20"), 32);

  // Build Gutendex query
  const params = new URLSearchParams({ order_by: "popular" });
  if (search) params.set("search", search);
  if (subject) params.set("topic", subject);

  let gutendexBooks: GutendexBook[] = [];
  try {
    const res = await fetch(`https://gutendex.com/books/?${params}`, {
      signal: AbortSignal.timeout(10000),
    });
    if (res.ok) {
      const data: GutendexResponse = await res.json();
      gutendexBooks = data.results.slice(0, limit);
    }
  } catch (err) {
    return NextResponse.json(
      { error: `Failed to fetch from Gutendex: ${err instanceof Error ? err.message : String(err)}` },
      { status: 502 }
    );
  }

  if (gutendexBooks.length === 0) {
    return NextResponse.json({ results: [], youtubeEnabled: false });
  }

  // Download rank: normalise download_count to 0–100 within the result set
  const maxDownloads = Math.max(...gutendexBooks.map((b) => b.download_count), 1);

  // YouTube API key from settings
  const youtubeApiKey = await getSetting("YOUTUBE_API_KEY");

  // Fan-out: LibriVox checks (parallel) + YouTube checks if key exists
  const checks = await Promise.all(
    gutendexBooks.map(async (book) => {
      const author = book.authors[0]?.name ?? "Unknown";
      const [hasLibriVox, youtubeResultCount] = await Promise.all([
        checkLibriVox(book.title),
        youtubeApiKey
          ? getYouTubeResultCount(book.title, author, youtubeApiKey).catch(() => null)
          : Promise.resolve(null),
      ]);
      return { hasLibriVox, youtubeResultCount };
    })
  );

  const results: BookFinderResult[] = gutendexBooks.map((book, i) => {
    const author = book.authors[0]?.name ?? "Unknown";
    const downloadRank = Math.round((book.download_count / maxDownloads) * 100);
    const { hasLibriVox, youtubeResultCount } = checks[i];

    return {
      gutenbergId: book.id,
      gutenbergUrl: `https://www.gutenberg.org/ebooks/${book.id}`,
      title: book.title,
      author,
      subjects: book.subjects.slice(0, 5),
      downloadCount: book.download_count,
      downloadRank,
      hasLibriVox,
      youtubeResultCount,
      youtubeSearchUrl: youtubeSearchUrl(book.title, author),
      opportunityScore: computeOpportunityScore({ downloadRank, hasLibriVox, youtubeResultCount }),
    };
  });

  // Sort by opportunity score descending
  results.sort((a, b) => b.opportunityScore - a.opportunityScore);

  return NextResponse.json({ results, youtubeEnabled: !!youtubeApiKey });
}
