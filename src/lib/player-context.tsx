"use client";

/**
 * Global audio player context.
 *
 * Owns the narration + atmosphere <audio> elements and all playback state, and
 * is mounted once in the /app layout — so audio KEEPS PLAYING across route
 * changes and the persistent mini-player can live on every screen. The episode
 * page is just one (full-screen) view bound to this state.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useRouter } from "next/navigation";

export interface PlayerTrack {
  episodeId: number;
  bookId: number;
  title: string;
  episodeNumber: number;
  bookTitle: string;
  bookAuthor: string;
  imageUrl: string | null;
  /** Tier-checked stream URL for the active variant. */
  audioUrl: string;
  /** Present only for Pro dual-track playback. */
  atmosphereUrl: string | null;
  /** Seconds of narration before commentary begins in the full mix. */
  durationNarrationSecs: number | null;
  /** Seconds of commentary appended after narration in the full mix. */
  durationCommentarySecs: number | null;
  nextEpisodeId: number | null;
  previousEpisodeId: number | null;
  /** Route of the full player page for this track. */
  href: string;
}

interface LoadOptions {
  startAt?: number;
  autoplay?: boolean;
}

interface PlayerContextValue {
  track: PlayerTrack | null;
  isPlaying: boolean;
  isBuffering: boolean;
  currentTime: number;
  duration: number;
  playbackRate: number;
  narrationVolume: number;
  atmosphereVolume: number;
  sleepTimerLabel: string | null;
  sleepRemainingMs: number | null;
  autoAdvance: boolean;

  load: (track: PlayerTrack, opts?: LoadOptions) => void;
  /** Swap the audio source (e.g. abridgment change) keeping position/state. */
  swapSource: (audioUrl: string, atmosphereUrl: string | null) => void;
  toggle: () => void;
  play: () => void;
  pause: () => void;
  seek: (seconds: number) => void;
  skip: (delta: number) => void;
  setRate: (rate: number) => void;
  setNarrationVolume: (v: number) => void;
  setAtmosphereVolume: (v: number) => void;
  setSleepTimer: (minutes: number | null) => void;
  setAutoAdvance: (on: boolean) => void;
  /** Stop playback and clear the current track (mini-player disappears). */
  clear: () => void;
}

const PlayerContext = createContext<PlayerContextValue | null>(null);

export function usePlayer(): PlayerContextValue {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error("usePlayer must be used inside <PlayerProvider>");
  return ctx;
}

/** Same hook but tolerant of missing provider (for shared components). */
export function usePlayerOptional(): PlayerContextValue | null {
  return useContext(PlayerContext);
}

const SYNC_MIN_DELTA_SECONDS = 15;

export function PlayerProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const atmosphereRef = useRef<HTMLAudioElement | null>(null);

  const [track, setTrack] = useState<PlayerTrack | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRateState] = useState(1);
  const [narrationVolume, setNarrationVolumeState] = useState(1.0);
  const [atmosphereVolume, setAtmosphereVolumeState] = useState(0.15);
  const [sleepTimerLabel, setSleepTimerLabel] = useState<string | null>(null);
  const [sleepDeadline, setSleepDeadline] = useState<number | null>(null);
  const [sleepRemainingMs, setSleepRemainingMs] = useState<number | null>(null);
  const [autoAdvance, setAutoAdvance] = useState(false);

  // Refs mirroring state for use inside event handlers without stale closures.
  const trackRef = useRef<PlayerTrack | null>(null);
  const rateRef = useRef(1);
  const sleepTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sleepLabelRef = useRef<string | null>(null);
  const autoAdvanceRef = useRef(false);
  const lastSyncedRef = useRef(0);
  const pendingSeekRef = useRef<number | null>(null);
  const pendingAutoplayRef = useRef(false);

  useEffect(() => { trackRef.current = track; }, [track]);
  useEffect(() => { sleepLabelRef.current = sleepTimerLabel; }, [sleepTimerLabel]);
  useEffect(() => { autoAdvanceRef.current = autoAdvance; }, [autoAdvance]);

  /* ── Progress sync ─────────────────────────────────────────────────── */

  const syncProgress = useCallback((completed = false, sleepPosition?: number | null) => {
    const audio = audioRef.current;
    const t = trackRef.current;
    if (!audio || !t) return;
    const positionSeconds = Math.round(audio.currentTime);
    if (
      !completed &&
      sleepPosition === undefined &&
      Math.abs(positionSeconds - lastSyncedRef.current) < SYNC_MIN_DELTA_SECONDS
    ) {
      return;
    }
    lastSyncedRef.current = positionSeconds;
    void fetch("/api/progress", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        bookId: t.bookId,
        episodeId: t.episodeId,
        positionSeconds,
        completed,
        ...(sleepPosition !== undefined ? { sleepPosition } : {}),
      }),
    });
  }, []);

  /* ── Core element wiring ───────────────────────────────────────────── */

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onPlay = () => setIsPlaying(true);
    const onPause = () => {
      setIsPlaying(false);
      setIsBuffering(false);
      syncProgress(false);
    };
    const onEnded = () => {
      setIsPlaying(false);
      setIsBuffering(false);
      syncProgress(true);
      // "End of episode" sleep timer → bookmark the sleep position.
      if (sleepLabelRef.current === "End of episode") {
        syncProgress(true, Math.round(audio.currentTime));
        setSleepTimerLabel(null);
      } else if (autoAdvanceRef.current && trackRef.current?.nextEpisodeId) {
        const t = trackRef.current;
        router.push(`/app/library/${t.bookId}/episodes/${t.nextEpisodeId}`);
      }
    };
    const onTimeUpdate = () => {
      setCurrentTime(audio.currentTime);
      if (Math.abs(audio.currentTime - lastSyncedRef.current) >= 30) {
        syncProgress(false);
      }
    };
    const onDuration = () => setDuration(audio.duration || 0);
    const onWaiting = () => setIsBuffering(true);
    const onReady = () => setIsBuffering(false);

    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("timeupdate", onTimeUpdate);
    audio.addEventListener("durationchange", onDuration);
    audio.addEventListener("loadedmetadata", onDuration);
    audio.addEventListener("waiting", onWaiting);
    audio.addEventListener("canplay", onReady);
    audio.addEventListener("playing", onReady);
    return () => {
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("durationchange", onDuration);
      audio.removeEventListener("loadedmetadata", onDuration);
      audio.removeEventListener("waiting", onWaiting);
      audio.removeEventListener("canplay", onReady);
      audio.removeEventListener("playing", onReady);
    };
  }, [router, syncProgress]);

  // Atmosphere follows narration (dual-track).
  useEffect(() => {
    const narration = audioRef.current;
    const atmosphere = atmosphereRef.current;
    if (!narration || !atmosphere) return;

    const hasAtmosphere = () => Boolean(trackRef.current?.atmosphereUrl);
    const onPlay = () => {
      if (!hasAtmosphere()) return;
      atmosphere.currentTime = narration.currentTime;
      void atmosphere.play().catch(() => {});
    };
    const onPauseOrEnd = () => atmosphere.pause();
    const onSeeked = () => {
      if (hasAtmosphere()) atmosphere.currentTime = narration.currentTime;
    };

    narration.addEventListener("play", onPlay);
    narration.addEventListener("pause", onPauseOrEnd);
    narration.addEventListener("ended", onPauseOrEnd);
    narration.addEventListener("seeked", onSeeked);
    return () => {
      narration.removeEventListener("play", onPlay);
      narration.removeEventListener("pause", onPauseOrEnd);
      narration.removeEventListener("ended", onPauseOrEnd);
      narration.removeEventListener("seeked", onSeeked);
    };
  }, []);

  // Volumes.
  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = narrationVolume;
  }, [narrationVolume]);
  useEffect(() => {
    if (atmosphereRef.current) atmosphereRef.current.volume = atmosphereVolume;
  }, [atmosphereVolume]);

  /* ── Media Session (lock screen / notification) ────────────────────── */

  useEffect(() => {
    if (!track || !("mediaSession" in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: `Ep ${track.episodeNumber}: ${track.title}`,
      artist: track.bookAuthor,
      album: track.bookTitle,
      artwork: track.imageUrl
        ? [{ src: track.imageUrl, sizes: "512x512", type: "image/png" }]
        : [],
    });

    const a = () => audioRef.current;
    const handlers: Array<[MediaSessionAction, MediaSessionActionHandler]> = [
      ["play", () => { void a()?.play(); }],
      ["pause", () => { a()?.pause(); }],
      ["seekbackward", () => { const el = a(); if (el) el.currentTime = Math.max(0, el.currentTime - 15); }],
      ["seekforward", () => { const el = a(); if (el) el.currentTime = Math.min(el.duration || 0, el.currentTime + 30); }],
      ["previoustrack", () => { const t = trackRef.current; if (t?.previousEpisodeId) router.push(`/app/library/${t.bookId}/episodes/${t.previousEpisodeId}`); }],
      ["nexttrack", () => { const t = trackRef.current; if (t?.nextEpisodeId) router.push(`/app/library/${t.bookId}/episodes/${t.nextEpisodeId}`); }],
    ];
    for (const [action, handler] of handlers) {
      try { navigator.mediaSession.setActionHandler(action, handler); } catch { /* unsupported */ }
    }
    return () => {
      for (const [action] of handlers) {
        try { navigator.mediaSession.setActionHandler(action, null); } catch { /* ignore */ }
      }
    };
  }, [track, router]);

  useEffect(() => {
    if (!("mediaSession" in navigator) || !duration) return;
    try {
      navigator.mediaSession.setPositionState({
        duration,
        playbackRate,
        position: Math.min(currentTime, duration),
      });
    } catch { /* ignore */ }
  }, [currentTime, duration, playbackRate]);

  /* ── Sleep timer ───────────────────────────────────────────────────── */

  useEffect(() => {
    if (sleepDeadline === null) {
      setSleepRemainingMs(null);
      return;
    }
    const tick = () => setSleepRemainingMs(Math.max(0, sleepDeadline - Date.now()));
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [sleepDeadline]);

  const setSleepTimer = useCallback((minutes: number | null) => {
    if (sleepTimerRef.current) clearTimeout(sleepTimerRef.current);
    sleepTimerRef.current = null;

    if (minutes === null) {
      setSleepTimerLabel(null);
      setSleepDeadline(null);
      return;
    }
    if (minutes === 0) {
      setSleepTimerLabel("End of episode");
      setSleepDeadline(null);
      return;
    }
    const ms = minutes * 60 * 1000;
    sleepTimerRef.current = setTimeout(() => {
      const audio = audioRef.current;
      if (audio && !audio.paused) audio.pause();
      const pos = Math.round(audio?.currentTime ?? 0);
      if (pos > 0) syncProgress(false, pos);
      setSleepTimerLabel(null);
      setSleepDeadline(null);
    }, ms);
    setSleepDeadline(Date.now() + ms);
    setSleepTimerLabel(`${minutes}m`);
  }, [syncProgress]);

  useEffect(() => () => {
    if (sleepTimerRef.current) clearTimeout(sleepTimerRef.current);
  }, []);

  /* ── Public API ────────────────────────────────────────────────────── */

  const applyPendingOnLoad = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (pendingSeekRef.current !== null && pendingSeekRef.current > 0) {
      audio.currentTime = pendingSeekRef.current;
    }
    pendingSeekRef.current = null;
    // load() resets playbackRate — restore.
    if (rateRef.current !== 1) {
      audio.playbackRate = rateRef.current;
      if (atmosphereRef.current) atmosphereRef.current.playbackRate = rateRef.current;
    }
    if (pendingAutoplayRef.current) {
      pendingAutoplayRef.current = false;
      void audio.play().catch(() => {});
    }
  }, []);

  const load = useCallback((next: PlayerTrack, opts?: LoadOptions) => {
    const audio = audioRef.current;
    const atmosphere = atmosphereRef.current;
    if (!audio) return;

    const sameTrack =
      trackRef.current?.episodeId === next.episodeId &&
      trackRef.current?.audioUrl === next.audioUrl;
    setTrack(next);
    if (sameTrack) {
      if (opts?.autoplay && audio.paused) void audio.play().catch(() => {});
      return;
    }

    lastSyncedRef.current = opts?.startAt ?? 0;
    pendingSeekRef.current = opts?.startAt ?? null;
    pendingAutoplayRef.current = opts?.autoplay ?? false;
    setCurrentTime(opts?.startAt ?? 0);
    setDuration(0);

    audio.src = next.audioUrl;
    audio.load();
    audio.addEventListener("loadedmetadata", applyPendingOnLoad, { once: true });

    if (atmosphere) {
      atmosphere.pause();
      if (next.atmosphereUrl) {
        atmosphere.src = next.atmosphereUrl;
        atmosphere.load();
      } else {
        atmosphere.removeAttribute("src");
      }
    }
  }, [applyPendingOnLoad]);

  const swapSource = useCallback((audioUrl: string, atmosphereUrl: string | null) => {
    const audio = audioRef.current;
    const t = trackRef.current;
    if (!audio || !t) return;
    if (t.audioUrl === audioUrl) return;

    const wasPlaying = !audio.paused && !audio.ended;
    pendingSeekRef.current = audio.currentTime;
    pendingAutoplayRef.current = wasPlaying;

    setTrack({ ...t, audioUrl, atmosphereUrl });
    audio.src = audioUrl;
    audio.load();
    audio.addEventListener("loadedmetadata", applyPendingOnLoad, { once: true });

    const atmosphere = atmosphereRef.current;
    if (atmosphere) {
      atmosphere.pause();
      if (atmosphereUrl) {
        atmosphere.src = atmosphereUrl;
        atmosphere.load();
      } else {
        atmosphere.removeAttribute("src");
      }
    }
  }, [applyPendingOnLoad]);

  const play = useCallback(() => { void audioRef.current?.play().catch(() => {}); }, []);
  const pause = useCallback(() => { audioRef.current?.pause(); }, []);
  const toggle = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) void audio.play().catch(() => {});
    else audio.pause();
  }, []);

  const seek = useCallback((seconds: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = Math.max(0, Math.min(audio.duration || 0, seconds));
    setCurrentTime(audio.currentTime);
  }, []);

  const skip = useCallback((delta: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = Math.max(0, Math.min(audio.duration || 0, audio.currentTime + delta));
  }, []);

  const setRate = useCallback((rate: number) => {
    const clamped = Math.round(Math.max(0.5, Math.min(3.0, rate)) * 10) / 10;
    rateRef.current = clamped;
    setPlaybackRateState(clamped);
    if (audioRef.current) audioRef.current.playbackRate = clamped;
    if (atmosphereRef.current) atmosphereRef.current.playbackRate = clamped;
  }, []);

  const clear = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.removeAttribute("src");
    }
    const atmosphere = atmosphereRef.current;
    if (atmosphere) {
      atmosphere.pause();
      atmosphere.removeAttribute("src");
    }
    setTrack(null);
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setSleepTimer(null);
  }, [setSleepTimer]);

  const value = useMemo<PlayerContextValue>(
    () => ({
      track,
      isPlaying,
      isBuffering,
      currentTime,
      duration,
      playbackRate,
      narrationVolume,
      atmosphereVolume,
      sleepTimerLabel,
      sleepRemainingMs,
      autoAdvance,
      load,
      swapSource,
      toggle,
      play,
      pause,
      seek,
      skip,
      setRate,
      setNarrationVolume: setNarrationVolumeState,
      setAtmosphereVolume: setAtmosphereVolumeState,
      setSleepTimer,
      setAutoAdvance,
      clear,
    }),
    [
      track, isPlaying, isBuffering, currentTime, duration, playbackRate,
      narrationVolume, atmosphereVolume, sleepTimerLabel, sleepRemainingMs,
      autoAdvance, load, swapSource, toggle, play, pause, seek, skip, setRate,
      setSleepTimer, clear,
    ]
  );

  return (
    <PlayerContext.Provider value={value}>
      {children}
      {/* The single pair of audio elements for the whole app. */}
      <audio ref={audioRef} preload="metadata" className="hidden" />
      <audio ref={atmosphereRef} preload="metadata" loop className="hidden" />
    </PlayerContext.Provider>
  );
}
