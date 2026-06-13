"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { formatTimeClock as formatTime } from "@/lib/format";
import { AppNav } from "@/components/app/app-nav";
import { useSession } from "@/lib/session-context";

interface HighlightRow {
  id: number;
  bookId: number;
  episodeId: number;
  positionSeconds: number;
  textSnippet: string;
  annotation: string | null;
  createdAt: string;
  updatedAt: string;
  bookTitle: string;
  episodeTitle: string;
  episodeNumber: number;
}

export default function HighlightsPage() {
  const { user, loading } = useSession();
  const router = useRouter();
  const [items, setItems] = useState<HighlightRow[]>([]);
  const [pageLoading, setPageLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [deletingId, setDeletingId] = useState<number | null>(null);

  useEffect(() => {
    if (!loading && !user) {
      router.push("/app/signin");
      return;
    }

    if (!loading && user && user.tier !== "pro") {
      router.push("/app/library?upgrade=1");
    }
  }, [loading, router, user]);

  useEffect(() => {
    if (!user || user.tier !== "pro") return;

    let cancelled = false;

    async function fetchHighlights() {
      setPageLoading(true);
      setPageError("");

      try {
        const res = await fetch("/api/highlights");
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Failed to load highlights");
        }

        if (!cancelled) {
          setItems(data.highlights || []);
        }
      } catch (error) {
        if (!cancelled) {
          setPageError(
            error instanceof Error ? error.message : "Failed to load highlights"
          );
        }
      } finally {
        if (!cancelled) {
          setPageLoading(false);
        }
      }
    }

    fetchHighlights();

    return () => {
      cancelled = true;
    };
  }, [user]);

  async function deleteHighlight(id: number) {
    setDeletingId(id);
    try {
      const res = await fetch(`/api/highlights/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to delete");
      }
      setItems((prev) => prev.filter((h) => h.id !== id));
    } catch (error) {
      alert(error instanceof Error ? error.message : "Failed to delete highlight");
    } finally {
      setDeletingId(null);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0F0B08] flex items-center justify-center">
        <div className="text-[#8B7D6B] text-sm animate-pulse">Loading...</div>
      </div>
    );
  }

  if (!user || user.tier !== "pro") return null;

  return (
    <div className="min-h-screen bg-[#0F0B08] text-[#F5F0E8]">
      <AppNav active="highlights" />
      <main className="max-w-4xl mx-auto px-6 py-12">
        <header className="mb-10 flex items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-serif font-bold">Highlights</h1>
            <p className="text-[#8B7D6B] mt-2">
              Collect lines worth returning to, without losing your place.
            </p>
          </div>
          {!pageLoading && items.length > 0 && (
            <div className="flex gap-2 shrink-0">
              <a
                href="/api/highlights/export?format=markdown"
                download
                className="rounded-lg border border-[#2C1810] bg-[#15100C] px-3 py-2 text-xs text-[#8B7D6B] hover:border-[#8B7D6B] hover:text-[#F5F0E8] transition-colors"
              >
                Export .md
              </a>
              <a
                href="/api/highlights/export?format=pdf"
                download
                className="rounded-lg border border-[#2C1810] bg-[#15100C] px-3 py-2 text-xs text-[#8B7D6B] hover:border-[#8B7D6B] hover:text-[#F5F0E8] transition-colors"
              >
                Export PDF
              </a>
            </div>
          )}
        </header>

        {pageError && (
          <div className="mb-6 bg-red-400/10 border border-red-400/20 rounded-lg px-4 py-3 text-sm text-red-300">
            {pageError}
          </div>
        )}

        {pageLoading ? (
          <div className="space-y-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <div
                key={index}
                className="bg-[#1A1410] border border-[#2C1810] rounded-lg p-5 animate-pulse"
              >
                <div className="h-5 w-1/3 bg-[#2C1810] rounded mb-3" />
                <div className="h-16 bg-[#15100C] rounded" />
              </div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="bg-[#1A1410] border border-[#2C1810] rounded-lg p-8 text-center">
            <h2 className="text-xl font-serif font-semibold mb-2">No highlights yet</h2>
            <p className="text-sm text-[#8B7D6B] max-w-md mx-auto">
              Capture highlights from any episode player to build your personal digest.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {items.map((highlight) => (
              <article
                key={highlight.id}
                className="bg-[#1A1410] border border-[#2C1810] rounded-lg p-5"
              >
                <div className="flex items-start justify-between gap-4 mb-3">
                  <div>
                    <p className="text-sm font-semibold text-[#F5F0E8]">{highlight.bookTitle}</p>
                    <p className="text-sm text-[#8B7D6B]">
                      Episode {highlight.episodeNumber}: {highlight.episodeTitle}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <Link
                      href={`/app/library/${highlight.bookId}/episodes/${highlight.episodeId}`}
                      className="text-sm text-[#C9A84C] hover:underline"
                    >
                      Jump to moment
                    </Link>
                    <button
                      type="button"
                      onClick={() => { void deleteHighlight(highlight.id); }}
                      disabled={deletingId === highlight.id}
                      aria-label="Delete highlight"
                      className="text-xs text-[#8B7D6B] hover:text-red-400 transition-colors disabled:opacity-40"
                    >
                      {deletingId === highlight.id ? "…" : "Delete"}
                    </button>
                  </div>
                </div>

                <p className="text-xs uppercase tracking-widest text-[#8B7D6B] mb-2">
                  {formatTime(highlight.positionSeconds)}
                </p>

                <blockquote className="border-l-2 border-[#C9A84C]/40 pl-4 text-sm italic text-[#D7CCBF] whitespace-pre-wrap mb-3">
                  {highlight.textSnippet}
                </blockquote>

                {highlight.annotation && (
                  <p className="text-sm leading-7 text-[#B8AB9A] whitespace-pre-wrap">
                    {highlight.annotation}
                  </p>
                )}
              </article>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

