"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { useSession } from "@/lib/session-context";
import Link from "next/link";
import { AppNav } from "@/components/app/app-nav";

interface Episode {
  id: number;
  slug: string;
  title: string;
  episodeNumber: number;
  chapterRef: string | null;
  durationSeconds: number | null;
  sceneMood: string | null;
  mustRead: boolean;
  segmentType: string | null;
  status: string;
}

interface Book {
  id: number;
  slug: string;
  title: string;
  author: string;
  description: string | null;
  coverImageUrl: string | null;
  totalEpisodes: number;
  isSleepRated: boolean;
}

const MOOD_EMOJI: Record<string, string> = {
  tense: "⚡",
  reflective: "🌊",
  joyful: "✨",
  tragic: "🌑",
  mysterious: "🌫️",
  comedic: "😄",
  philosophical: "🧠",
  dramatic: "🎭",
};

function formatDuration(secs: number | null): string {
  if (!secs) return "";
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export default function BookPage() {
  const { slug } = useParams<{ slug: string }>();
  const { user, loading } = useSession();
  const router = useRouter();
  const [book, setBook] = useState<Book | null>(null);
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  const [pageLoading, setPageLoading] = useState(true);

  useEffect(() => {
    if (!loading && !user) router.push("/app/signin");
  }, [user, loading, router]);

  const fetchBook = useCallback(async () => {
    try {
      const res = await fetch(`/api/books/${slug}`);
      if (!res.ok) { router.push("/app/library"); return; }
      const data = await res.json();
      setBook(data.book);
      setEpisodes(data.episodes || []);
    } finally {
      setPageLoading(false);
    }
  }, [slug, router]);

  useEffect(() => {
    if (user && slug) fetchBook();
  }, [user, slug, fetchBook]);

  if (loading || pageLoading) {
    return (
      <div className="min-h-screen bg-[#111010] flex items-center justify-center">
        <div className="text-[#9E968C] text-sm animate-pulse">Loading…</div>
      </div>
    );
  }

  if (!user || !book) return null;

  const isPro = user.tier === "pro";
  const freeEpisodeLimit = 3;

  return (
    <div className="min-h-screen bg-[#111010] text-[#EDE8E0]">
      <AppNav active="library" />

      {/* Book header */}
      <div className="bg-[#1C1917] border-b border-[#2F2B27]">
        <div className="max-w-4xl mx-auto px-6 py-10 flex flex-col md:flex-row gap-8 items-start">
          <div className="w-32 h-44 flex-shrink-0 bg-[#2F2B27] rounded border border-[#D4933A]/20 flex items-center justify-center">
            {book.coverImageUrl ? (
              <img src={book.coverImageUrl} alt={book.title} className="w-full h-full object-cover rounded" />
            ) : (
              <div className="text-center p-3">
                <p className="text-[#D4933A] font-serif text-xs font-bold leading-tight">{book.title}</p>
              </div>
            )}
          </div>
          <div className="flex-1">
            <div className="text-xs text-[#9E968C] uppercase tracking-widest mb-2">
              {book.isSleepRated ? "Sleep Mode Available · " : ""}Audiobook
            </div>
            <h1 className="text-3xl font-serif font-bold text-[#EDE8E0] mb-2">{book.title}</h1>
            <p className="text-[#9E968C] mb-4">{book.author}</p>
            {book.description && (
              <p className="text-[#9E968C] text-sm leading-relaxed mb-4 max-w-2xl">{book.description}</p>
            )}
            <div className="flex flex-wrap gap-2">
              <span className="bg-[#2F2B27] text-[#9E968C] text-xs px-3 py-1 rounded-full">
                {book.totalEpisodes} episodes
              </span>
              {!isPro && (
                <span className="bg-[#D4933A]/10 text-[#D4933A] text-xs px-3 py-1 rounded-full">
                  {freeEpisodeLimit} free episodes
                </span>
              )}
              {isPro && (
                <span className="bg-[#D4933A]/10 text-[#D4933A] text-xs px-3 py-1 rounded-full">
                  Pro — full access
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Episode list */}
      <main className="max-w-4xl mx-auto px-6 py-8">
        <h2 className="text-xs font-medium uppercase tracking-widest text-[#9E968C] mb-6">
          Episodes — {episodes.filter(e => e.status === "ready").length} ready
        </h2>

        <div className="space-y-2">
          {episodes.map((ep, idx) => {
            const isLocked = !isPro && idx >= freeEpisodeLimit;
            const isReady = ep.status === "ready";

            return (
              <EpisodeRow
                key={ep.id}
                episode={ep}
                bookSlug={book.slug}
                isLocked={isLocked}
                isReady={isReady}
                index={idx}
              />
            );
          })}
        </div>

        {!isPro && episodes.length > freeEpisodeLimit && (
          <div className="mt-8 bg-[#1C1917] border border-[#D4933A]/20 rounded-lg p-6 text-center">
            <p className="text-[#EDE8E0] font-semibold mb-2">
              Unlock all {episodes.length} episodes
            </p>
            <p className="text-[#9E968C] text-sm mb-4">
              Upgrade to Pro for full library access, dual-track atmospheres, AI Chat, and more.
            </p>
            <Link
              href="/app/account"
              className="inline-block bg-[#D4933A] text-[#111010] font-semibold px-6 py-3 rounded hover:bg-[#F0B86A] transition-colors text-sm"
            >
              Upgrade to Pro
            </Link>
          </div>
        )}
      </main>
    </div>
  );
}

function EpisodeRow({
  episode,
  bookSlug,
  isLocked,
  isReady,
  index,
}: {
  episode: Episode;
  bookSlug: string;
  isLocked: boolean;
  isReady: boolean;
  index: number;
}) {
  const content = (
    <div
      className={`flex items-center gap-4 p-4 rounded-lg border transition-colors ${
        isLocked
          ? "border-[#2F2B27] bg-[#1C1917] opacity-60 cursor-not-allowed"
          : isReady
          ? "border-[#2F2B27] bg-[#1C1917] hover:border-[#D4933A]/40 cursor-pointer"
          : "border-[#2F2B27] bg-[#1C1917] opacity-40 cursor-default"
      }`}
    >
      <div className="flex-shrink-0 w-8 h-8 rounded-full bg-[#2F2B27] flex items-center justify-center text-xs font-medium text-[#9E968C]">
        {isLocked ? "🔒" : index + 1}
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-0.5">
          <span className="text-[#EDE8E0] font-medium text-sm truncate">
            {episode.title}
          </span>
          {episode.mustRead && (
            <span className="flex-shrink-0 bg-[#D4933A]/20 text-[#D4933A] text-xs px-2 py-0.5 rounded-full font-medium">
              Must Read
            </span>
          )}
          {!isReady && !isLocked && (
            <span className="flex-shrink-0 text-xs text-[#9E968C]">
              ({episode.status})
            </span>
          )}
        </div>
        <div className="flex items-center gap-3 text-xs text-[#9E968C]">
          {episode.chapterRef && <span>{episode.chapterRef}</span>}
          {episode.sceneMood && (
            <span>{MOOD_EMOJI[episode.sceneMood] || ""} {episode.sceneMood}</span>
          )}
        </div>
      </div>

      <div className="flex-shrink-0 flex items-center gap-3">
        {episode.durationSeconds && (
          <span className="text-xs text-[#9E968C]">
            {formatDuration(episode.durationSeconds)}
          </span>
        )}
        {isReady && !isLocked && (
          <span className="text-xs text-[#D4933A]">▶ Play</span>
        )}
      </div>
    </div>
  );

  if (isLocked || !isReady) return content;

  return (
    <Link href={`/app/listen/${bookSlug}/${episode.slug}`}>
      {content}
    </Link>
  );
}
