"use client";

/**
 * Inline audio sample player for the landing page.
 * Fetches the first free-preview episode from /api/landing/sample and
 * renders a compact play button with the episode title. Uses a plain
 * <audio> element — no player context needed on the public landing.
 */

import { useEffect, useRef, useState } from "react";
import { Play, Pause } from "@/components/icons";

interface SampleData {
  episodeId: number;
  episodeTitle: string;
  episodeNumber: number;
  durationSeconds: number | null;
  imageUrl: string | null;
  bookTitle: string;
  bookAuthor: string;
  bookCoverImageUrl: string | null;
  audioUrl: string;
}

export function LandingSamplePlayer() {
  const [sample, setSample] = useState<SampleData | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loading, setLoading] = useState(true);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function fetchSample() {
      try {
        const res = await fetch("/api/landing/sample");
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled && data.sample) {
          setSample(data.sample);
        }
      } catch {
        // Non-fatal — landing still works without sample
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    fetchSample();
    return () => { cancelled = true; };
  }, []);

  function toggle() {
    if (!audioRef.current || !sample) return;
    if (isPlaying) {
      audioRef.current.pause();
    } else {
      audioRef.current.play().catch(() => {});
    }
  }

  if (loading || !sample) return null;

  return (
    <div className="mx-auto mt-10 flex max-w-md items-center gap-4 rounded-xl border border-graphite bg-obsidian-surface/80 px-5 py-4 backdrop-blur-sm">
      <audio
        ref={audioRef}
        src={sample.audioUrl}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => setIsPlaying(false)}
        preload="none"
      />
      <button
        type="button"
        onClick={toggle}
        aria-label={isPlaying ? "Pause sample" : "Play sample"}
        className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-full bg-amber text-obsidian transition-transform hover:scale-105"
      >
        {isPlaying ? <Pause size={20} /> : <Play size={20} className="ml-0.5" />}
      </button>
      <div className="min-w-0 flex-1 text-left">
        <p className="text-sm font-medium text-stone truncate">
          {sample.episodeTitle}
        </p>
        <p className="text-xs text-stone-mid truncate">
          {sample.bookTitle} · Ep {sample.episodeNumber}
        </p>
      </div>
      <span className="flex-shrink-0 text-xs uppercase tracking-widest text-amber/70">
        Sample
      </span>
    </div>
  );
}
