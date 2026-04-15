"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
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

            <section className="space-y-4">
              {detail.episodes.length === 0 ? (
                <div className="bg-[#1A1410] border border-[#2C1810] rounded-lg p-6 text-sm text-[#8B7D6B]">
                  This book doesn&apos;t have episode records yet.
                </div>
              ) : (
                detail.episodes.map((episode) => (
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

function formatTime(positionSeconds: number): string {
  const hours = Math.floor(positionSeconds / 3600);
  const minutes = Math.floor((positionSeconds % 3600) / 60);

  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }

  return `${minutes}m`;
}