"use client";

/**
 * The focal transport: one scrubber, five controls — previous episode,
 * skip back 15, play/pause, skip forward 30, next episode.
 */

import { useRouter } from "next/navigation";
import { usePlayer } from "@/lib/player-context";
import { formatTimeClock } from "@/lib/format";
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Previous,
  Next,
  Spinner,
} from "@/components/icons";

export function Transport({ mustRead = false }: { mustRead?: boolean }) {
  const router = useRouter();
  const {
    track,
    isPlaying,
    isBuffering,
    currentTime,
    duration,
    toggle,
    seek,
    skip,
  } = usePlayer();

  const previousEpisodeId = track?.previousEpisodeId ?? null;
  const nextEpisodeId = track?.nextEpisodeId ?? null;

  // Commentary marker: commentary starts at narration end in the full mix.
  const narrationEndSec = track?.durationNarrationSecs ?? null;
  const showCommentaryMarker =
    narrationEndSec !== null && narrationEndSec > 0 && (duration || 0) > narrationEndSec;
  const markerPercent = showCommentaryMarker
    ? Math.min(100, (narrationEndSec! / (duration || 1)) * 100)
    : 0;

  function goToEpisode(episodeId: number | null) {
    if (!track || episodeId === null) return;
    router.push(`/app/library/${track.bookId}/episodes/${episodeId}`);
  }

  return (
    <div className="w-full space-y-5">
      {/* Scrubber */}
      <div className="flex items-center gap-3 text-xs text-stone-mid">
        <span className="w-11 text-right tabular-nums">
          {formatTimeClock(Math.floor(currentTime))}
        </span>
        <div className="relative flex-1">
          <input
            type="range"
            min={0}
            max={duration || 1}
            step={1}
            value={Math.min(currentTime, duration || 1)}
            onChange={(e) => seek(Number(e.target.value))}
            aria-label="Seek"
            className="h-2 w-full cursor-pointer accent-amber"
          />
          {mustRead && (
            <span
              aria-hidden
              title="Must Read episode"
              className="pointer-events-none absolute left-0 top-1/2 z-10 h-2.5 w-2.5 -translate-y-1/2 animate-pulse rounded-full bg-amber ring-2 ring-amber/30"
            />
          )}
          {showCommentaryMarker && (
            <span
              aria-hidden
              title="Commentary begins"
              className="pointer-events-none absolute top-1/2 z-10 h-3 w-0.5 -translate-y-1/2 bg-sage/70"
              style={{ left: `${markerPercent}%` }}
            />
          )}
        </div>
        <span className="w-12 text-right tabular-nums">
          −{formatTimeClock(Math.max(0, Math.floor(duration - currentTime)))}
        </span>
      </div>

      {/* Transport controls */}
      <div className="flex items-center justify-center gap-4 sm:gap-6">
        <button
          type="button"
          onClick={() => goToEpisode(previousEpisodeId)}
          disabled={previousEpisodeId === null}
          aria-label="Previous episode"
          className="flex h-12 w-12 items-center justify-center rounded-full text-stone-mid transition-colors hover:text-stone disabled:opacity-25"
        >
          <Previous size={24} />
        </button>

        <button
          type="button"
          onClick={() => skip(-15)}
          aria-label="Skip back 15 seconds"
          className="flex h-14 w-14 items-center justify-center rounded-full text-stone-mid transition-colors hover:text-stone"
        >
          <SkipBack size={38} />
        </button>

        <button
          type="button"
          onClick={toggle}
          aria-label={isBuffering ? "Buffering…" : isPlaying ? "Pause" : "Play"}
          className="flex items-center justify-center rounded-full bg-amber text-obsidian shadow-lg shadow-amber/20 transition-all hover:bg-amber-light hover:shadow-amber/30"
          style={{ height: "4.5rem", width: "4.5rem" }}
        >
          {isBuffering ? (
            <Spinner size={28} />
          ) : isPlaying ? (
            <Pause size={28} />
          ) : (
            <Play size={28} className="ml-1" />
          )}
        </button>

        <button
          type="button"
          onClick={() => skip(30)}
          aria-label="Skip forward 30 seconds"
          className="flex h-14 w-14 items-center justify-center rounded-full text-stone-mid transition-colors hover:text-stone"
        >
          <SkipForward size={38} />
        </button>

        <button
          type="button"
          onClick={() => goToEpisode(nextEpisodeId)}
          disabled={nextEpisodeId === null}
          aria-label="Next episode"
          className="flex h-12 w-12 items-center justify-center rounded-full text-stone-mid transition-colors hover:text-stone disabled:opacity-25"
        >
          <Next size={24} />
        </button>
      </div>
    </div>
  );
}
