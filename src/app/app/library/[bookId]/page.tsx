"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { formatTime } from "@/lib/format";
import { AppNav } from "@/components/app/app-nav";
import { useSession } from "@/lib/session-context";

interface EpisodeDetail {
  id: number;
  title: string;
  episodeNumber: number;
  chapterRef: string | null;
  durationSeconds: number | null;
  status: string;
  mustRead: boolean;
  mostQuotedPassages: string[];
  sceneMood: string | null;
  audioUrlFull: string | null;
  publishedAt: string | null;
  canAccess: boolean;
  progress: {
    positionSeconds: number;
    completed: boolean;
    updatedAt: string;
  } | null;
}

interface BookDetailResponse {
  book: {
    id: number;
    title: string;
    author: string;
    description: string | null;
    status: string;
    processingStage: string | null;
    totalEpisodes: number;
    isSleepRated: boolean;
  };
  episodes: EpisodeDetail[];
  tier: "free" | "pro";
}

export default function BookDetailPage() {
  const params = useParams<{ bookId: string }>();
  const router = useRouter();
  const { user, loading } = useSession();
  const [detail, setDetail] = useState<BookDetailResponse | null>(null);
  const [pageLoading, setPageLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [mustReadOnly, setMustReadOnly] = useState(false);

  useEffect(() => {
    if (!loading && !user) {
      router.push("/app/signin");
    }
  }, [loading, router, user]);

  useEffect(() => {
    if (!user || !params?.bookId) return;

    let cancelled = false;

    async function fetchDetail() {
      setPageLoading(true);
      setPageError("");

      try {
        const res = await fetch(`/api/library/${params.bookId}`);
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Failed to load book");
        }

        if (!cancelled) {
          setDetail(data);
        }
      } catch (error) {
        if (!cancelled) {
          setPageError(
            error instanceof Error ? error.message : "Failed to load book"
          );
        }
      } finally {
        if (!cancelled) {
          setPageLoading(false);
        }
      }
    }

    fetchDetail();

    return () => {
      cancelled = true;
    };
  }, [params?.bookId, user]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0F0B08] flex items-center justify-center">
        <div className="text-[#8B7D6B] text-sm animate-pulse">Loading…</div>
      </div>
    );
  }

  if (!user) return null;

  const visibleEpisodes = mustReadOnly
    ? (detail?.episodes ?? []).filter((episode) => episode.mustRead)
    : detail?.episodes ?? [];

  const featuredQuotes = (detail?.episodes ?? [])
    .flatMap((episode) =>
      episode.mostQuotedPassages.slice(0, 2).map((passage) => ({
        episodeId: episode.id,
        episodeNumber: episode.episodeNumber,
        episodeTitle: episode.title,
        passage,
      }))
    )
    .slice(0, 6);

  return (
    <div className="min-h-screen bg-[#0F0B08] text-[#F5F0E8]">
      <AppNav active="library" />
      <main className="max-w-5xl mx-auto px-6 py-12">
        <Link href="/app/library" className="text-sm text-[#8B7D6B] hover:text-[#F5F0E8] transition-colors">
          ← Back to library
        </Link>

        {pageLoading ? (
          <div className="mt-8 space-y-4 animate-pulse">
            <div className="h-10 w-2/3 bg-[#2C1810] rounded" />
            <div className="h-5 w-1/3 bg-[#2C1810] rounded" />
            <div className="h-28 bg-[#15100C] rounded" />
          </div>
        ) : pageError || !detail ? (
          <div className="mt-8 bg-[#1A1410] border border-red-400/20 rounded-lg p-8 text-center">
            <h1 className="text-2xl font-serif font-semibold mb-3">Couldn&apos;t load this book</h1>
            <p className="text-red-300 text-sm">{pageError || "Unknown error"}</p>
          </div>
        ) : (
          <>
            <header className="mt-8 mb-10">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h1 className="text-4xl font-serif font-bold">{detail.book.title}</h1>
                  <p className="text-lg text-[#8B7D6B] mt-2">{detail.book.author}</p>
                </div>
                <span className="text-xs px-3 py-1 rounded-full border border-[#2C1810] text-[#8B7D6B]">
                  {detail.book.status === "ready"
                    ? `${detail.episodes.filter((episode) => episode.audioUrlFull).length} ready episodes`
                    : detail.book.processingStage || detail.book.status}
                </span>
              </div>

              <p className="text-[#8B7D6B] leading-relaxed mt-6 max-w-3xl">
                {detail.book.description ||
                  "This title is in your library. Episode-level playback and notes are being layered in as the catalog takes shape."}
              </p>

              <div className="flex flex-wrap gap-2 mt-5">
                <span className="bg-[#2C1810] text-[#8B7D6B] text-xs px-3 py-1 rounded-full">
                  {detail.book.totalEpisodes || detail.episodes.length} total episodes
                </span>
                <span className="bg-[#2C1810] text-[#8B7D6B] text-xs px-3 py-1 rounded-full">
                  {detail.episodes.filter((episode) => episode.mustRead).length} must-read moments
                </span>
                {detail.book.isSleepRated && (
                  <span className="bg-[#C9A84C]/10 text-[#C9A84C] text-xs px-3 py-1 rounded-full border border-[#C9A84C]/20">
                    Sleep-rated
                  </span>
                )}
                {detail.tier === "free" && (
                  <span className="bg-[#2C1810] text-[#8B7D6B] text-xs px-3 py-1 rounded-full">
                    Free tier: first 3 episodes unlocked
                  </span>
                )}
              </div>
            </header>

            {featuredQuotes.length > 0 && (
              <section className="mb-8 bg-[#1A1410] border border-[#2C1810] rounded-lg p-6">
                <div className="flex items-center justify-between gap-4 mb-5">
                  <div>
                    <h2 className="text-xl font-serif font-semibold text-[#F5F0E8]">
                      Most quoted passages
                    </h2>
                    <p className="text-sm text-[#8B7D6B] mt-1">
                      Landmark lines surfaced by the pipeline for quick re-entry points.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {featuredQuotes.map((quote) => {
                    const cardUrl = `/api/quotes/card?text=${encodeURIComponent(quote.passage)}&book=${encodeURIComponent(detail.book.title)}&author=${encodeURIComponent(detail.book.author)}&episode=${encodeURIComponent(`Episode ${quote.episodeNumber}: ${quote.episodeTitle}`)}`;

                    return (
                      <div
                        key={`${quote.episodeId}-${quote.passage}`}
                        className="rounded-lg border border-[#2C1810] bg-[#15100C] px-4 py-4"
                      >
                        <Link
                          href={`/app/library/${params.bookId}/episodes/${quote.episodeId}`}
                          className="block hover:text-[#C9A84C] transition-colors"
                        >
                          <p className="text-sm leading-7 text-[#D7CCBF]">&ldquo;{quote.passage}&rdquo;</p>
                          <p className="text-xs uppercase tracking-widest text-[#8B7D6B] mt-3">
                            Episode {quote.episodeNumber}: {quote.episodeTitle}
                          </p>
                        </Link>
                        <div className="flex items-center gap-2 mt-3 pt-3 border-t border-[#2C1810]">
                          <button
                            type="button"
                            onClick={async () => {
                              const shareData = {
                                title: `"${quote.passage.slice(0, 80)}…"`,
                                text: `"${quote.passage}" — ${detail.book.title} by ${detail.book.author}`,
                                url: window.location.origin + cardUrl,
                              };
                              if (navigator.share) {
                                try {
                                  await navigator.share(shareData);
                                } catch {
                                  // user cancelled
                                }
                              } else {
                                window.open(cardUrl, "_blank");
                              }
                            }}
                            className="text-xs text-[#8B7D6B] hover:text-[#C9A84C] transition-colors"
                          >
                            Share card ↗
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const a = document.createElement("a");
                              a.href = cardUrl;
                              a.download = `strata-quote-${quote.episodeNumber}.png`;
                              a.click();
                            }}
                            className="text-xs text-[#8B7D6B] hover:text-[#C9A84C] transition-colors"
                          >
                            Download
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            <section className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-serif font-semibold text-[#F5F0E8]">Episodes</h2>
                  <p className="text-sm text-[#8B7D6B] mt-1">
                    Browse the full sequence or focus only on pivotal scenes.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setMustReadOnly((current) => !current)}
                  className={`rounded-full border px-4 py-2 text-xs uppercase tracking-widest transition-colors ${
                    mustReadOnly
                      ? "border-[#C9A84C] bg-[#C9A84C]/10 text-[#C9A84C]"
                      : "border-[#2C1810] text-[#8B7D6B] hover:text-[#F5F0E8]"
                  }`}
                >
                  {mustReadOnly ? "Showing Must Read" : "Show Must Read Only"}
                </button>
              </div>

              {detail.episodes.length === 0 ? (
                <div className="bg-[#1A1410] border border-[#2C1810] rounded-lg p-6 text-sm text-[#8B7D6B]">
                  This book doesn&apos;t have episode records yet.
                </div>
              ) : visibleEpisodes.length === 0 ? (
                <div className="bg-[#1A1410] border border-[#2C1810] rounded-lg p-6 text-sm text-[#8B7D6B]">
                  No episodes in this book are tagged as must-read yet.
                </div>
              ) : (
                visibleEpisodes.map((episode) => (
                  <article
                    key={episode.id}
                    className="bg-[#1A1410] border border-[#2C1810] rounded-lg p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center gap-3 mb-1">
                        <h2 className="text-lg font-semibold text-[#F5F0E8]">
                          Episode {episode.episodeNumber}: {episode.title}
                        </h2>
                        {episode.mustRead && (
                          <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#C9A84C]/10 text-[#C9A84C] border border-[#C9A84C]/20">
                            Must-read
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-[#8B7D6B]">
                        {episode.chapterRef || "Scene chapter details coming soon"}
                        {episode.durationSeconds
                          ? ` • ${Math.round(episode.durationSeconds / 60)} min`
                          : ""}
                        {episode.sceneMood ? ` • ${episode.sceneMood}` : ""}
                      </p>
                      {episode.progress && (
                        <p className="text-xs text-[#8B7D6B] mt-2">
                          {episode.progress.completed
                            ? "Completed"
                            : `Resume from ${formatTime(episode.progress.positionSeconds)}`}
                        </p>
                      )}
                      {episode.mostQuotedPassages.length > 0 && (
                        <p className="text-sm text-[#D7CCBF] mt-3 line-clamp-2">
                          &ldquo;{episode.mostQuotedPassages[0]}&rdquo;
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-3">
                      {episode.audioUrlFull && episode.canAccess ? (
                        <Link
                          href={`/app/library/${params.bookId}/episodes/${episode.id}`}
                          className="bg-[#C9A84C] text-[#0F0B08] text-sm font-semibold px-4 py-2 rounded hover:bg-[#A88B3A] transition-colors"
                        >
                          Play episode
                        </Link>
                      ) : episode.audioUrlFull ? (
                        <span className="text-xs text-[#8B7D6B] px-3 py-2 border border-[#2C1810] rounded">
                          Pro required
                        </span>
                      ) : (
                        <span className="text-xs text-[#8B7D6B] px-3 py-2 border border-[#2C1810] rounded">
                          Not ready yet
                        </span>
                      )}
                    </div>
                  </article>
                ))
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
