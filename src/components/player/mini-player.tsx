"use client";

/**
 * Persistent mini-player — the single biggest UX gap vs every competitor.
 * Lives in the /app layout: whenever a track is loaded and you're not on that
 * track's full player page, a slim bar rides the bottom of the screen with
 * artwork, title, a progress hairline, and play/skip controls. Tapping the
 * text area returns to the full player.
 */

import Link from "next/link";
import { usePathname } from "next/navigation";
import { usePlayerOptional } from "@/lib/player-context";
import { Artwork } from "@/components/player/artwork";
import { Play, Pause, SkipForward, Spinner, X } from "@/components/icons";

export function MiniPlayer() {
  const player = usePlayerOptional();
  const pathname = usePathname();

  if (!player?.track) return null;
  const { track, isPlaying, isBuffering, currentTime, duration } = player;

  // Hidden on the full player page for the loaded track.
  if (pathname === track.href) return null;

  const pct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div className="fixed inset-x-0 bottom-0 z-50 pb-safe">
      <div className="mx-auto max-w-3xl px-3 pb-3">
        <div className="relative overflow-hidden rounded-xl border border-graphite bg-obsidian-surface/95 shadow-lg shadow-black/40 backdrop-blur-md">
          {/* Progress hairline */}
          <div className="absolute inset-x-0 top-0 h-0.5 bg-graphite">
            <div className="h-full bg-amber transition-[width]" style={{ width: `${pct}%` }} />
          </div>

          <div className="flex items-center gap-3 px-3 py-2.5">
            <Artwork
              src={track.imageUrl}
              title={track.bookTitle}
              className="h-11 w-11 flex-shrink-0"
              rounded="rounded-lg"
            />

            <Link href={track.href} className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium text-stone">
                {track.title}
              </div>
              <div className="truncate text-xs text-stone-mid">
                {track.bookTitle} · Ep {track.episodeNumber}
              </div>
            </Link>

            <button
              type="button"
              onClick={player.toggle}
              aria-label={isPlaying ? "Pause" : "Play"}
              className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-amber text-obsidian transition-colors hover:bg-amber-light"
            >
              {isBuffering ? <Spinner size={18} /> : isPlaying ? <Pause size={18} /> : <Play size={18} className="ml-0.5" />}
            </button>

            <button
              type="button"
              onClick={() => player.skip(30)}
              aria-label="Skip forward 30 seconds"
              className="hidden h-9 w-9 flex-shrink-0 items-center justify-center rounded-full text-stone-mid transition-colors hover:text-stone sm:flex"
            >
              <SkipForward size={20} />
            </button>

            <button
              type="button"
              onClick={player.clear}
              aria-label="Close player"
              className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-stone-deep transition-colors hover:text-stone-mid"
            >
              <X size={16} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
