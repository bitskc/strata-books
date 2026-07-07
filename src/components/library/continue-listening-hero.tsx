"use client";

/**
 * "Today's episode" hero card for the library page.
 * Shows the most-recent in-progress episode with artwork, title, and a
 * "Continue · Ep N — 12 min left" CTA. Only renders when there is an
 * in-progress episode.
 */

import Link from "next/link";
import { Artwork } from "@/components/player/artwork";
import { Play } from "@/components/icons";
import { formatTime } from "@/lib/format";

export interface ContinueListeningHeroProps {
  data: {
    bookId: number;
    bookTitle: string;
    bookCoverImageUrl: string | null;
    episodeId: number;
    episodeNumber: number;
    episodeTitle: string;
    episodeImageUrl: string | null;
    positionSeconds: number;
    durationSeconds: number | null;
  } | null;
}

export function ContinueListeningHero({ data }: ContinueListeningHeroProps) {
  if (!data) return null;

  const remainingSecs = data.durationSeconds
    ? Math.max(0, data.durationSeconds - data.positionSeconds)
    : null;

  const href = `/app/library/${data.bookId}/episodes/${data.episodeId}`;

  return (
    <Link
      href={href}
      className="group block mb-10 rounded-xl border border-graphite bg-obsidian-surface overflow-hidden transition-colors hover:border-amber/40"
    >
      <div className="flex items-center gap-5 p-5 md:p-6">
        <Artwork
          src={data.episodeImageUrl ?? data.bookCoverImageUrl}
          title={data.episodeTitle}
          className="h-20 w-20 flex-shrink-0 md:h-24 md:w-24"
          rounded="rounded-lg"
        />

        <div className="min-w-0 flex-1">
          <p className="text-xs uppercase tracking-widest text-amber mb-1">
            Continue listening
          </p>
          <h2 className="text-xl md:text-2xl font-serif font-semibold text-stone truncate">
            {data.episodeTitle}
          </h2>
          <p className="text-sm text-stone-mid mt-1 truncate">
            {data.bookTitle} · Ep {data.episodeNumber}
            {remainingSecs !== null && ` — ${formatTime(remainingSecs)} left`}
          </p>

          {data.durationSeconds && data.durationSeconds > 0 && (
            <div className="mt-3 h-1 bg-graphite rounded-full overflow-hidden max-w-xs">
              <div
                className="h-full bg-amber rounded-full transition-all"
                style={{
                  width: `${Math.min(100, (data.positionSeconds / data.durationSeconds) * 100).toFixed(1)}%`,
                }}
              />
            </div>
          )}
        </div>

        <div className="flex-shrink-0 flex h-12 w-12 items-center justify-center rounded-full bg-amber text-obsidian transition-transform group-hover:scale-105">
          <Play size={20} className="ml-0.5" />
        </div>
      </div>
    </Link>
  );
}
