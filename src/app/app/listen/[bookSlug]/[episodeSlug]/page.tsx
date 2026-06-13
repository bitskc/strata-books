"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { useSession } from "@/lib/session-context";
import Link from "next/link";

// ─── Types ────────────────────────────────────────────────────────────────────

interface Episode {
  id: number;
  slug: string;
  title: string;
  episodeNumber: number;
  chapterRef: string | null;
  durationSeconds: number | null;
  sceneMood: string | null;
  mustRead: boolean;
  commentary: string | null;
  audioUrlFull: string | null;
  audioUrlNarration: string | null;
  audioUrlAtmosphere: string | null;
  audioUrlStandard: string | null;
  audioUrlEssentials: string | null;
  audioUrlHighlights: string | null;
  status: string;
}

interface Book {
  id: number;
  slug: string;
  title: string;
  author: string;
}

type AbridgmentLevel = "full" | "standard" | "essentials" | "highlights";
type SpeedOption = 0.65 | 1 | 1.25 | 1.5 | 1.75 | 2;

const SLEEP_TIMER_OPTIONS = [15, 30, 45, 60] as const;
const SPEED_OPTIONS: SpeedOption[] = [0.65, 1, 1.25, 1.5, 1.75, 2];
const FOCUS_SPEEDS: SpeedOption[] = [1.25, 1.5, 1.75];

const ATMOSPHERE_PRESETS = [
  { label: "🌧 Rain", value: "rain" },
  { label: "🌊 Ocean", value: "ocean" },
  { label: "🔥 Fireplace", value: "fireplace" },
  { label: "🌲 Forest", value: "forest" },
  { label: "〰 Brown Noise", value: "brown-noise" },
  { label: "🏛 Gregorian", value: "gregorian" },
  { label: "🎵 Lo-fi", value: "lofi" },
  { label: "🔇 Silence", value: "silence" },
];

const VOICE_OPTIONS = [
  { id: "pNInz6obpgDQGcFmaJgB", name: "Archivist", desc: "Deep, scholarly narration" },
  { id: "21m00Tcm4TlvDq8ikWAM", name: "Companion", desc: "Warm, intimate storytelling" },
  { id: "TxGEqnHWrfWFTfGW9XjX", name: "Classic", desc: "Traditional audiobook style" },
];

function formatTime(secs: number): string {
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function ListenPage() {
  const { bookSlug, episodeSlug } = useParams<{ bookSlug: string; episodeSlug: string }>();
  const { user, loading } = useSession();
  const router = useRouter();

  const [book, setBook] = useState<Book | null>(null);
  const [episode, setEpisode] = useState<Episode | null>(null);
  const [allEpisodes, setAllEpisodes] = useState<Episode[]>([]);
  const [pageLoading, setPageLoading] = useState(true);

  // Player state
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speed, setSpeed] = useState<SpeedOption>(1);
  const [abridgment, setAbridgment] = useState<AbridgmentLevel>("full");
  const [showCommentary, setShowCommentary] = useState(false);
  const [narrationVol, setNarrationVol] = useState(100);
  const [atmosphereVol, setAtmosphereVol] = useState(25);

  // Modes
  const [focusMode, setFocusMode] = useState(false);
  const [sleepMode, setSleepMode] = useState(false);
  const [sleepMinutes, setSleepMinutes] = useState<typeof SLEEP_TIMER_OPTIONS[number]>(30);
  const [sleepSecondsLeft, setSleepSecondsLeft] = useState<number | null>(null);
  const [showBlackScreen, setShowBlackScreen] = useState(false);
  const [sleepResumePrompt, setSleepResumePrompt] = useState<number | null>(null);

  // Voice
  const [selectedVoice, setSelectedVoice] = useState(VOICE_OPTIONS[0].id);
  const [showVoicePicker, setShowVoicePicker] = useState(false);

  // Atmosphere preset (Pro)
  const [atmospherePreset, setAtmospherePreset] = useState("silence");

  // Audio refs
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const atmosphereAudioRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const narGainRef = useRef<GainNode | null>(null);
  const atmGainRef = useRef<GainNode | null>(null);
  const progressSaveRef = useRef<NodeJS.Timeout | null>(null);
  const sleepTimerRef = useRef<NodeJS.Timeout | null>(null);
  const sleepScreenRef = useRef<NodeJS.Timeout | null>(null);

  const isPro = user?.tier === "pro";

  // ── Auth guard ──────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!loading && !user) router.push("/app/signin");
  }, [user, loading, router]);

  // ── Load voice preference from localStorage ─────────────────────────────────
  useEffect(() => {
    if (bookSlug) {
      const saved = localStorage.getItem(`strata_voice_${bookSlug}`);
      if (saved) setSelectedVoice(saved);
    }
  }, [bookSlug]);

  // ── Fetch book + episodes ──────────────────────────────────────────────────
  useEffect(() => {
    if (!user || !bookSlug) return;
    (async () => {
      try {
        const res = await fetch(`/api/books/${bookSlug}`);
        if (!res.ok) { router.push("/app/library"); return; }
        const data = await res.json();
        setBook(data.book);
        const eps: Episode[] = data.episodes || [];
        setAllEpisodes(eps);
        const ep = eps.find((e) => e.slug === episodeSlug);
        if (!ep) { router.push(`/app/books/${bookSlug}`); return; }
        setEpisode(ep);
      } finally {
        setPageLoading(false);
      }
    })();
  }, [user, bookSlug, episodeSlug, router]);

  // ── Restore progress on load ───────────────────────────────────────────────
  useEffect(() => {
    if (!episode) return;
    (async () => {
      const res = await fetch(`/api/progress/${episode.id}`);
      if (!res.ok) return;
      const data = await res.json();
      if (data.progress) {
        if (data.progress.sleepPosition && data.progress.sleepPosition > 0) {
          setSleepResumePrompt(data.progress.sleepPosition);
        } else if (data.progress.positionSeconds > 0) {
          if (audioRef.current) {
            audioRef.current.currentTime = data.progress.positionSeconds;
            setCurrentTime(data.progress.positionSeconds);
          }
        }
      }
    })();
  }, [episode]);

  // ── Save progress every 5s ─────────────────────────────────────────────────
  const saveProgress = useCallback(
    async (pos: number, opts: { completed?: boolean; sleepPos?: number | null } = {}) => {
      if (!episode || !book) return;
      await fetch(`/api/progress/${episode.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookId: book.id,
          positionSeconds: Math.floor(pos),
          completed: opts.completed ?? false,
          sleepPosition: opts.sleepPos ?? null,
        }),
      });
    },
    [episode, book]
  );

  useEffect(() => {
    if (isPlaying) {
      progressSaveRef.current = setInterval(() => {
        if (audioRef.current) {
          saveProgress(audioRef.current.currentTime);
        }
      }, 5000);
    } else {
      if (progressSaveRef.current) clearInterval(progressSaveRef.current);
      if (audioRef.current && audioRef.current.currentTime > 0) {
        saveProgress(audioRef.current.currentTime);
      }
    }
    return () => { if (progressSaveRef.current) clearInterval(progressSaveRef.current); };
  }, [isPlaying, saveProgress]);

  // ── Get active audio URL ───────────────────────────────────────────────────
  const getAudioUrl = useCallback(
    (ep: Episode): string | null => {
      if (abridgment === "standard" && ep.audioUrlStandard) return ep.audioUrlStandard;
      if (abridgment === "essentials" && ep.audioUrlEssentials) return ep.audioUrlEssentials;
      if (abridgment === "highlights" && ep.audioUrlHighlights) return ep.audioUrlHighlights;
      // Full: for pro use narration track; for free use the full mixed track
      if (isPro && ep.audioUrlNarration) return ep.audioUrlNarration;
      return ep.audioUrlFull || ep.audioUrlNarration;
    },
    [abridgment, isPro]
  );

  // ── Pro dual-track setup ───────────────────────────────────────────────────
  useEffect(() => {
    if (!isPro || !audioRef.current) return;
    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioContext();
    }
    const ctx = audioCtxRef.current;

    const narGain = narGainRef.current ?? ctx.createGain();
    narGainRef.current = narGain;
    narGain.gain.value = narrationVol / 100;

    if (!narGainRef.current.numberOfOutputs) {
      const src = ctx.createMediaElementSource(audioRef.current);
      src.connect(narGain);
      narGain.connect(ctx.destination);
    }
  }, [isPro, narrationVol]);

  useEffect(() => {
    if (!isPro || !atmosphereAudioRef.current) return;
    if (!audioCtxRef.current) return;
    const ctx = audioCtxRef.current;

    const atmGain = atmGainRef.current ?? ctx.createGain();
    atmGainRef.current = atmGain;
    atmGain.gain.value = atmosphereVol / 100;

    if (!atmGainRef.current.numberOfOutputs) {
      const src = ctx.createMediaElementSource(atmosphereAudioRef.current);
      src.connect(atmGain);
      atmGain.connect(ctx.destination);
    }
  }, [isPro, atmosphereVol]);

  // Update gain values when sliders change
  useEffect(() => {
    if (narGainRef.current) narGainRef.current.gain.value = narrationVol / 100;
  }, [narrationVol]);

  useEffect(() => {
    if (atmGainRef.current) atmGainRef.current.gain.value = atmosphereVol / 100;
  }, [atmosphereVol]);

  // ── Playback speed ─────────────────────────────────────────────────────────
  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = speed;
    if (atmosphereAudioRef.current) atmosphereAudioRef.current.playbackRate = 1; // atmosphere keeps normal speed
  }, [speed]);

  // ── Sleep mode ─────────────────────────────────────────────────────────────
  useEffect(() => {
    if (sleepMode && isPlaying) {
      const totalSecs = sleepMinutes * 60;
      setSleepSecondsLeft(totalSecs);
      setSleepMode(true);

      sleepTimerRef.current = setInterval(() => {
        setSleepSecondsLeft((prev) => {
          if (prev === null || prev <= 0) {
            // Timer expired — fade out and stop
            clearInterval(sleepTimerRef.current!);
            if (audioRef.current) {
              const pos = audioRef.current.currentTime;
              saveProgress(pos, { sleepPos: Math.floor(pos) });
              audioRef.current.pause();
              setIsPlaying(false);
            }
            setSleepSecondsLeft(null);
            return null;
          }
          return prev - 1;
        });
      }, 1000);

      // Black screen after 5 seconds
      sleepScreenRef.current = setTimeout(() => setShowBlackScreen(true), 5000);
    } else {
      if (sleepTimerRef.current) clearInterval(sleepTimerRef.current);
      if (sleepScreenRef.current) clearTimeout(sleepScreenRef.current);
      setSleepSecondsLeft(null);
      setShowBlackScreen(false);
    }

    return () => {
      if (sleepTimerRef.current) clearInterval(sleepTimerRef.current);
      if (sleepScreenRef.current) clearTimeout(sleepScreenRef.current);
    };
  }, [sleepMode, isPlaying, sleepMinutes, saveProgress]);

  // ── Controls ───────────────────────────────────────────────────────────────
  const togglePlay = useCallback(() => {
    if (!audioRef.current) return;
    if (audioCtxRef.current?.state === "suspended") audioCtxRef.current.resume();
    if (isPlaying) {
      audioRef.current.pause();
      if (isPro && atmosphereAudioRef.current) atmosphereAudioRef.current.pause();
    } else {
      audioRef.current.play();
      if (isPro && atmosphereAudioRef.current && atmosphereVol > 0) {
        atmosphereAudioRef.current.play();
      }
    }
    setIsPlaying((p) => !p);
  }, [isPlaying, isPro, atmosphereVol]);

  const skip = useCallback((secs: number) => {
    if (!audioRef.current) return;
    audioRef.current.currentTime = Math.max(0, Math.min(duration, audioRef.current.currentTime + secs));
  }, [duration]);

  const seek = useCallback((pct: number) => {
    if (!audioRef.current) return;
    audioRef.current.currentTime = pct * duration;
  }, [duration]);

  const handleEnded = useCallback(() => {
    setIsPlaying(false);
    if (episode) saveProgress(duration, { completed: true });

    if (focusMode) {
      // Auto-advance
      const idx = allEpisodes.findIndex((e) => e.id === episode?.id);
      const next = allEpisodes[idx + 1];
      if (next && next.status === "ready") {
        router.push(`/app/listen/${bookSlug}/${next.slug}`);
      }
    }
  }, [episode, saveProgress, duration, focusMode, allEpisodes, router, bookSlug]);

  const handleVoiceSelect = (voiceId: string) => {
    setSelectedVoice(voiceId);
    localStorage.setItem(`strata_voice_${bookSlug}`, voiceId);
    setShowVoicePicker(false);
  };

  // ── Audio URL ──────────────────────────────────────────────────────────────
  const audioUrl = episode ? getAudioUrl(episode) : null;

  if (loading || pageLoading) {
    return (
      <div className="min-h-screen bg-[#111010] flex items-center justify-center">
        <div className="text-[#9E968C] animate-pulse text-sm">Loading…</div>
      </div>
    );
  }

  if (!user || !episode || !book) return null;

  const nextEpisode = allEpisodes.find((e, i) => {
    const idx = allEpisodes.findIndex((ep) => ep.id === episode.id);
    return i === idx + 1 && e.status === "ready";
  });

  const prevEpisode = allEpisodes.find((e, i) => {
    const idx = allEpisodes.findIndex((ep) => ep.id === episode.id);
    return i === idx - 1;
  });

  return (
    <div className={`min-h-screen bg-[#111010] text-[#EDE8E0] ${focusMode ? "flex flex-col" : ""}`}>
      {/* Black sleep screen overlay */}
      {showBlackScreen && (
        <div
          className="fixed inset-0 bg-black z-50 flex items-center justify-center cursor-pointer"
          onClick={() => {
            setShowBlackScreen(false);
            setSleepMode(false);
          }}
        >
          <div className="text-center text-white/40 text-sm">
            <p>Sleep mode active</p>
            {sleepSecondsLeft !== null && (
              <p className="mt-2 text-2xl font-mono">
                {formatTime(sleepSecondsLeft)}
              </p>
            )}
            <p className="mt-4 text-xs">Tap anywhere to dismiss</p>
          </div>
        </div>
      )}

      {/* Sleep resume prompt */}
      {sleepResumePrompt !== null && (
        <div className="fixed inset-0 bg-black/70 z-40 flex items-center justify-center p-6">
          <div className="bg-[#1C1917] border border-[#D4933A]/20 rounded-xl p-8 max-w-sm text-center">
            <div className="text-3xl mb-4">🌙</div>
            <h3 className="font-serif text-lg font-semibold text-[#EDE8E0] mb-2">
              You fell asleep at {formatTime(sleepResumePrompt)}
            </h3>
            <p className="text-[#9E968C] text-sm mb-6">
              Would you like to resume from where you drifted off?
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => {
                  if (audioRef.current) {
                    audioRef.current.currentTime = sleepResumePrompt;
                    setCurrentTime(sleepResumePrompt);
                  }
                  setSleepResumePrompt(null);
                }}
                className="flex-1 bg-[#D4933A] text-[#111010] font-semibold py-3 rounded hover:bg-[#F0B86A] transition-colors text-sm"
              >
                Resume from {formatTime(sleepResumePrompt)}
              </button>
              <button
                onClick={() => setSleepResumePrompt(null)}
                className="flex-1 border border-[#2F2B27] text-[#9E968C] py-3 rounded hover:border-[#D4933A] transition-colors text-sm"
              >
                Start from beginning
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Nav — hidden in focus mode */}
      {!focusMode && (
        <nav className="border-b border-[#2F2B27] px-6 py-4 flex items-center justify-between">
          <Link href={`/app/books/${book.slug}`} className="text-[#9E968C] hover:text-[#EDE8E0] text-sm transition-colors flex items-center gap-2">
            ← {book.title}
          </Link>
          <span className="text-xl font-serif font-bold text-[#D4933A]">Strata</span>
          <Link href="/app/library" className="text-[#9E968C] hover:text-[#EDE8E0] text-sm transition-colors">
            Library
          </Link>
        </nav>
      )}

      <main className={`${focusMode ? "flex-1 flex flex-col justify-center" : "max-w-2xl mx-auto"} px-6 py-8`}>
        {/* Episode info — hidden in focus mode */}
        {!focusMode && (
          <div className="mb-8">
            <div className="text-xs text-[#9E968C] uppercase tracking-widest mb-2">
              Episode {episode.episodeNumber}
              {episode.chapterRef ? ` · ${episode.chapterRef}` : ""}
              {episode.mustRead && (
                <span className="ml-2 bg-[#D4933A]/20 text-[#D4933A] px-2 py-0.5 rounded-full">Must Read</span>
              )}
            </div>
            <h1 className="text-2xl md:text-3xl font-serif font-bold text-[#EDE8E0] mb-2">
              {episode.title}
            </h1>
          </div>
        )}

        {/* Focus mode episode title */}
        {focusMode && (
          <div className="text-center mb-8">
            <p className="text-xs text-[#9E968C] uppercase tracking-widest mb-2">Episode {episode.episodeNumber}</p>
            <h1 className="text-xl font-serif font-bold text-[#EDE8E0]">{episode.title}</h1>
          </div>
        )}

        {/* Hidden audio elements */}
        <audio
          ref={audioRef}
          src={audioUrl || undefined}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          onDurationChange={(e) => setDuration(e.currentTarget.duration)}
          onEnded={handleEnded}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          preload="metadata"
        />
        {isPro && episode.audioUrlAtmosphere && (
          <audio
            ref={atmosphereAudioRef}
            src={episode.audioUrlAtmosphere}
            loop
            preload="metadata"
          />
        )}

        {/* Progress bar */}
        <div className="mb-6">
          <div
            className="relative h-2 bg-[#2F2B27] rounded-full cursor-pointer group"
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              seek((e.clientX - rect.left) / rect.width);
            }}
          >
            <div
              className="absolute left-0 top-0 h-full bg-[#D4933A] rounded-full transition-all"
              style={{ width: `${duration > 0 ? (currentTime / duration) * 100 : 0}%` }}
            />
            <div
              className="absolute top-1/2 -translate-y-1/2 w-4 h-4 bg-[#D4933A] rounded-full shadow -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity"
              style={{ left: `${duration > 0 ? (currentTime / duration) * 100 : 0}%` }}
            />
          </div>
          <div className="flex justify-between text-xs text-[#9E968C] mt-1">
            <span>{formatTime(currentTime)}</span>
            <span>{formatTime(duration)}</span>
          </div>
        </div>

        {/* Main controls */}
        <div className="flex items-center justify-center gap-6 mb-6">
          {/* Prev episode */}
          {!focusMode && prevEpisode && (
            <Link
              href={`/app/listen/${book.slug}/${prevEpisode.slug}`}
              className="text-[#9E968C] hover:text-[#EDE8E0] transition-colors text-sm"
              title="Previous episode"
            >
              ⏮
            </Link>
          )}

          {/* Skip back */}
          <button
            onClick={() => skip(-10)}
            className="text-[#9E968C] hover:text-[#EDE8E0] transition-colors"
            title="Skip back 10s"
          >
            <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 5V1L7 6l5 5V7c3.31 0 6 2.69 6 6s-2.69 6-6 6-6-2.69-6-6H4c0 4.42 3.58 8 8 8s8-3.58 8-8-3.58-8-8-8z"/>
              <text x="7" y="16" fontSize="6" fill="currentColor" fontWeight="bold">10</text>
            </svg>
          </button>

          {/* Play/Pause */}
          <button
            onClick={togglePlay}
            className="w-16 h-16 rounded-full bg-[#D4933A] text-[#111010] flex items-center justify-center hover:bg-[#F0B86A] transition-colors shadow-lg"
          >
            {isPlaying ? (
              <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor">
                <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/>
              </svg>
            ) : (
              <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor">
                <path d="M8 5v14l11-7z"/>
              </svg>
            )}
          </button>

          {/* Skip forward */}
          <button
            onClick={() => skip(10)}
            className="text-[#9E968C] hover:text-[#EDE8E0] transition-colors"
            title="Skip forward 10s"
          >
            <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 5V1l5 5-5 5V7c-3.31 0-6 2.69-6 6s2.69 6 6 6 6-2.69 6-6h2c0 4.42-3.58 8-8 8s-8-3.58-8-8 3.58-8 8-8z"/>
              <text x="7" y="16" fontSize="6" fill="currentColor" fontWeight="bold">10</text>
            </svg>
          </button>

          {/* Next episode */}
          {nextEpisode && (
            <Link
              href={`/app/listen/${book.slug}/${nextEpisode.slug}`}
              className="text-[#9E968C] hover:text-[#EDE8E0] transition-colors text-sm"
              title="Next episode"
            >
              ⏭
            </Link>
          )}
        </div>

        {/* Speed selector */}
        <div className="flex items-center justify-center gap-2 mb-8">
          <span className="text-xs text-[#9E968C] mr-1">Speed:</span>
          {(focusMode ? FOCUS_SPEEDS : SPEED_OPTIONS).map((s) => (
            <button
              key={s}
              onClick={() => setSpeed(s)}
              className={`text-xs px-3 py-1.5 rounded-full transition-colors ${
                speed === s
                  ? "bg-[#D4933A] text-[#111010] font-semibold"
                  : "bg-[#2F2B27] text-[#9E968C] hover:text-[#EDE8E0]"
              } ${s === 0.65 ? "text-[#9E968C]" : ""}`}
            >
              {s}x
            </button>
          ))}
        </div>

        {/* Mode toggles row — hidden in focus mode */}
        {!focusMode && (
          <div className="flex flex-wrap items-center gap-2 mb-8 justify-center">
            {/* Commentary toggle */}
            <button
              onClick={() => setShowCommentary((p) => !p)}
              className={`text-xs px-4 py-2 rounded-full border transition-colors ${
                showCommentary
                  ? "border-[#D4933A] bg-[#D4933A]/10 text-[#D4933A]"
                  : "border-[#2F2B27] text-[#9E968C] hover:border-[#D4933A]/40"
              }`}
            >
              📖 Commentary {showCommentary ? "On" : "Off"}
            </button>

            {/* Focus mode */}
            <button
              onClick={() => { setFocusMode(true); setShowCommentary(false); }}
              className="text-xs px-4 py-2 rounded-full border border-[#2F2B27] text-[#9E968C] hover:border-[#D4933A]/40 transition-colors"
            >
              🎯 Focus Mode
            </button>

            {/* Sleep mode */}
            <button
              onClick={() => setSleepMode((p) => !p)}
              className={`text-xs px-4 py-2 rounded-full border transition-colors ${
                sleepMode
                  ? "border-blue-400 bg-blue-400/10 text-blue-400"
                  : "border-[#2F2B27] text-[#9E968C] hover:border-[#D4933A]/40"
              }`}
            >
              🌙 Sleep {sleepMode ? (sleepSecondsLeft !== null ? formatTime(sleepSecondsLeft) : "On") : "Off"}
            </button>

            {/* Voice picker */}
            <button
              onClick={() => setShowVoicePicker((p) => !p)}
              className="text-xs px-4 py-2 rounded-full border border-[#2F2B27] text-[#9E968C] hover:border-[#D4933A]/40 transition-colors"
            >
              🎙 Voice
            </button>
          </div>
        )}

        {/* Focus mode exit */}
        {focusMode && (
          <div className="text-center mb-6">
            <button
              onClick={() => setFocusMode(false)}
              className="text-xs text-[#9E968C] hover:text-[#EDE8E0] transition-colors"
            >
              Exit Focus Mode
            </button>
          </div>
        )}

        {/* Sleep mode timer setup */}
        {sleepMode && !focusMode && (
          <div className="bg-[#1C1917] border border-blue-400/20 rounded-lg p-4 mb-6">
            <p className="text-xs text-blue-400 uppercase tracking-widest mb-3 font-medium">Sleep Timer</p>
            <div className="flex gap-2 items-center">
              <span className="text-xs text-[#9E968C]">Stop after:</span>
              {SLEEP_TIMER_OPTIONS.map((mins) => (
                <button
                  key={mins}
                  onClick={() => setSleepMinutes(mins)}
                  className={`text-xs px-3 py-1.5 rounded-full transition-colors ${
                    sleepMinutes === mins
                      ? "bg-blue-400 text-white font-semibold"
                      : "bg-[#2F2B27] text-[#9E968C]"
                  }`}
                >
                  {mins}m
                </button>
              ))}
              {sleepSecondsLeft !== null && (
                <span className="ml-auto text-blue-400 font-mono text-sm">
                  {formatTime(sleepSecondsLeft)}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Abridgment selector — hidden in focus mode */}
        {!focusMode && (
          <div className="mb-6">
            <p className="text-xs text-[#9E968C] uppercase tracking-widest mb-3 font-medium">Listening Mode</p>
            <div className="grid grid-cols-4 gap-2">
              {(
                [
                  { key: "full", label: "Full", sub: "Complete" },
                  { key: "standard", label: "Standard", sub: "~65%" },
                  { key: "essentials", label: "Essentials", sub: "~40%" },
                  { key: "highlights", label: "Highlights", sub: "~18%" },
                ] as const
              ).map(({ key, label, sub }) => (
                <button
                  key={key}
                  onClick={() => setAbridgment(key)}
                  disabled={key !== "full" && !episode[`audioUrl${key.charAt(0).toUpperCase() + key.slice(1)}` as keyof Episode]}
                  className={`py-3 px-2 rounded-lg border text-center transition-colors ${
                    abridgment === key
                      ? "border-[#D4933A] bg-[#D4933A]/10"
                      : "border-[#2F2B27] bg-[#1C1917] hover:border-[#D4933A]/30 disabled:opacity-30 disabled:cursor-not-allowed"
                  }`}
                >
                  <p className={`text-xs font-semibold ${abridgment === key ? "text-[#D4933A]" : "text-[#EDE8E0]"}`}>{label}</p>
                  <p className="text-xs text-[#9E968C] mt-0.5">{sub}</p>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Pro: Dual-track atmosphere control */}
        {isPro && !focusMode && (
          <div className="mb-6 bg-[#1C1917] border border-[#D4933A]/10 rounded-lg p-5">
            <p className="text-xs text-[#D4933A] uppercase tracking-widest mb-4 font-medium">Atmosphere Control · Pro</p>

            <div className="space-y-4 mb-4">
              <div className="flex items-center gap-4">
                <span className="text-xs text-[#9E968C] w-24">Narration</span>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={narrationVol}
                  onChange={(e) => setNarrationVol(Number(e.target.value))}
                  className="flex-1 accent-[#D4933A]"
                />
                <span className="text-xs text-[#9E968C] w-8 text-right">{narrationVol}%</span>
              </div>
              <div className="flex items-center gap-4">
                <span className="text-xs text-[#9E968C] w-24">Atmosphere</span>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={atmosphereVol}
                  onChange={(e) => setAtmosphereVol(Number(e.target.value))}
                  className="flex-1 accent-[#D4933A]"
                />
                <span className="text-xs text-[#9E968C] w-8 text-right">{atmosphereVol}%</span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {ATMOSPHERE_PRESETS.map((preset) => (
                <button
                  key={preset.value}
                  onClick={() => setAtmospherePreset(preset.value)}
                  className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${
                    atmospherePreset === preset.value
                      ? "border-[#D4933A] text-[#D4933A] bg-[#D4933A]/10"
                      : "border-[#2F2B27] text-[#9E968C] hover:border-[#D4933A]/30"
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Commentary panel */}
        {showCommentary && episode.commentary && !focusMode && (
          <div className="mb-6 bg-[#1C1917] border border-[#D4933A]/10 rounded-lg p-5">
            <p className="text-xs text-[#D4933A] uppercase tracking-widest mb-3 font-medium">AI Commentary</p>
            <p className="text-[#9E968C] text-sm leading-relaxed italic">{episode.commentary}</p>
          </div>
        )}

        {/* Voice picker panel */}
        {showVoicePicker && !focusMode && (
          <div className="mb-6 bg-[#1C1917] border border-[#2F2B27] rounded-lg p-5">
            <p className="text-xs text-[#9E968C] uppercase tracking-widest mb-3 font-medium">Choose Voice</p>
            <div className="space-y-2">
              {VOICE_OPTIONS.map((voice) => (
                <button
                  key={voice.id}
                  onClick={() => handleVoiceSelect(voice.id)}
                  className={`w-full flex items-center gap-4 p-3 rounded-lg border text-left transition-colors ${
                    selectedVoice === voice.id
                      ? "border-[#D4933A] bg-[#D4933A]/5"
                      : "border-[#2F2B27] hover:border-[#D4933A]/30"
                  }`}
                >
                  <div className="w-8 h-8 rounded-full bg-[#2F2B27] flex items-center justify-center text-sm">
                    🎙
                  </div>
                  <div>
                    <p className={`text-sm font-medium ${selectedVoice === voice.id ? "text-[#D4933A]" : "text-[#EDE8E0]"}`}>
                      {voice.name}
                      {selectedVoice === voice.id && " ✓"}
                    </p>
                    <p className="text-xs text-[#9E968C]">{voice.desc}</p>
                  </div>
                </button>
              ))}
            </div>
            <p className="text-xs text-[#9E968C] mt-3">
              Voice preference is saved per book. Changes apply to newly generated episodes.
            </p>
          </div>
        )}

        {/* Up next — hidden in focus mode */}
        {!focusMode && nextEpisode && (
          <div className="mt-8 border-t border-[#2F2B27] pt-6">
            <p className="text-xs text-[#9E968C] uppercase tracking-widest mb-3">Up Next</p>
            <Link
              href={`/app/listen/${book.slug}/${nextEpisode.slug}`}
              className="flex items-center gap-3 p-4 bg-[#1C1917] border border-[#2F2B27] rounded-lg hover:border-[#D4933A]/40 transition-colors"
            >
              <div className="w-8 h-8 rounded-full bg-[#2F2B27] flex items-center justify-center text-xs text-[#9E968C]">
                {nextEpisode.episodeNumber}
              </div>
              <div>
                <p className="text-sm font-medium text-[#EDE8E0]">{nextEpisode.title}</p>
                {nextEpisode.chapterRef && (
                  <p className="text-xs text-[#9E968C]">{nextEpisode.chapterRef}</p>
                )}
              </div>
              <span className="ml-auto text-[#D4933A] text-sm">→</span>
            </Link>
          </div>
        )}
      </main>
    </div>
  );
}
