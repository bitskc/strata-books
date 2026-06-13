"use client";

import { useEffect, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession } from "@/lib/session-context";
import Link from "next/link";
import { formatTime } from "@/lib/format";
import { AppNav } from "@/components/app/app-nav";

interface LibraryBook {
  id: number;
  slug: string;
  title: string;
  author: string;
  description: string | null;
  coverImageUrl: string | null;
  status: string;
  processingStage: string | null;
  isSleepRated: boolean;
  totalEpisodes: number;
  readyEpisodes: number;
  freePreviewEpisodes: number;
  firstEpisodeTitle: string | null;
  newestEpisodeTitle: string | null;
  estimatedHours: number;
  totalDurationSeconds: number;
  progress: {
    episodeId: number;
    positionSeconds: number;
    completed: boolean;
    updatedAt: string;
  } | null;
}

function LibraryContent() {
  const { user, loading } = useSession();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [books, setBooks] = useState<LibraryBook[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState("");

  useEffect(() => {
    if (!loading && !user) {
      router.push("/app/signin");
    }
  }, [user, loading, router]);

  useEffect(() => {
    if (!user) return;

    let cancelled = false;

    async function fetchLibrary() {
      setCatalogLoading(true);
      setCatalogError("");

      try {
        const res = await fetch("/api/library");
        const data = await res.json();

        if (!res.ok) {
          throw new Error(data.error || "Failed to load library");
        }

        if (!cancelled) {
          setBooks(data.library || []);
        }
      } catch (error) {
        if (!cancelled) {
          setCatalogError(
            error instanceof Error ? error.message : "Failed to load library"
          );
        }
      } finally {
        if (!cancelled) {
          setCatalogLoading(false);
        }
      }
    }

    fetchLibrary();

    return () => {
      cancelled = true;
    };
  }, [user]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#111010] flex items-center justify-center">
        <div className="text-[#9E968C] text-sm animate-pulse">Loading…</div>
      </div>
    );
  }

  if (!user) return null;

  const showUpgradeBanner = searchParams.get("upgrade") === "1";

  return (
    <div className="min-h-screen bg-[#111010] text-[#EDE8E0]">
      <AppNav active="library" />
      <main className="max-w-5xl mx-auto px-6 py-12">
        <div className="mb-10">
          <h1 className="text-3xl font-serif font-bold text-[#EDE8E0]">
            Your Library
          </h1>
          <p className="text-[#9E968C] mt-2">
            {user.tier === "pro"
              ? "Full access — all books, all features."
              : "Free account — explore the first 3 episodes of any book."}
          </p>
        </div>

        {showUpgradeBanner && user.tier !== "pro" && (
          <div className="mb-8 bg-[#D4933A]/10 border border-[#D4933A]/30 rounded-lg px-5 py-4 flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-[#D4933A]">
                Pro unlocks chat, notes, and highlights.
              </p>
              <p className="text-sm text-[#9E968C] mt-1">
                You were redirected from a pro-only area. Upgrade from your
                account page to unlock this section.
              </p>
            </div>
            <Link
              href="/app/account"
              className="shrink-0 bg-[#D4933A] text-[#111010] text-sm font-semibold px-4 py-2 rounded hover:bg-[#F0B86A] transition-colors"
            >
              View account
            </Link>
          </div>
        )}

        {catalogLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {Array.from({ length: 4 }).map((_, index) => (
              <div
                key={index}
                className="bg-[#1C1917] border border-[#2F2B27] rounded-lg p-6 animate-pulse"
              >
                <div className="h-6 w-2/3 bg-[#2F2B27] rounded mb-4" />
                <div className="h-4 w-1/3 bg-[#2F2B27] rounded mb-6" />
                <div className="h-20 bg-[#252220] rounded mb-4" />
                <div className="h-4 w-1/2 bg-[#2F2B27] rounded" />
              </div>
            ))}
          </div>
        ) : catalogError ? (
          <div className="bg-[#1C1917] border border-red-400/20 rounded-lg p-8 text-center">
            <h2 className="text-xl font-serif font-semibold text-[#EDE8E0] mb-2">
              Couldn&apos;t load your library
            </h2>
            <p className="text-red-300 text-sm max-w-md mx-auto">{catalogError}</p>
          </div>
        ) : books.length === 0 ? (
          <div className="bg-[#1C1917] border border-[#2F2B27] rounded-lg p-8 text-center">
            <div className="text-5xl mb-4">📚</div>
            <h2 className="text-xl font-serif font-semibold text-[#EDE8E0] mb-2">
              No books yet
            </h2>
            <p className="text-[#9E968C] text-sm max-w-md mx-auto">
              {user.isAdmin
                ? "No titles have been processed yet. Use the admin pipeline to ingest your first book."
                : "We\u2019re producing the first titles now. Check back soon \u2014 they\u2019ll appear here."}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {books.map((book) => {
              const statusTone =
                book.status === "ready"
                  ? "text-green-400 bg-green-400/10 border-green-400/20"
                  : book.status === "processing"
                  ? "text-blue-400 bg-blue-400/10 border-blue-400/20"
                  : "text-[#9E968C] bg-[#2F2B27]/40 border-[#2F2B27]";

              return (
                <article
                  key={book.id}
                  className="bg-[#1C1917] border border-[#2F2B27] rounded-lg p-6"
                >
                  <div className="flex items-start justify-between gap-4 mb-5">
                    <div>
                      <h2 className="text-2xl font-serif font-semibold text-[#EDE8E0]">
                        {book.title}
                      </h2>
                      <p className="text-[#9E968C] mt-1">{book.author}</p>
                    </div>
                    <span
                      className={`shrink-0 text-xs border px-2.5 py-1 rounded-full ${statusTone}`}
                    >
                      {book.status === "ready"
                        ? "Ready"
                        : book.processingStage || book.status}
                    </span>
                  </div>

                  <p className="text-sm text-[#9E968C] leading-relaxed min-h-[4.5rem]">
                    {book.description ||
                      "This title is in your catalog and will show richer metadata once processing is complete."}
                  </p>

                  <div className="flex flex-wrap gap-2 mt-5 mb-6">
                    <span className="bg-[#2F2B27] text-[#9E968C] text-xs px-3 py-1 rounded-full">
                      {book.totalEpisodes} episodes
                    </span>
                    <span className="bg-[#2F2B27] text-[#9E968C] text-xs px-3 py-1 rounded-full">
                      {book.readyEpisodes} ready
                    </span>
                    {book.estimatedHours > 0 && (
                      <span className="bg-[#2F2B27] text-[#9E968C] text-xs px-3 py-1 rounded-full">
                        ~{book.estimatedHours} hr
                      </span>
                    )}
                    {book.isSleepRated && (
                      <span className="bg-[#D4933A]/10 text-[#D4933A] text-xs px-3 py-1 rounded-full border border-[#D4933A]/20">
                        Sleep-rated
                      </span>
                    )}
                  </div>

                  {book.progress && book.totalDurationSeconds > 0 && (
                    <div className="mt-4 mb-2">
                      <div className="h-1 bg-[#2F2B27] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#7A9E8A] rounded-full transition-all"
                          style={{
                            width: `${Math.min(100, (book.progress.positionSeconds / book.totalDurationSeconds) * 100).toFixed(1)}%`,
                          }}
                        />
                      </div>
                    </div>
                  )}

                  <div className="space-y-2 text-sm mb-6">
                    {book.progress ? (
                      <p className="text-[#EDE8E0]">
                        {book.progress.completed
                          ? "Completed"
                          : `Resume at ${formatTime(book.progress.positionSeconds)}`}
                      </p>
                    ) : book.firstEpisodeTitle ? (
                      <p className="text-[#EDE8E0]">
                        Start with: {book.firstEpisodeTitle}
                      </p>
                    ) : (
                      <p className="text-[#9E968C]">
                        Episodes will appear here after processing.
                      </p>
                    )}

                    {book.newestEpisodeTitle && (
                      <p className="text-[#9E968C]">
                        Latest ready: {book.newestEpisodeTitle}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs text-[#9E968C]">
                      {user.tier === "pro"
                        ? "All ready episodes included"
                        : `${book.freePreviewEpisodes} free preview episodes`}
                    </span>
                    <Link
                      href={`/app/library/${book.id}`}
                      className="bg-[#D4933A] text-[#111010] text-sm font-semibold px-4 py-2 rounded hover:bg-[#F0B86A] transition-colors"
                    >
                      Open book
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}

export default function LibraryPage() {
  return (
    <Suspense>
      <LibraryContent />
    </Suspense>
  );
}
