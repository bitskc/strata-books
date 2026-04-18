"use client";

import { useState, useCallback } from "react";
import type { BookFinderResult } from "@/app/api/admin/book-finder/route";
import { useRouter } from "next/navigation";

// ---------------------------------------------------------------------------
// Book Finder page
// ---------------------------------------------------------------------------

const SUBJECTS = [
  "Fiction",
  "Science fiction",
  "Historical fiction",
  "Adventure stories",
  "Mystery fiction",
  "Horror tales",
  "Romance",
  "Philosophical fiction",
  "Short stories",
  "Poetry",
  "Drama",
  "Biography",
  "History",
];

function ScoreBadge({ score }: { score: number }) {
  const color =
    score >= 70 ? "bg-emerald-900 text-emerald-300 border-emerald-700" :
    score >= 45 ? "bg-amber-900 text-amber-300 border-amber-700" :
    "bg-gray-800 text-gray-400 border-gray-700";
  return (
    <span className={`inline-flex items-center justify-center w-10 h-10 rounded-full border text-sm font-bold ${color}`}>
      {score}
    </span>
  );
}

function LibriVoxBadge({ has }: { has: boolean }) {
  return has ? (
    <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 bg-red-900/40 text-red-400 border border-red-800 rounded-full">
      ✓ LibriVox
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 bg-emerald-900/30 text-emerald-400 border border-emerald-800 rounded-full">
      No LibriVox
    </span>
  );
}

function YouTubeBadge({ count, url }: { count: number | null; url: string }) {
  if (count === null) {
    return (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 text-xs px-2 py-0.5 bg-gray-800 text-blue-400 border border-gray-700 rounded-full hover:bg-gray-700 transition-colors"
      >
        Search YT ↗
      </a>
    );
  }
  const color =
    count === 0 ? "bg-emerald-900/30 text-emerald-400 border-emerald-800" :
    count < 500 ? "bg-amber-900/30 text-amber-400 border-amber-800" :
    "bg-red-900/30 text-red-400 border-red-800";
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 border rounded-full hover:opacity-80 transition-opacity ${color}`}
    >
      YT ~{count >= 1000 ? `${(count / 1000).toFixed(0)}k` : count} ↗
    </a>
  );
}

export default function BookFinderPage() {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [subject, setSubject] = useState("");
  const [limit, setLimit] = useState(20);
  const [results, setResults] = useState<BookFinderResult[] | null>(null);
  const [youtubeEnabled, setYoutubeEnabled] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSearch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ limit: String(limit) });
      if (search.trim()) params.set("search", search.trim());
      if (subject) params.set("subject", subject);
      const res = await fetch(`/api/admin/book-finder?${params}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Unknown error");
        return;
      }
      setResults(data.results);
      setYoutubeEnabled(data.youtubeEnabled);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error");
    } finally {
      setLoading(false);
    }
  }, [search, subject, limit]);

  function handleQueueBook(book: BookFinderResult) {
    // Navigate to pipeline page with gutenbergUrl pre-filled via query param
    router.push(`/admin/pipeline?gutenbergUrl=${encodeURIComponent(book.gutenbergUrl)}`);
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-serif font-bold text-gray-100 mb-1">Book Finder</h1>
        <p className="text-gray-400 text-sm">
          Discover high-opportunity books from Project Gutenberg — high downloads, no existing LibriVox recording, and low YouTube competition.
        </p>
      </div>

      {/* Search controls */}
      <div className="bg-gray-800 rounded-xl border border-gray-700 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1">
            <label htmlFor="bf-search" className="block text-sm font-medium text-gray-300 mb-1">
              Search <span className="text-gray-500 font-normal">(title, author, keyword)</span>
            </label>
            <input
              id="bf-search"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSearch()}
              placeholder="e.g. Dickens, adventure, Gothic…"
              className="w-full bg-gray-900 border border-gray-600 rounded px-4 py-2.5 text-gray-100 placeholder-gray-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus:border-blue-400 text-sm transition-colors"
            />
          </div>
          <div className="sm:w-56">
            <label htmlFor="bf-subject" className="block text-sm font-medium text-gray-300 mb-1">
              Genre / Subject
            </label>
            <select
              id="bf-subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full bg-gray-900 border border-gray-600 rounded px-4 py-2.5 text-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus:border-blue-400 text-sm transition-colors"
            >
              <option value="">All genres</option>
              {SUBJECTS.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          <div className="sm:w-28">
            <label htmlFor="bf-limit" className="block text-sm font-medium text-gray-300 mb-1">
              Results
            </label>
            <select
              id="bf-limit"
              value={limit}
              onChange={(e) => setLimit(Number(e.target.value))}
              className="w-full bg-gray-900 border border-gray-600 rounded px-4 py-2.5 text-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus:border-blue-400 text-sm transition-colors"
            >
              {[10, 20, 32].map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={handleSearch}
            disabled={loading}
            className="px-6 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:bg-blue-800 disabled:cursor-wait text-white rounded-lg text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
          >
            {loading ? "Searching…" : "Search"}
          </button>
          {!youtubeEnabled && results !== null && (
            <p className="text-xs text-amber-400">
              YouTube counts not available — add a{" "}
              <a href="/admin/settings" className="underline hover:text-amber-300">YouTube Data API v3 key</a> in Settings for richer scoring.
            </p>
          )}
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="bg-red-950 border border-red-700 rounded-lg p-4 text-red-300 text-sm">
          {error}
        </div>
      )}

      {/* Score legend */}
      {results !== null && results.length > 0 && (
        <div className="flex flex-wrap gap-3 text-xs text-gray-400">
          <span className="font-medium text-gray-300">Opportunity score:</span>
          <span className="flex items-center gap-1"><span className="inline-block w-3 h-3 rounded-full bg-emerald-700" /> 70–100 High</span>
          <span className="flex items-center gap-1"><span className="inline-block w-3 h-3 rounded-full bg-amber-700" /> 45–69 Medium</span>
          <span className="flex items-center gap-1"><span className="inline-block w-3 h-3 rounded-full bg-gray-600" /> &lt;45 Low</span>
          <span className="ml-auto text-gray-500 italic">Downloads (50%) + No LibriVox (30%) + Low YT (20%)</span>
        </div>
      )}

      {/* Results table */}
      {results !== null && results.length === 0 && !loading && (
        <div className="text-gray-400 text-sm py-8 text-center">No results found — try a different search or genre.</div>
      )}

      {results !== null && results.length > 0 && (
        <div className="space-y-3">
          {results.map((book) => (
            <div
              key={book.gutenbergId}
              className="bg-gray-800 border border-gray-700 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center gap-4"
            >
              {/* Score */}
              <div className="flex-shrink-0">
                <ScoreBadge score={book.opportunityScore} />
              </div>

              {/* Book info */}
              <div className="flex-1 min-w-0">
                <div className="flex items-start gap-2 flex-wrap">
                  <a
                    href={book.gutenbergUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-base font-semibold text-gray-100 hover:text-blue-300 transition-colors truncate"
                  >
                    {book.title}
                  </a>
                </div>
                <p className="text-sm text-gray-400 mt-0.5">{book.author}</p>
                {book.subjects.length > 0 && (
                  <p className="text-xs text-gray-500 mt-1 truncate">
                    {book.subjects.join(" · ")}
                  </p>
                )}
              </div>

              {/* Metrics */}
              <div className="flex flex-wrap items-center gap-2 sm:flex-col sm:items-end sm:gap-2">
                <span className="text-xs text-gray-500">
                  {book.downloadCount.toLocaleString()} downloads
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <LibriVoxBadge has={book.hasLibriVox} />
                  <YouTubeBadge count={book.youtubeResultCount} url={book.youtubeSearchUrl} />
                </div>
              </div>

              {/* Action */}
              <div className="flex-shrink-0">
                <button
                  type="button"
                  onClick={() => handleQueueBook(book)}
                  className="px-4 py-2 bg-blue-700 hover:bg-blue-600 text-white text-sm font-medium rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 whitespace-nowrap"
                >
                  Queue →
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
