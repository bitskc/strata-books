"use client";

/**
 * Interactive transcript — renders transcript text as clickable, time-synced
 * blocks when `transcriptCues` are available. The block matching the player's
 * `currentTime` is highlighted; clicking any block seeks to its start.
 *
 * Falls back to static `whitespace-pre-wrap` text when no cues exist (legacy
 * episodes or episodes generated before this feature).
 */

import { useRef, useEffect, useMemo } from "react";
import { usePlayer } from "@/lib/player-context";

interface TranscriptCue {
  startSec: number;
  text: string;
}

interface InteractiveTranscriptProps {
  cues: TranscriptCue[] | null;
  fallbackText: string | null;
}

export function InteractiveTranscript({ cues, fallbackText }: InteractiveTranscriptProps) {
  const player = usePlayer();
  const containerRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef<HTMLParagraphElement>(null);

  // Find the active cue index based on currentTime
  const activeIndex = useMemo(() => {
    if (!cues || cues.length === 0) return -1;
    const t = player.currentTime;
    // Binary search for the last cue whose startSec <= t
    let lo = 0, hi = cues.length - 1, result = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (cues[mid].startSec <= t) {
        result = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    return result;
  }, [cues, player.currentTime]);

  // Auto-scroll the active block into view (only when playing, to avoid
  // fighting the user's manual scroll)
  useEffect(() => {
    if (activeRef.current && player.isPlaying) {
      activeRef.current.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [activeIndex, player.isPlaying]);

  // Fallback: no cues → static text
  if (!cues || cues.length === 0) {
    return (
      <div className="whitespace-pre-wrap font-serif text-base leading-8 text-stone/90 md:text-lg md:leading-9">
        {fallbackText || "Transcript not available yet."}
      </div>
    );
  }

  return (
    <div ref={containerRef} className="space-y-1">
      {cues.map((cue, i) => (
        <p
          key={i}
          ref={i === activeIndex ? activeRef : undefined}
          data-start={cue.startSec}
          onClick={() => player.seek(cue.startSec)}
          className={`cursor-pointer rounded px-2 py-1 font-serif text-base leading-8 transition-colors md:text-lg md:leading-9 ${
            i === activeIndex
              ? "bg-amber/10 text-amber"
              : "text-stone/80 hover:text-stone hover:bg-graphite/30"
          }`}
        >
          {cue.text}
        </p>
      ))}
    </div>
  );
}
