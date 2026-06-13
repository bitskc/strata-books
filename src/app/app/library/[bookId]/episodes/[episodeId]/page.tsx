"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { formatTime, formatTimeClock } from "@/lib/format";
import { AppNav } from "@/components/app/app-nav";
import { useSession } from "@/lib/session-context";
import {
  VOICE_OPTIONS,
  getVoiceByKey,
  DEFAULT_PREFERRED_VOICE,
  type PreferredVoice,
} from "@/lib/voice-options";

interface EpisodeResponse {
  episode: {
    id: number;
    bookId: number;
    title: string;
    episodeNumber: number;
    chapterRef: string | null;
    durationSeconds: number | null;
    audioUrlFull: string | null;
    audioUrlNarration: string | null;
    audioUrlAtmosphere: string | null;
    audioUrlStandard: string | null;
    audioUrlEssentials: string | null;
    audioUrlHighlights: string | null;
    transcript: string | null;
    transcriptStandard: string | null;
    transcriptEssentials: string | null;
    transcriptHighlights: string | null;
    commentary: string | null;
    status: string;
    sceneMood: string | null;
    mustRead: boolean;
    mostQuotedPassages: string[];
    bookTitle: string;
    bookAuthor: string;
  };
  progress: {
    positionSeconds: number;
    completed: boolean;
    sleepPosition: number | null;
    updatedAt: string;
  } | null;
  navigation: {
    previousEpisodeId: number | null;
    nextEpisodeId: number | null;
  };
  tier: "free" | "pro";
}

type PlaybackMode = "full" | "standard" | "essentials" | "highlights";

const PLAYBACK_MODES: Array<{
  key: PlaybackMode;
  label: string;
  description: string;
}> = [
  {
    key: "full",
    label: "Full",
    description: "Complete text with the full pacing of the episode.",
  },
  {
    key: "standard",
    label: "Standard",
    description: "Minor trims for pace while keeping the full arc intact.",
  },
  {
    key: "essentials",
    label: "Essentials",
    description: "Core narrative and main philosophical turns only.",
  },
  {
    key: "highlights",
    label: "Highlights",
    description: "Landmark passages and most quotable moments only.",
  },
];

export default function EpisodePlayerPage() {
  const params = useParams<{ bookId: string; episodeId: string }>();
  const router = useRouter();
  const { user, loading, refresh } = useSession();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const atmosphereRef = useRef<HTMLAudioElement | null>(null);
  const lastSyncedPositionRef = useRef(0);
  const initialSeekAppliedRef = useRef(false);

  const [data, setData] = useState<EpisodeResponse | null>(null);
  const [pageLoading, setPageLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [playbackMode, setPlaybackMode] = useState<PlaybackMode>("full");
  const [playbackMessage, setPlaybackMessage] = useState("");
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [narrationVolume, setNarrationVolume] = useState(1.0);
  const [atmosphereVolume, setAtmosphereVolume] = useState(0.15);
  const [sleepTimerLabel, setSleepTimerLabel] = useState<string | null>(null);
  const sleepTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isFocusMode, setIsFocusMode] = useState(false);
  const [isSleepMode, setIsSleepMode] = useState(false);
  const [sleepScreenActive, setSleepScreenActive] = useState(false);
  const [showSleepPrompt, setShowSleepPrompt] = useState(false);
  const sleepScreenTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevPlaybackRateRef = useRef(1);
  // Mirrors playbackRate state so effects/callbacks can read it without stale closures
  const playbackRateRef = useRef(1);
  const [isBuffering, setIsBuffering] = useState(false);
  const [noteText, setNoteText] = useState("");
  const [notesMessage, setNotesMessage] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const [highlightText, setHighlightText] = useState("");
  const [highlightAnnotation, setHighlightAnnotation] = useState("");
  const [highlightMessage, setHighlightMessage] = useState("");
  const [savingHighlight, setSavingHighlight] = useState(false);
  const [quickHighlightMessage, setQuickHighlightMessage] = useState("");
  const [savingQuickHighlight, setSavingQuickHighlight] = useState(false);
  const [selectedVoice, setSelectedVoice] = useState<PreferredVoice>(DEFAULT_PREFERRED_VOICE);
  const [showVoicePicker, setShowVoicePicker] = useState(false);
  const [voiceSaving, setVoiceSaving] = useState(false);
  const [voiceMessage, setVoiceMessage] = useState("");
  const [sleepDeadline, setSleepDeadline] = useState<number | null>(null);
  const [sleepRemainingMs, setSleepRemainingMs] = useState<number | null>(null);

  useEffect(() => {
    if (!loading && !user) {
      router.push("/app/signin");
    }
  }, [loading, router, user]);

  useEffect(() => {
    if (!user || !params?.episodeId) return;

    let cancelled = false;

    async function fetchEpisode() {
      setPageLoading(true);
      setPageError("");

      try {
        const res = await fetch(`/api/episodes/${params.episodeId}`);
        const body = await res.json();
        if (!res.ok) {
          throw new Error(body.error || "Failed to load episode");
        }

        if (!cancelled) {
          setData(body);
          lastSyncedPositionRef.current = body.progress?.positionSeconds ?? 0;
          initialSeekAppliedRef.current = false;
          setPlaybackMode("full");
          setPlaybackMessage("");
          setShowSleepPrompt(Boolean(body.progress?.sleepPosition));
        }
      } catch (error) {
        if (!cancelled) {
          setPageError(
            error instanceof Error ? error.message : "Failed to load episode"
          );
        }
      } finally {
        if (!cancelled) {
          setPageLoading(false);
        }
      }
    }

    fetchEpisode();

    return () => {
      cancelled = true;
    };
  }, [params?.episodeId, user]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !data?.progress || initialSeekAppliedRef.current) return;

    const applyInitialSeek = () => {
      if (data.progress && data.progress.positionSeconds > 0) {
        audio.currentTime = data.progress.positionSeconds;
      }
      initialSeekAppliedRef.current = true;
    };

    audio.addEventListener("loadedmetadata", applyInitialSeek, { once: true });
    return () => audio.removeEventListener("loadedmetadata", applyInitialSeek);
  }, [data]);

  const playbackAssets = useMemo(() => {
    if (!data) return null;

    return {
      full: {
        transcript: data.episode.transcript,
        audioUrl: data.episode.audioUrlFull,
      },
      standard: {
        transcript: data.episode.transcriptStandard || data.episode.transcript,
        audioUrl: data.episode.audioUrlStandard || data.episode.audioUrlFull,
      },
      essentials: {
        transcript: data.episode.transcriptEssentials || data.episode.transcript,
        audioUrl: data.episode.audioUrlEssentials || data.episode.audioUrlFull,
      },
      highlights: {
        transcript: data.episode.transcriptHighlights || data.episode.transcript,
        audioUrl: data.episode.audioUrlHighlights || data.episode.audioUrlFull,
      },
    };
  }, [data]);

  const transcript = useMemo(() => {
    if (!data) return null;

    return playbackAssets?.[playbackMode].transcript ?? data.episode.transcript;
  }, [data, playbackAssets, playbackMode]);

  // Dual-track: Pro users with separate narration + atmosphere files get the Web Audio experience
  const isDualTrack =
    data?.tier === "pro" &&
    Boolean(data?.episode.audioUrlNarration) &&
    Boolean(data?.episode.audioUrlAtmosphere) &&
    playbackMode === "full";

  // When dual-track, the narration track replaces the pre-mixed full URL
  const activeAudioUrl = isDualTrack
    ? (data?.episode.audioUrlNarration ?? null)
    : (playbackAssets?.[playbackMode].audioUrl ?? data?.episode.audioUrlFull ?? null);

  const audioAvailability = useMemo(() => {
    if (!data) return null;

    return {
      full: Boolean(data.episode.audioUrlFull),
      standard: Boolean(data.episode.audioUrlStandard),
      essentials: Boolean(data.episode.audioUrlEssentials),
      highlights: Boolean(data.episode.audioUrlHighlights),
    };
  }, [data]);

  function handlePlaybackModeChange(nextMode: PlaybackMode) {
    const hasDedicatedAudio = nextMode === "full" || Boolean(audioAvailability?.[nextMode]);

    setPlaybackMode(nextMode);
    setPlaybackMessage(
      hasDedicatedAudio
        ? ""
        : `${PLAYBACK_MODES.find((mode) => mode.key === nextMode)?.label} audio is not rendered yet. Playing the full track while showing the abridged text.`
    );
  }

  // Apply volume state changes directly to audio elements
  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = narrationVolume;
  }, [narrationVolume]);

  useEffect(() => {
    if (atmosphereRef.current) atmosphereRef.current.volume = atmosphereVolume;
  }, [atmosphereVolume]);

  // Sync atmosphere (follower) with narration (leader) when in dual-track mode
  useEffect(() => {
    const narration = audioRef.current;
    const atmosphere = atmosphereRef.current;
    if (!narration || !atmosphere || !isDualTrack) {
      // Pause atmosphere if we leave dual-track mode
      if (atmosphere && !isDualTrack) atmosphere.pause();
      return;
    }

    const onPlay = () => {
      atmosphere.currentTime = narration.currentTime;
      void atmosphere.play().catch(() => {});
    };
    const onPause = () => atmosphere.pause();
    const onSeeked = () => { atmosphere.currentTime = narration.currentTime; };
    const onEnded = () => atmosphere.pause();

    narration.addEventListener("play", onPlay);
    narration.addEventListener("pause", onPause);
    narration.addEventListener("seeked", onSeeked);
    narration.addEventListener("ended", onEnded);

    return () => {
      narration.removeEventListener("play", onPlay);
      narration.removeEventListener("pause", onPause);
      narration.removeEventListener("seeked", onSeeked);
      narration.removeEventListener("ended", onEnded);
    };
  }, [isDualTrack, data]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !activeAudioUrl) return;

    const previousTime = audio.currentTime;
    const wasPlaying = !audio.paused && !audio.ended;

    audio.src = activeAudioUrl;
    audio.load();

    const restorePosition = () => {
      if (previousTime > 0) {
        audio.currentTime = previousTime;
      }
      // audio.load() resets playbackRate to 1.0 — restore it from our ref
      if (playbackRateRef.current !== 1) {
        audio.playbackRate = playbackRateRef.current;
        if (atmosphereRef.current) atmosphereRef.current.playbackRate = playbackRateRef.current;
      }
      if (wasPlaying) {
        void audio.play().catch(() => {
          // Ignore autoplay restrictions after source changes.
        });
      }
    };

    audio.addEventListener("loadedmetadata", restorePosition, { once: true });
    return () => audio.removeEventListener("loadedmetadata", restorePosition);
  }, [activeAudioUrl]);

  // Wire play/pause/timeupdate events to state for custom player UI
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onPlay = () => setIsPlaying(true);
    const onPause = () => { setIsPlaying(false); setIsBuffering(false); };
    const onEnded = () => { setIsPlaying(false); setIsBuffering(false); };
    const onTimeUpdate = () => setCurrentTime(audio.currentTime);
    const onDurationChange = () => setAudioDuration(audio.duration || 0);
    const onLoadedMetadata = () => setAudioDuration(audio.duration || 0);
    // Buffering: waiting fires when network stalls; clear on canplay, playing, pause, or ended
    const onWaiting = () => setIsBuffering(true);
    const onCanPlay = () => setIsBuffering(false);
    const onPlaying = () => setIsBuffering(false);

    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("timeupdate", onTimeUpdate);
    audio.addEventListener("durationchange", onDurationChange);
    audio.addEventListener("loadedmetadata", onLoadedMetadata);
    audio.addEventListener("waiting", onWaiting);
    audio.addEventListener("canplay", onCanPlay);
    audio.addEventListener("playing", onPlaying);

    return () => {
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("durationchange", onDurationChange);
      audio.removeEventListener("loadedmetadata", onLoadedMetadata);
      audio.removeEventListener("waiting", onWaiting);
      audio.removeEventListener("canplay", onCanPlay);
      audio.removeEventListener("playing", onPlaying);
    };
  }, [data]);

  // Sleep Mode: show black overlay after 5 s of inactivity
  useEffect(() => {
    if (!isSleepMode) {
      setSleepScreenActive(false);
      if (sleepScreenTimerRef.current) clearTimeout(sleepScreenTimerRef.current);
      return;
    }
    const resetTimer = () => {
      setSleepScreenActive(false);
      if (sleepScreenTimerRef.current) clearTimeout(sleepScreenTimerRef.current);
      sleepScreenTimerRef.current = setTimeout(() => setSleepScreenActive(true), 5000);
    };
    const events = ["mousemove", "touchstart", "keydown", "click"] as const;
    events.forEach((e) => document.addEventListener(e, resetTimer));
    resetTimer();
    return () => {
      events.forEach((e) => document.removeEventListener(e, resetTimer));
      if (sleepScreenTimerRef.current) clearTimeout(sleepScreenTimerRef.current);
      setSleepScreenActive(false);
    };
  }, [isSleepMode]);

  // Cleanup sleep timer on unmount to prevent stale callbacks
  useEffect(() => {
    return () => {
      if (sleepTimerRef.current) clearTimeout(sleepTimerRef.current);
    };
  }, []);

  // Initialize the narration voice — per-book localStorage first, then account default
  useEffect(() => {
    if (!user || !params?.bookId) return;
    const stored =
      typeof window !== "undefined"
        ? window.localStorage.getItem(`strata_voice_${params.bookId}`)
        : null;
    if (stored && VOICE_OPTIONS.some((v) => v.key === stored)) {
      setSelectedVoice(stored as PreferredVoice);
    } else {
      setSelectedVoice(user.preferredVoice ?? DEFAULT_PREFERRED_VOICE);
    }
  }, [user, params?.bookId]);

  // Live sleep-timer countdown — ticks while a timed sleep timer is armed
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

  // Keyboard shortcuts — uses refs to avoid stale closures
  useEffect(() => {
    const INTERACTIVE = new Set(["INPUT", "TEXTAREA", "SELECT", "BUTTON", "A"]);
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      // Don't fire when typing or when focus is on an interactive control
      if (INTERACTIVE.has(target.tagName) || target.isContentEditable) return;

      switch (e.key) {
        case " ":
        case "k":
          e.preventDefault();
          togglePlay();
          break;
        case "ArrowLeft":
          e.preventDefault();
          skip(e.shiftKey ? -30 : -10);
          break;
        case "ArrowRight":
          e.preventDefault();
          skip(e.shiftKey ? 30 : 10);
          break;
        case ",":
        case "<":
          e.preventDefault();
          changePlaybackRate(Math.max(0.5, playbackRateRef.current - 0.1));
          break;
        case ".":
        case ">":
          e.preventDefault();
          changePlaybackRate(Math.min(3.0, playbackRateRef.current + 0.1));
          break;
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // intentionally empty — all access via stable refs / functions

  // Focus Mode: auto-advance to next episode when audio ends
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !isFocusMode || !data) return;
    const onEnded = () => {
      if (data.navigation.nextEpisodeId) {
        router.push(`/app/library/${params.bookId}/episodes/${data.navigation.nextEpisodeId}`);
      }
    };
    audio.addEventListener("ended", onEnded);
    return () => audio.removeEventListener("ended", onEnded);
  }, [isFocusMode, data, router, params.bookId]);

  // ── Media Session API — lock screen / notification controls ─────────
  useEffect(() => {
    if (!data || !("mediaSession" in navigator)) return;

    const ep = data.episode;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: `Ep ${ep.episodeNumber}: ${ep.title}`,
      artist: ep.bookAuthor,
      album: ep.bookTitle,
    });

    const handlers: Array<[MediaSessionAction, MediaSessionActionHandler]> = [
      ["play", () => { audioRef.current?.play(); }],
      ["pause", () => { audioRef.current?.pause(); }],
      ["seekbackward", () => { const a = audioRef.current; if (a) a.currentTime = Math.max(0, a.currentTime - 10); }],
      ["seekforward", () => { const a = audioRef.current; if (a) a.currentTime = Math.min(a.duration || 0, a.currentTime + 10); }],
      ["previoustrack", () => { if (data.navigation.previousEpisodeId) router.push(`/app/library/${params.bookId}/episodes/${data.navigation.previousEpisodeId}`); }],
      ["nexttrack", () => { if (data.navigation.nextEpisodeId) router.push(`/app/library/${params.bookId}/episodes/${data.navigation.nextEpisodeId}`); }],
    ];

    for (const [action, handler] of handlers) {
      try { navigator.mediaSession.setActionHandler(action, handler); } catch { /* unsupported */ }
    }

    return () => {
      for (const [action] of handlers) {
        try { navigator.mediaSession.setActionHandler(action, null); } catch { /* ignore */ }
      }
    };
  }, [data, params.bookId, router]);

  // Update Media Session position state
  useEffect(() => {
    if (!("mediaSession" in navigator) || !audioDuration) return;
    try {
      navigator.mediaSession.setPositionState({
        duration: audioDuration,
        playbackRate,
        position: Math.min(currentTime, audioDuration),
      });
    } catch { /* ignore */ }
  }, [currentTime, audioDuration, playbackRate]);

  function togglePlay() {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      void audio.play();
    } else {
      audio.pause();
    }
  }

  function skip(seconds: number) {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = Math.max(0, Math.min(audio.duration || 0, audio.currentTime + seconds));
  }

  function changePlaybackRate(rate: number) {
    const clamped = Math.round(rate * 10) / 10; // avoid floating-point drift
    const audio = audioRef.current;
    if (!audio) return;
    audio.playbackRate = clamped;
    if (atmosphereRef.current) atmosphereRef.current.playbackRate = clamped;
    setPlaybackRate(clamped);
    playbackRateRef.current = clamped;
  }

  function setSleepTimer(minutes: number | null) {
    if (sleepTimerRef.current) clearTimeout(sleepTimerRef.current);
    sleepTimerRef.current = null;

    if (minutes === null) {
      setSleepTimerLabel(null);
      setSleepDeadline(null);
      return;
    }

    if (minutes === 0) {
      // "End of episode" — pause when audio ends (already handled by onEnded)
      setSleepTimerLabel("End of episode");
      setSleepDeadline(null);
      return;
    }

    const ms = minutes * 60 * 1000;
    sleepTimerRef.current = setTimeout(() => {
      const audio = audioRef.current;
      if (audio && !audio.paused) audio.pause();
      // Save sleep bookmark when timer fires
      const pos = Math.round(audioRef.current?.currentTime ?? 0);
      if (dataRef.current && pos > 0) {
        const ep = dataRef.current.episode;
        void fetch("/api/progress", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            bookId: ep.bookId,
            episodeId: ep.id,
            positionSeconds: pos,
            sleepPosition: pos,
          }),
        });
      }
      setSleepTimerLabel(null);
      setSleepDeadline(null);
    }, ms);
    setSleepDeadline(Date.now() + ms);
    setSleepTimerLabel(`${minutes}m`);
  }

  // Keep a ref so timer callbacks can read latest data without stale closure
  const dataRef = useRef<EpisodeResponse | null>(null);
  useEffect(() => { dataRef.current = data; }, [data]);

  async function handleVoiceSelect(voice: PreferredVoice) {
    setSelectedVoice(voice);
    setVoiceMessage("");
    if (typeof window !== "undefined" && params?.bookId) {
      window.localStorage.setItem(`strata_voice_${params.bookId}`, voice);
    }
    setVoiceSaving(true);
    try {
      const res = await fetch("/api/account/voice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preferredVoice: voice }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error || "Couldn't save your account default");
      }
      await refresh();
      setVoiceMessage("Saved as your default.");
    } catch (error) {
      // Keep the local selection even if the account save fails, but say so
      setVoiceMessage(
        error instanceof Error
          ? `Saved for this book. ${error.message}.`
          : "Saved for this book; account default not updated."
      );
    } finally {
      setVoiceSaving(false);
    }
  }

  function toggleFocusMode() {
    const entering = !isFocusMode;
    setIsFocusMode(entering);
    if (entering) {
      setIsSleepMode(false);
      // Bump speed to at least 1.25× on focus entry rather than snapping to a pre-set list
      if (playbackRateRef.current < 1.25) {
        changePlaybackRate(1.25);
      }
    }
  }

  function toggleSleepMode() {
    const entering = !isSleepMode;
    setIsSleepMode(entering);
    if (entering) {
      setIsFocusMode(false);
      prevPlaybackRateRef.current = playbackRate;
      changePlaybackRate(0.65);
    } else {
      changePlaybackRate(prevPlaybackRateRef.current);
    }
  }

  const handleSleepPrompt = useCallback(async (action: "backup" | "here") => {
    if (!data?.progress?.sleepPosition) return;
    const sp = data.progress.sleepPosition;
    const audio = audioRef.current;
    if (audio) {
      audio.currentTime = action === "backup" ? Math.max(0, sp - 300) : sp;
    }
    setShowSleepPrompt(false);
    await fetch("/api/progress", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        bookId: data.episode.bookId,
        episodeId: data.episode.id,
        positionSeconds: Math.round(audio?.currentTime ?? sp),
        sleepPosition: null,
      }),
    });
  }, [data]);

  async function syncProgress(completed = false) {
    const audio = audioRef.current;
    if (!audio || !data) return;

    const positionSeconds = Math.round(audio.currentTime);
    if (
      !completed &&
      Math.abs(positionSeconds - lastSyncedPositionRef.current) < 15
    ) {
      return;
    }

    setSyncing(true);
    try {
      await fetch("/api/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookId: data.episode.bookId,
          episodeId: data.episode.id,
          positionSeconds,
          completed,
        }),
      });
      lastSyncedPositionRef.current = positionSeconds;
    } finally {
      setSyncing(false);
    }
  }

  async function saveNote() {
    const audio = audioRef.current;
    if (!audio || !data || !noteText.trim()) return;

    setSavingNote(true);
    setNotesMessage("");

    try {
      const res = await fetch("/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookId: data.episode.bookId,
          episodeId: data.episode.id,
          positionSeconds: Math.round(audio.currentTime),
          annotation: noteText.trim(),
        }),
      });

      const body = await res.json();
      if (!res.ok) {
        throw new Error(body.error || "Failed to save note");
      }

      setNoteText("");
      setNotesMessage("Note saved.");
    } catch (error) {
      setNotesMessage(
        error instanceof Error ? error.message : "Failed to save note"
      );
    } finally {
      setSavingNote(false);
    }
  }

  async function saveQuickHighlight() {
    const audio = audioRef.current;
    if (!audio || !data) return;

    setSavingQuickHighlight(true);
    setQuickHighlightMessage("");

    try {
      const pos = Math.round(audio.currentTime);
      const res = await fetch("/api/highlights", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookId: data.episode.bookId,
          episodeId: data.episode.id,
          positionSeconds: pos,
          textSnippet: `Quick highlight at ${formatTimeClock(pos)}`,
          annotation: null,
        }),
      });

      const body = await res.json();
      if (!res.ok) {
        throw new Error(body.error || "Failed to save highlight");
      }

      setQuickHighlightMessage("Highlighted!");
      setTimeout(() => setQuickHighlightMessage(""), 2500);
    } catch (error) {
      setQuickHighlightMessage(
        error instanceof Error ? error.message : "Failed to highlight"
      );
    } finally {
      setSavingQuickHighlight(false);
    }
  }

  async function saveHighlight() {
    const audio = audioRef.current;
    if (!audio || !data || !highlightText.trim()) return;

    setSavingHighlight(true);
    setHighlightMessage("");

    try {
      const res = await fetch("/api/highlights", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookId: data.episode.bookId,
          episodeId: data.episode.id,
          positionSeconds: Math.round(audio.currentTime),
          textSnippet: highlightText.trim(),
          annotation: highlightAnnotation.trim() || null,
        }),
      });

      const body = await res.json();
      if (!res.ok) {
        throw new Error(body.error || "Failed to save highlight");
      }

      setHighlightText("");
      setHighlightAnnotation("");
      setHighlightMessage("Highlight saved.");
    } catch (error) {
      setHighlightMessage(
        error instanceof Error ? error.message : "Failed to save highlight"
      );
    } finally {
      setSavingHighlight(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#111010] flex items-center justify-center">
        <div className="text-[#9E968C] text-sm animate-pulse">Loading…</div>
      </div>
    );
  }

  if (!user) return null;

  return (
    <div className="min-h-screen bg-[#111010] text-[#EDE8E0]">
      <AppNav active="library" />
      <main className="max-w-5xl mx-auto px-4 py-6 md:px-6 md:py-12 pb-safe">
        <Link
          href={`/app/library/${params.bookId}`}
          className="text-sm text-[#9E968C] hover:text-[#EDE8E0] transition-colors"
        >
          ← Back to book
        </Link>

        {pageLoading ? (
          <div className="mt-8 space-y-4 animate-pulse">
            <div className="h-10 w-2/3 bg-[#2F2B27] rounded" />
            <div className="h-6 w-1/3 bg-[#2F2B27] rounded" />
            <div className="h-32 bg-[#111010] rounded" />
          </div>
        ) : pageError || !data ? (
          <div className="mt-8 bg-[#1C1917] border border-red-400/20 rounded-lg p-8 text-center">
            <h1 className="text-2xl font-serif font-semibold mb-3">Couldn&apos;t load this episode</h1>
            <p className="text-red-300 text-sm">{pageError || "Unknown error"}</p>
          </div>
        ) : (
          <>
            <header className="mt-8 mb-8">
              <p className="text-sm text-[#D4933A] font-medium uppercase tracking-widest">
                {data.episode.bookTitle}
              </p>
              <h1 className="text-2xl md:text-4xl font-serif font-bold mt-3">
                Episode {data.episode.episodeNumber}: {data.episode.title}
              </h1>
              <p className="text-[#9E968C] mt-3">
                {data.episode.chapterRef || data.episode.bookAuthor}
                {data.episode.sceneMood ? ` • ${data.episode.sceneMood}` : ""}
                {data.episode.durationSeconds
                  ? ` • ${Math.round(data.episode.durationSeconds / 60)} min`
                  : ""}
              </p>
              {data.episode.mustRead && (
                <div className="mt-4">
                  <span className="inline-flex items-center rounded-full border border-[#D4933A]/20 bg-[#D4933A]/10 px-3 py-1 text-xs uppercase tracking-widest text-[#D4933A]">
                    Must Read scene
                  </span>
                </div>
              )}
            </header>

            {/* Sleep position banner */}
            {showSleepPrompt && data.progress?.sleepPosition ? (
              <div className="mb-6 bg-[#1C1917] border border-[#D4933A]/30 rounded-lg px-5 py-4 flex flex-wrap items-center gap-4">
                <p className="flex-1 text-sm text-[#EDE8E0] min-w-0">
                  ☽ You fell asleep at{" "}
                  <strong>{formatTime(data.progress.sleepPosition)}</strong> — want to back up a few minutes?
                </p>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => { void handleSleepPrompt("backup"); }}
                    className="text-xs bg-[#D4933A] text-[#111010] font-semibold px-3 py-1.5 rounded hover:bg-[#F0B86A] transition-colors"
                  >
                    Back up 5 min
                  </button>
                  <button
                    type="button"
                    onClick={() => { void handleSleepPrompt("here"); }}
                    className="text-xs bg-[#2F2B27] text-[#EDE8E0] px-3 py-1.5 rounded hover:bg-[#302C29] transition-colors"
                  >
                    Resume from here
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowSleepPrompt(false)}
                    aria-label="Dismiss sleep prompt"
                    className="text-[#9E968C] hover:text-[#EDE8E0] transition-colors leading-none"
                  >
                    ✕
                  </button>
                </div>
              </div>
            ) : null}

            <section className="bg-[#1C1917] border border-[#2F2B27] rounded-lg p-6 mb-8">
              {activeAudioUrl ? (
                <>
                  {!isFocusMode && !isSleepMode && (
                  <div className="mb-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-2">
                    {PLAYBACK_MODES.map((mode) => {
                      const active = playbackMode === mode.key;
                      const dedicatedAudioReady = mode.key === "full" || Boolean(audioAvailability?.[mode.key]);

                      return (
                        <button
                          key={mode.key}
                          type="button"
                          onClick={() => handlePlaybackModeChange(mode.key)}
                          className={`rounded-lg border px-4 py-3 text-left transition-colors ${
                            active
                              ? "border-[#D4933A] bg-[#D4933A]/10"
                              : "border-[#2F2B27] bg-[#111010] hover:border-[#9E968C]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-medium text-[#EDE8E0]">{mode.label}</span>
                            <span
                              className={`text-[10px] uppercase tracking-widest ${
                                dedicatedAudioReady ? "text-[#7A9E8A]" : "text-[#9E968C]"
                              }`}
                            >
                              {dedicatedAudioReady ? "Audio" : "Text only"}
                            </span>
                          </div>
                          <p className="mt-2 text-xs leading-5 text-[#9E968C]">
                            {mode.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                  )}

                  <audio
                    ref={audioRef}
                    preload="metadata"
                    className="hidden"
                    onPause={() => {
                      void syncProgress(false);
                    }}
                    onEnded={() => {
                      void syncProgress(true);
                      // Save sleep bookmark if "End of episode" timer was set
                      if (sleepTimerLabel === "End of episode") {
                        const pos = Math.round(audioRef.current?.currentTime ?? 0);
                        if (dataRef.current && pos > 0) {
                          const ep = dataRef.current.episode;
                          void fetch("/api/progress", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              bookId: ep.bookId,
                              episodeId: ep.id,
                              positionSeconds: pos,
                              sleepPosition: pos,
                            }),
                          });
                        }
                        setSleepTimerLabel(null);
                      }
                    }}
                    onTimeUpdate={() => {
                      const audio = audioRef.current;
                      if (!audio) return;
                      if (Math.abs(audio.currentTime - lastSyncedPositionRef.current) >= 30) {
                        void syncProgress(false);
                      }
                    }}
                  />

                  {/* Atmosphere track (Pro dual-track) — always mounted so ref stays connected */}
                  <audio
                    ref={atmosphereRef}
                    src={isDualTrack ? (data.episode.audioUrlAtmosphere ?? undefined) : undefined}
                    preload="metadata"
                    loop
                    className="hidden"
                  />

                  {/* Custom player shell */}
                  <div className="space-y-4">
                    {/* Must Read episode indicator */}
                    {data.episode.mustRead && (
                      <div className="flex items-center gap-2 px-3 py-1.5 rounded bg-[#D4933A]/10 border border-[#D4933A]/20">
                        <span className="h-2 w-2 rounded-full bg-[#D4933A] animate-pulse shrink-0" />
                        <span className="text-xs text-[#D4933A] uppercase tracking-widest">
                          Must Read episode — landmark scene
                        </span>
                      </div>
                    )}

                    {/* Progress bar — larger touch target on mobile */}
                    <div className="flex items-center gap-3 text-xs text-[#9E968C]">
                      <span className="tabular-nums w-10 text-right">{formatTimeClock(currentTime)}</span>
                      <div className="relative flex-1">
                        <input
                          type="range"
                          min={0}
                          max={audioDuration || 1}
                          step={1}
                          value={currentTime}
                          onChange={(e) => {
                            const audio = audioRef.current;
                            if (audio) audio.currentTime = Number(e.target.value);
                          }}
                          aria-label="Seek"
                          className="w-full h-2 cursor-pointer accent-[#D4933A]"
                        />
                        {/* Must Read marker — pulsing amber dot at the start of the track */}
                        {data.episode.mustRead && (
                          <span
                            aria-hidden
                            title="Must Read episode"
                            className="absolute top-1/2 left-0 -translate-y-1/2 h-3 w-3 rounded-full bg-[#D4933A] animate-pulse ring-2 ring-[#D4933A]/30 pointer-events-none z-10"
                          />
                        )}
                      </div>
                      <span className="tabular-nums w-12 text-right">
                        −{formatTimeClock(Math.max(0, Math.floor(audioDuration - currentTime)))}
                      </span>
                    </div>

                    {/* Main transport — centered, touch-friendly */}
                    <div className="flex items-center justify-center gap-3">
                      {/* Skip back 30 */}
                      <button
                        type="button"
                        onClick={() => skip(-30)}
                        aria-label="Skip back 30 seconds"
                        className="flex items-center justify-center w-10 h-10 md:w-8 md:h-8 rounded-full border border-[#2F2B27] text-[#9E968C] hover:text-[#EDE8E0] hover:border-[#9E968C] transition-colors text-xs font-mono"
                      >
                        −30
                      </button>

                      {/* Skip back 10 */}
                      <button
                        type="button"
                        onClick={() => skip(-10)}
                        aria-label="Skip back 10 seconds"
                        className="flex items-center justify-center w-12 h-12 md:w-9 md:h-9 rounded-full border border-[#2F2B27] text-[#9E968C] hover:text-[#EDE8E0] hover:border-[#9E968C] transition-colors text-sm md:text-xs font-mono"
                      >
                        −10
                      </button>

                      {/* Play/pause */}
                      <button
                        type="button"
                        onClick={togglePlay}
                        aria-label={isBuffering ? "Buffering…" : isPlaying ? "Pause" : "Play"}
                        className="flex items-center justify-center w-16 h-16 md:w-11 md:h-11 rounded-full bg-[#D4933A] text-[#111010] hover:bg-[#F0B86A] transition-colors font-bold text-2xl md:text-lg"
                      >
                        {isBuffering ? "⏳" : isPlaying ? "⏸" : "▶"}
                      </button>

                      {/* Skip forward 10 */}
                      <button
                        type="button"
                        onClick={() => skip(10)}
                        aria-label="Skip forward 10 seconds"
                        className="flex items-center justify-center w-12 h-12 md:w-9 md:h-9 rounded-full border border-[#2F2B27] text-[#9E968C] hover:text-[#EDE8E0] hover:border-[#9E968C] transition-colors text-sm md:text-xs font-mono"
                      >
                        +10
                      </button>

                      {/* Skip forward 30 */}
                      <button
                        type="button"
                        onClick={() => skip(30)}
                        aria-label="Skip forward 30 seconds"
                        className="flex items-center justify-center w-10 h-10 md:w-8 md:h-8 rounded-full border border-[#2F2B27] text-[#9E968C] hover:text-[#EDE8E0] hover:border-[#9E968C] transition-colors text-xs font-mono"
                      >
                        +30
                      </button>
                    </div>

                    {/* Secondary controls — wrap nicely on mobile */}
                    <div className="flex flex-wrap items-center justify-center md:justify-between gap-x-4 gap-y-3">
                      {/* Speed stepper — 0.1× increments */}
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs text-[#9E968C]">Speed</span>
                        <button
                          type="button"
                          onClick={() => changePlaybackRate(playbackRate - 0.1)}
                          disabled={playbackRate <= 0.5}
                          aria-label="Decrease speed"
                          className="flex items-center justify-center w-8 h-8 md:w-6 md:h-6 rounded text-sm font-bold text-[#9E968C] hover:text-[#EDE8E0] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                        >
                          −
                        </button>
                        <button
                          type="button"
                          onClick={() => changePlaybackRate(1)}
                          title="Reset to 1×"
                          aria-label={`Current speed: ${playbackRate.toFixed(1)}×. Click to reset to 1×`}
                          className="min-w-[52px] min-h-[36px] md:min-h-0 text-xs px-2 py-1 rounded font-semibold text-[#D4933A] hover:text-[#EDE8E0] transition-colors tabular-nums"
                        >
                          {playbackRate.toFixed(1)}×
                        </button>
                        <button
                          type="button"
                          onClick={() => changePlaybackRate(playbackRate + 0.1)}
                          disabled={playbackRate >= 3.0}
                          aria-label="Increase speed"
                          className="flex items-center justify-center w-8 h-8 md:w-6 md:h-6 rounded text-sm font-bold text-[#9E968C] hover:text-[#EDE8E0] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                        >
                          +
                        </button>
                      </div>

                      {/* Sleep timer */}
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs text-[#9E968C]">Sleep</span>
                        {([15, 30, 45, 0] as const).map((min) => {
                          const label = min === 0 ? "End" : `${min}m`;
                          const active = sleepTimerLabel === (min === 0 ? "End of episode" : `${min}m`);
                          return (
                            <button
                              key={min}
                              type="button"
                              onClick={() => setSleepTimer(active ? null : min)}
                              aria-label={min === 0 ? "Sleep at end of episode" : `Sleep timer: ${min} minutes`}
                              aria-pressed={active}
                              className={`min-w-[36px] min-h-[36px] md:min-w-0 md:min-h-0 text-xs px-2 py-1.5 md:py-1 rounded transition-colors ${
                                active
                                  ? "bg-[#D4933A]/20 text-[#D4933A] border border-[#D4933A]/40"
                                  : "text-[#9E968C] hover:text-[#EDE8E0]"
                              }`}
                            >
                              {label}
                            </button>
                          );
                        })}
                        {sleepRemainingMs !== null ? (
                          <span className="text-[10px] text-[#D4933A] uppercase tracking-widest tabular-nums">
                            {formatTimeClock(Math.ceil(sleepRemainingMs / 1000))} left
                          </span>
                        ) : sleepTimerLabel === "End of episode" ? (
                          <span className="text-[10px] text-[#D4933A] uppercase tracking-widest">
                            Ends with episode
                          </span>
                        ) : null}
                      </div>

                      {/* Focus / Sleep mode toggles */}
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={toggleFocusMode}
                          aria-pressed={isFocusMode}
                          aria-label="Toggle Focus mode"
                          className={`min-h-[36px] md:min-h-0 text-xs px-3 md:px-2 py-1.5 md:py-1 rounded border transition-colors ${
                            isFocusMode
                              ? "bg-[#D4933A]/20 text-[#D4933A] border-[#D4933A]/40"
                              : "text-[#9E968C] border-[#2F2B27] hover:text-[#EDE8E0]"
                          }`}
                        >
                          ◎ Focus
                        </button>
                        <button
                          type="button"
                          onClick={toggleSleepMode}
                          aria-pressed={isSleepMode}
                          aria-label="Toggle Sleep mode"
                          className={`min-h-[36px] md:min-h-0 text-xs px-3 md:px-2 py-1.5 md:py-1 rounded border transition-colors ${
                            isSleepMode
                              ? "bg-[#9E968C]/20 text-[#9E968C] border-[#9E968C]/40"
                              : "text-[#9E968C] border-[#2F2B27] hover:text-[#EDE8E0]"
                          }`}
                        >
                          ☽ Sleep
                        </button>
                      </div>

                      {/* Voice picker toggle */}
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setShowVoicePicker((v) => !v)}
                          aria-pressed={showVoicePicker}
                          aria-label="Choose narration voice"
                          className={`min-h-[36px] md:min-h-0 text-xs px-3 md:px-2 py-1.5 md:py-1 rounded border transition-colors ${
                            showVoicePicker
                              ? "bg-[#D4933A]/20 text-[#D4933A] border-[#D4933A]/40"
                              : "text-[#9E968C] border-[#2F2B27] hover:text-[#EDE8E0]"
                          }`}
                        >
                          🎙 {getVoiceByKey(selectedVoice).label}
                        </button>
                      </div>

                      {/* Quick highlight — Pro only */}
                      {user.tier === "pro" && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => { void saveQuickHighlight(); }}
                            disabled={savingQuickHighlight}
                            aria-label="Highlight current position"
                            className="min-h-[36px] md:min-h-0 text-xs px-3 md:px-2 py-1.5 md:py-1 rounded border border-[#2F2B27] text-[#9E968C] hover:text-[#EDE8E0] hover:border-[#9E968C] transition-colors disabled:opacity-40"
                          >
                            {savingQuickHighlight ? "…" : "★ Highlight"}
                          </button>
                          {quickHighlightMessage && (
                            <span className="text-[10px] text-[#D4933A] uppercase tracking-widest">
                              {quickHighlightMessage}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Voice picker panel */}
                    {showVoicePicker && (
                      <div className="rounded-lg border border-[#2F2B27] bg-[#111010] p-4">
                        <p className="text-xs text-[#9E968C] uppercase tracking-widest mb-3 font-medium">
                          Narration voice
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          {VOICE_OPTIONS.map((voice) => {
                            const active = selectedVoice === voice.key;
                            return (
                              <button
                                key={voice.key}
                                type="button"
                                onClick={() => { void handleVoiceSelect(voice.key); }}
                                disabled={voiceSaving}
                                aria-pressed={active}
                                className={`rounded-lg border px-3 py-2.5 text-left transition-colors disabled:opacity-60 ${
                                  active
                                    ? "border-[#D4933A] bg-[#D4933A]/10"
                                    : "border-[#2F2B27] bg-[#1C1917] hover:border-[#9E968C]"
                                }`}
                              >
                                <span className={`block text-sm font-medium ${active ? "text-[#D4933A]" : "text-[#EDE8E0]"}`}>
                                  {voice.label}{active ? " ✓" : ""}
                                </span>
                                <span className="block text-xs text-[#9E968C] mt-0.5">{voice.subtitle}</span>
                              </button>
                            );
                          })}
                        </div>
                        <p className="text-[11px] text-[#9E968C] mt-3">
                          {voiceMessage || "Saved for this book and as your default. Applies to newly generated narration."}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Mode active banner */}
                  {(isFocusMode || isSleepMode) && (
                    <div className={`mt-3 px-4 py-2 rounded text-xs flex items-center justify-between gap-3 ${
                      isFocusMode
                        ? "bg-[#D4933A]/10 text-[#D4933A] border border-[#D4933A]/20"
                        : "bg-[#9E968C]/10 text-[#9E968C] border border-[#9E968C]/20"
                    }`}>
                      <span>
                        {isFocusMode
                          ? "◎ Focus Mode — commentary and panels hidden, auto-advance enabled"
                          : "☽ Sleep Mode — slowed playback, screen dims after 5 s"}
                      </span>
                      <button
                        type="button"
                        onClick={isFocusMode ? toggleFocusMode : toggleSleepMode}
                        className="underline hover:no-underline whitespace-nowrap"
                      >
                        Exit
                      </button>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-3 mt-4 text-sm">
                    <span className="text-[#9E968C]">
                      {data.progress?.completed
                        ? "Completed"
                        : data.progress?.positionSeconds
                        ? `Resume point: ${formatTime(data.progress.positionSeconds)}`
                        : "Fresh start"}
                    </span>
                    <span className="text-[#9E968C]">
                      {syncing ? "Saving progress…" : "Progress sync ready"}
                    </span>
                  </div>

                  {/* Dual-track volume sliders (Pro) */}
                  {isDualTrack && (
                    <div className="mt-4 pt-4 border-t border-[#2F2B27] grid grid-cols-2 gap-4">
                      <div className="flex flex-col gap-1.5">
                        <label htmlFor="narration-vol" className="text-xs text-[#9E968C]">
                          Narration
                        </label>
                        <input
                          id="narration-vol"
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={narrationVolume}
                          onChange={(e) => setNarrationVolume(Number(e.target.value))}
                          aria-label="Narration volume"
                          className="w-full h-1.5 accent-[#D4933A] cursor-pointer"
                        />
                        <span className="text-[10px] text-[#9E968C] tabular-nums">
                          {Math.round(narrationVolume * 100)}%
                        </span>
                      </div>
                      <div className="flex flex-col gap-1.5">
                        <label htmlFor="atmosphere-vol" className="text-xs text-[#9E968C]">
                          Atmosphere
                        </label>
                        <input
                          id="atmosphere-vol"
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={atmosphereVolume}
                          onChange={(e) => setAtmosphereVolume(Number(e.target.value))}
                          aria-label="Atmosphere volume"
                          className="w-full h-1.5 accent-[#D4933A] cursor-pointer"
                        />
                        <span className="text-[10px] text-[#9E968C] tabular-nums">
                          {Math.round(atmosphereVolume * 100)}%
                        </span>
                      </div>
                    </div>
                  )}

                  {playbackMessage && (
                    <p className="mt-3 text-xs text-[#9E968C]">{playbackMessage}</p>
                  )}
                </>
              ) : (
                <p className="text-sm text-[#9E968C]">
                  Audio is not ready for this episode yet.
                </p>
              )}
            </section>

            <section className="grid grid-cols-1 lg:grid-cols-[2fr,1fr] gap-8">
              <div className="bg-[#1C1917] border border-[#2F2B27] rounded-lg p-6">
                <div className="flex items-center justify-between gap-4 mb-5">
                  <div>
                    <h2 className="text-xl font-serif font-semibold">Transcript</h2>
                    <p className="mt-1 text-xs uppercase tracking-widest text-[#9E968C]">
                      {isFocusMode ? "Focus" : isSleepMode ? "Sleep" : PLAYBACK_MODES.find((mode) => mode.key === playbackMode)?.label} mode
                    </p>
                  </div>
                </div>

                <div className="text-sm leading-7 text-[#EDE8E0] whitespace-pre-wrap">
                  {transcript || "Transcript not available yet."}
                </div>
              </div>

              {!isFocusMode && !isSleepMode && (
              <aside className="space-y-6">
                <div className="bg-[#1C1917] border border-[#2F2B27] rounded-lg p-6">
                  <h2 className="text-xl font-serif font-semibold mb-4">Commentary</h2>
                  <p className="text-sm leading-7 text-[#9E968C] whitespace-pre-wrap">
                    {data.episode.commentary || "Commentary is still being generated for this episode."}
                  </p>
                </div>

                {data.episode.mostQuotedPassages.length > 0 && (
                  <div className="bg-[#1C1917] border border-[#2F2B27] rounded-lg p-6">
                    <h2 className="text-xl font-serif font-semibold mb-4">Most quoted</h2>
                    <div className="space-y-4">
                      {data.episode.mostQuotedPassages.map((passage) => (
                        <blockquote
                          key={passage}
                          className="border-l-2 border-[#D4933A]/40 pl-4"
                        >
                          <p className="text-sm leading-7 text-[#EDE8E0]">&ldquo;{passage}&rdquo;</p>
                          <footer className="mt-2 text-[11px] uppercase tracking-widest text-[#9E968C]">
                            {data.episode.bookAuthor} • Episode {data.episode.episodeNumber}
                          </footer>
                        </blockquote>
                      ))}
                    </div>
                  </div>
                )}

                <div className="bg-[#1C1917] border border-[#2F2B27] rounded-lg p-6">
                  <h2 className="text-xl font-serif font-semibold mb-4">Navigation</h2>
                  <div className="grid grid-cols-2 gap-3">
                    {data.navigation.previousEpisodeId ? (
                      <Link
                        href={`/app/library/${params.bookId}/episodes/${data.navigation.previousEpisodeId}`}
                        className="text-center bg-[#2F2B27] text-[#EDE8E0] text-sm font-medium px-4 py-3 rounded hover:border-[#D4933A] transition-colors"
                      >
                        Previous
                      </Link>
                    ) : (
                      <span className="text-center bg-[#111010] text-[#5A534C] text-sm font-medium px-4 py-3 rounded">
                        Previous
                      </span>
                    )}

                    {data.navigation.nextEpisodeId ? (
                      <Link
                        href={`/app/library/${params.bookId}/episodes/${data.navigation.nextEpisodeId}`}
                        className="text-center bg-[#D4933A] text-[#111010] text-sm font-semibold px-4 py-3 rounded hover:bg-[#F0B86A] transition-colors"
                      >
                        Next
                      </Link>
                    ) : (
                      <span className="text-center bg-[#111010] text-[#5A534C] text-sm font-medium px-4 py-3 rounded">
                        Next
                      </span>
                    )}
                  </div>
                </div>

                {user.tier === "pro" && (
                  <div className="bg-[#1C1917] border border-[#2F2B27] rounded-lg p-6">
                    <div className="flex items-center justify-between gap-3 mb-4">
                      <h2 className="text-xl font-serif font-semibold">Quick note</h2>
                      <Link href="/app/notes" className="text-sm text-[#D4933A] hover:underline">
                        View all
                      </Link>
                    </div>

                    <textarea
                      value={noteText}
                      onChange={(event) => setNoteText(event.target.value)}
                      placeholder="Capture the idea, quote, or question worth revisiting..."
                      className="w-full min-h-28 bg-[#111010] border border-[#2F2B27] rounded px-4 py-3 text-sm text-[#EDE8E0] placeholder-[#9E968C] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4933A] focus:border-[#D4933A]"
                    />

                    <div className="flex items-center justify-between gap-3 mt-4">
                      <span className="text-xs text-[#9E968C]">
                        Saves at the current playback position.
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          void saveNote();
                        }}
                        disabled={savingNote || !noteText.trim()}
                        className="bg-[#D4933A] text-[#111010] text-sm font-semibold px-4 py-2 rounded hover:bg-[#F0B86A] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {savingNote ? "Saving…" : "Save note"}
                      </button>
                    </div>

                    {notesMessage && (
                      <p className="text-sm text-[#9E968C] mt-3">{notesMessage}</p>
                    )}
                  </div>
                )}

                {user.tier === "pro" && (
                  <div className="bg-[#1C1917] border border-[#2F2B27] rounded-lg p-6">
                    <div className="flex items-center justify-between gap-3 mb-4">
                      <h2 className="text-xl font-serif font-semibold">Quick highlight</h2>
                      <Link
                        href="/app/highlights"
                        className="text-sm text-[#D4933A] hover:underline"
                      >
                        View all
                      </Link>
                    </div>

                    <textarea
                      value={highlightText}
                      onChange={(event) => setHighlightText(event.target.value)}
                      placeholder="Paste the exact line or passage you want to keep..."
                      className="w-full min-h-24 bg-[#111010] border border-[#2F2B27] rounded px-4 py-3 text-sm text-[#EDE8E0] placeholder-[#9E968C] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4933A] focus:border-[#D4933A]"
                    />

                    <textarea
                      value={highlightAnnotation}
                      onChange={(event) => setHighlightAnnotation(event.target.value)}
                      placeholder="Optional note: why this matters to you"
                      className="mt-3 w-full min-h-20 bg-[#111010] border border-[#2F2B27] rounded px-4 py-3 text-sm text-[#EDE8E0] placeholder-[#9E968C] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4933A] focus:border-[#D4933A]"
                    />

                    <div className="flex items-center justify-between gap-3 mt-4">
                      <span className="text-xs text-[#9E968C]">
                        Saved with current playback timestamp.
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          void saveHighlight();
                        }}
                        disabled={savingHighlight || !highlightText.trim()}
                        className="bg-[#D4933A] text-[#111010] text-sm font-semibold px-4 py-2 rounded hover:bg-[#F0B86A] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {savingHighlight ? "Saving..." : "Save highlight"}
                      </button>
                    </div>

                    {highlightMessage && (
                      <p className="text-sm text-[#9E968C] mt-3">{highlightMessage}</p>
                    )}
                  </div>
                )}
              </aside>
              )}
            </section>
          </>
        )}
      </main>

      {/* Sleep Mode: black screen overlay after 5 s of inactivity */}
      {isSleepMode && sleepScreenActive && (
        <div
          className="fixed inset-0 bg-black z-50 flex items-center justify-center cursor-pointer"
          onClick={() => setSleepScreenActive(false)}
          role="button"
          tabIndex={0}
          aria-label="Tap to wake screen"
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") setSleepScreenActive(false);
          }}
        >
          <p className="text-white/10 text-sm select-none">Tap to wake</p>
        </div>
      )}
    </div>
  );
}
