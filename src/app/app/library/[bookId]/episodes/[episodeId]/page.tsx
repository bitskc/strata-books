"use client";

/**
 * Episode player — a focal listening surface, not a settings panel.
 *
 * One thing per screen: the episode artwork (blurred as the backdrop), a serif
 * title, one scrubber, three transport controls. Abridgment depth, voice,
 * sleep timer, speed, and the dual-track mix live one tap away in a bottom
 * sheet. Audio itself belongs to the global player context, so it keeps
 * playing when you navigate away (mini-player takes over).
 */

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { formatTime } from "@/lib/format";
import { AppNav } from "@/components/app/app-nav";
import { useSession } from "@/lib/session-context";
import { usePlayer, type PlayerTrack } from "@/lib/player-context";
import { Artwork } from "@/components/player/artwork";
import { Transport } from "@/components/player/transport";
import { InteractiveTranscript } from "@/components/player/interactive-transcript";
import {
  OptionsSheet,
  PLAYBACK_MODES,
  type PlaybackMode,
} from "@/components/player/options-sheet";
import { CapturePanels } from "@/components/player/capture-panels";
import {
  ArrowLeft,
  ChevronDown,
  Focus as FocusIcon,
  Highlighter,
  Moon,
  Star,
  X as XIcon,
} from "@/components/icons";
import {
  VOICE_OPTIONS,
  getVoiceByKey,
  DEFAULT_PREFERRED_VOICE,
  type PreferredVoice,
} from "@/lib/voice-options";
import { formatTimeClock } from "@/lib/format";

interface EpisodeResponse {
  episode: {
    id: number;
    bookId: number;
    title: string;
    episodeNumber: number;
    chapterRef: string | null;
    durationSeconds: number | null;
    durationNarrationSecs: number | null;
    durationCommentarySecs: number | null;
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
    transcriptCues: { startSec: number; text: string }[] | null;
    commentary: string | null;
    commentaryDisclaimer: string | null;
    status: string;
    sceneMood: string | null;
    mustRead: boolean;
    mostQuotedPassages: string[];
    imageUrl: string | null;
    bookTitle: string;
    bookAuthor: string;
    bookCoverImageUrl: string | null;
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

export default function EpisodePlayerPage() {
  const params = useParams<{ bookId: string; episodeId: string }>();
  const router = useRouter();
  const { user, loading, refresh } = useSession();
  const player = usePlayer();

  const [data, setData] = useState<EpisodeResponse | null>(null);
  const [pageLoading, setPageLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [playbackMode, setPlaybackMode] = useState<PlaybackMode>("full");
  const [commentaryMode, setCommentaryMode] = useState<"guided" | "narration-only">("guided");
  const [playbackMessage, setPlaybackMessage] = useState("");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [showSleepPrompt, setShowSleepPrompt] = useState(false);
  const [isFocusMode, setIsFocusMode] = useState(false);
  const [isSleepMode, setIsSleepMode] = useState(false);
  const [sleepScreenActive, setSleepScreenActive] = useState(false);
  const sleepScreenTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevRateRef = useRef(1);

  const [selectedVoice, setSelectedVoice] = useState<PreferredVoice>(DEFAULT_PREFERRED_VOICE);
  const [voiceSaving, setVoiceSaving] = useState(false);
  const [voiceMessage, setVoiceMessage] = useState("");

  const [quickHighlightMessage, setQuickHighlightMessage] = useState("");
  const [savingQuickHighlight, setSavingQuickHighlight] = useState(false);

  /* ── Data ──────────────────────────────────────────────────────────── */

  useEffect(() => {
    if (!loading && !user) router.push("/app/signin");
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
        if (!res.ok) throw new Error(body.error || "Failed to load episode");
        if (!cancelled) {
          setData(body);
          setPlaybackMode("full");
          setPlaybackMessage("");
          setShowSleepPrompt(Boolean(body.progress?.sleepPosition));
        }
      } catch (error) {
        if (!cancelled) {
          setPageError(error instanceof Error ? error.message : "Failed to load episode");
        }
      } finally {
        if (!cancelled) setPageLoading(false);
      }
    }

    fetchEpisode();
    return () => { cancelled = true; };
  }, [params?.episodeId, user]);

  /* ── Playback assets & the global player ───────────────────────────── */

  const playbackAssets = useMemo(() => {
    if (!data) return null;
    const ep = data.episode;
    return {
      full: { transcript: ep.transcript, audioUrl: ep.audioUrlFull },
      standard: { transcript: ep.transcriptStandard || ep.transcript, audioUrl: ep.audioUrlStandard || ep.audioUrlFull },
      essentials: { transcript: ep.transcriptEssentials || ep.transcript, audioUrl: ep.audioUrlEssentials || ep.audioUrlFull },
      highlights: { transcript: ep.transcriptHighlights || ep.transcript, audioUrl: ep.audioUrlHighlights || ep.audioUrlFull },
    };
  }, [data]);

  const audioAvailability = useMemo(
    () => ({
      full: Boolean(data?.episode.audioUrlFull),
      standard: Boolean(data?.episode.audioUrlStandard),
      essentials: Boolean(data?.episode.audioUrlEssentials),
      highlights: Boolean(data?.episode.audioUrlHighlights),
    }),
    [data]
  );

  // Pro dual-track (narration + atmosphere as separate files) — full mode only.
  const isDualTrack =
    data?.tier === "pro" &&
    Boolean(data?.episode.audioUrlNarration) &&
    Boolean(data?.episode.audioUrlAtmosphere) &&
    playbackMode === "full" &&
    commentaryMode === "guided";

  // Narration-only mode: use the narration-only audio (no commentary) when
  // available. Falls back to the normal full URL if narration-only isn't
  // separately generated.
  const useNarrationOnly =
    commentaryMode === "narration-only" &&
    playbackMode === "full" &&
    Boolean(data?.episode.audioUrlNarration);

  const activeAudioUrl = isDualTrack
    ? data?.episode.audioUrlNarration ?? null
    : useNarrationOnly
    ? data?.episode.audioUrlNarration ?? data?.episode.audioUrlFull ?? null
    : playbackAssets?.[playbackMode].audioUrl ?? data?.episode.audioUrlFull ?? null;

  const activeAtmosphereUrl = isDualTrack ? data?.episode.audioUrlAtmosphere ?? null : null;

  // Commentary is present in the full mix only (starts at narration end).
  // Hide the commentary marker when listening narration-only or non-full modes.
  const hasCommentary =
    playbackMode === "full" &&
    commentaryMode === "guided" &&
    (data?.episode.durationNarrationSecs ?? 0) > 0;

  const buildTrack = useCallback((): PlayerTrack | null => {
    if (!data || !activeAudioUrl) return null;
    const ep = data.episode;
    return {
      episodeId: ep.id,
      bookId: ep.bookId,
      title: ep.title,
      episodeNumber: ep.episodeNumber,
      bookTitle: ep.bookTitle,
      bookAuthor: ep.bookAuthor,
      imageUrl: ep.imageUrl ?? ep.bookCoverImageUrl,
      audioUrl: activeAudioUrl,
      atmosphereUrl: activeAtmosphereUrl,
      durationNarrationSecs: hasCommentary ? ep.durationNarrationSecs : null,
      durationCommentarySecs: hasCommentary ? ep.durationCommentarySecs : null,
      nextEpisodeId: data.navigation.nextEpisodeId,
      previousEpisodeId: data.navigation.previousEpisodeId,
      href: `/app/library/${ep.bookId}/episodes/${ep.id}`,
    };
  }, [data, activeAudioUrl, activeAtmosphereUrl, hasCommentary]);

  // Bind this episode into the global player when it loads. If another track
  // is mid-playback, don't steal it — the play button will take over instead.
  const boundEpisodeRef = useRef<number | null>(null);
  useEffect(() => {
    if (!data) return;
    if (boundEpisodeRef.current === data.episode.id) return;
    const next = buildTrack();
    if (!next) return;
    const stealing =
      player.track && player.isPlaying && player.track.episodeId !== data.episode.id;
    if (!stealing) {
      player.load(next, { startAt: data.progress?.positionSeconds ?? 0 });
    }
    boundEpisodeRef.current = data.episode.id;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const isCurrentTrack = player.track?.episodeId === data?.episode.id;

  /** Ensure this episode is the loaded track (used by transport interception). */
  const claimPlayer = useCallback(() => {
    if (isCurrentTrack) return;
    const next = buildTrack();
    if (next) {
      player.load(next, {
        startAt: data?.progress?.positionSeconds ?? 0,
        autoplay: true,
      });
    }
  }, [isCurrentTrack, buildTrack, player, data]);

  function handlePlaybackModeChange(nextMode: PlaybackMode) {
    setPlaybackMode(nextMode);
    const hasDedicatedAudio = nextMode === "full" || audioAvailability[nextMode];
    setPlaybackMessage(
      hasDedicatedAudio
        ? ""
        : `${PLAYBACK_MODES.find((m) => m.key === nextMode)?.label} audio is not rendered yet. Playing the full track while showing the abridged text.`
    );
  }

  // When the active source changes (mode switch / dual-track), swap it in the
  // player, preserving position.
  useEffect(() => {
    if (!data || !activeAudioUrl || !isCurrentTrack) return;
    if (player.track?.audioUrl !== activeAudioUrl) {
      player.swapSource(activeAudioUrl, activeAtmosphereUrl);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeAudioUrl, activeAtmosphereUrl]);

  const transcript = playbackAssets?.[playbackMode].transcript ?? data?.episode.transcript ?? null;
  const transcriptCues = data?.episode.transcriptCues ?? null;

  /* ── Focus / Sleep modes ───────────────────────────────────────────── */

  function toggleFocusMode() {
    const entering = !isFocusMode;
    setIsFocusMode(entering);
    if (entering) {
      setIsSleepMode(false);
      player.setAutoAdvance(true);
      if (player.playbackRate < 1.25) player.setRate(1.25);
    } else {
      player.setAutoAdvance(false);
    }
  }

  function toggleSleepMode() {
    const entering = !isSleepMode;
    setIsSleepMode(entering);
    if (entering) {
      setIsFocusMode(false);
      player.setAutoAdvance(false);
      prevRateRef.current = player.playbackRate;
      player.setRate(0.65);
    } else {
      player.setRate(prevRateRef.current);
    }
  }

  // Sleep Mode dim screen after 5 s idle.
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

  /* ── Sleep-position prompt ("you fell asleep at…") ─────────────────── */

  const handleSleepPrompt = useCallback(
    async (action: "backup" | "here") => {
      if (!data?.progress?.sleepPosition) return;
      const sp = data.progress.sleepPosition;
      const target = action === "backup" ? Math.max(0, sp - 300) : sp;
      claimPlayer();
      player.seek(target);
      setShowSleepPrompt(false);
      await fetch("/api/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookId: data.episode.bookId,
          episodeId: data.episode.id,
          positionSeconds: Math.round(target),
          sleepPosition: null,
        }),
      });
    },
    [data, player, claimPlayer]
  );

  /* ── Voice ─────────────────────────────────────────────────────────── */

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
      setVoiceMessage(
        error instanceof Error
          ? `Saved for this book. ${error.message}.`
          : "Saved for this book; account default not updated."
      );
    } finally {
      setVoiceSaving(false);
    }
  }

  /* ── Quick highlight ───────────────────────────────────────────────── */

  async function saveQuickHighlight() {
    if (!data) return;
    setSavingQuickHighlight(true);
    setQuickHighlightMessage("");
    try {
      const pos = Math.round(player.currentTime);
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
      if (!res.ok) throw new Error(body.error || "Failed to save highlight");
      setQuickHighlightMessage("Highlighted!");
      setTimeout(() => setQuickHighlightMessage(""), 2500);
    } catch (error) {
      setQuickHighlightMessage(error instanceof Error ? error.message : "Failed to highlight");
    } finally {
      setSavingQuickHighlight(false);
    }
  }

  /* ── Keyboard shortcuts ────────────────────────────────────────────── */

  useEffect(() => {
    const INTERACTIVE = new Set(["INPUT", "TEXTAREA", "SELECT", "BUTTON", "A"]);
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (INTERACTIVE.has(target.tagName) || target.isContentEditable) return;
      switch (e.key) {
        case " ":
        case "k":
          e.preventDefault();
          player.toggle();
          break;
        case "ArrowLeft":
          e.preventDefault();
          player.skip(e.shiftKey ? -30 : -15);
          break;
        case "ArrowRight":
          e.preventDefault();
          player.skip(e.shiftKey ? 30 : 30);
          break;
        case ",":
        case "<":
          e.preventDefault();
          player.setRate(player.playbackRate - 0.1);
          break;
        case ".":
        case ">":
          e.preventDefault();
          player.setRate(player.playbackRate + 0.1);
          break;
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [player]);

  /* ── Render ────────────────────────────────────────────────────────── */

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-obsidian">
        <div className="animate-pulse text-sm text-stone-mid">Loading…</div>
      </div>
    );
  }
  if (!user) return null;

  const ep = data?.episode;
  const artSrc = ep ? ep.imageUrl ?? ep.bookCoverImageUrl : null;

  return (
    <div className="min-h-screen bg-obsidian text-stone">
      <AppNav active="library" />

      {pageLoading ? (
        <main className="mx-auto max-w-3xl px-4 py-10">
          <div className="animate-pulse space-y-6">
            <div className="mx-auto h-64 w-64 rounded-2xl bg-graphite" />
            <div className="mx-auto h-8 w-2/3 rounded bg-graphite" />
            <div className="mx-auto h-4 w-1/3 rounded bg-graphite" />
          </div>
        </main>
      ) : pageError || !data || !ep ? (
        <main className="mx-auto max-w-3xl px-4 py-10">
          <div className="rounded-lg border border-red-400/20 bg-obsidian-surface p-8 text-center">
            <h1 className="mb-3 font-serif text-2xl font-semibold">
              Couldn&apos;t load this episode
            </h1>
            <p className="text-sm text-red-300">{pageError || "Unknown error"}</p>
          </div>
        </main>
      ) : (
        <>
          {/* ── Focal listening surface ──────────────────────────────── */}
          <section className="relative overflow-hidden">
            {/* Blurred artwork backdrop */}
            {artSrc && (
              <div
                aria-hidden
                className="absolute inset-0 scale-110 bg-cover bg-center opacity-25 blur-3xl saturate-[1.1]"
                style={{ backgroundImage: `url(${artSrc})` }}
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-b from-obsidian/40 via-obsidian/70 to-obsidian" />

            <div className="relative mx-auto max-w-3xl px-4 pb-10 pt-6 md:px-6">
              <div className="mb-6 flex items-center justify-between">
                <Link
                  href={`/app/library/${params.bookId}`}
                  className="inline-flex items-center gap-1.5 text-sm text-stone-mid transition-colors hover:text-stone"
                >
                  <ArrowLeft size={16} />
                  {ep.bookTitle}
                </Link>
                {ep.mustRead && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber/20 bg-amber/10 px-3 py-1 text-[10px] uppercase tracking-widest text-amber">
                    <Star size={11} /> Must read
                  </span>
                )}
              </div>

              {/* Sleep position banner */}
              {showSleepPrompt && data.progress?.sleepPosition ? (
                <div className="mb-6 flex flex-wrap items-center gap-4 rounded-lg border border-amber/30 bg-obsidian-surface/90 px-5 py-4 backdrop-blur">
                  <p className="min-w-0 flex-1 text-sm text-stone">
                    <Moon size={14} className="mr-1.5 inline-block align-[-2px] text-amber" />
                    You fell asleep at <strong>{formatTime(data.progress.sleepPosition)}</strong> —
                    want to back up a few minutes?
                  </p>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleSleepPrompt("backup")}
                      className="rounded bg-amber px-3 py-1.5 text-xs font-semibold text-obsidian transition-colors hover:bg-amber-light"
                    >
                      Back up 5 min
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSleepPrompt("here")}
                      className="rounded bg-graphite px-3 py-1.5 text-xs text-stone transition-colors hover:bg-obsidian-high"
                    >
                      Resume from here
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowSleepPrompt(false)}
                      aria-label="Dismiss sleep prompt"
                      className="text-stone-mid transition-colors hover:text-stone"
                    >
                      <XIcon size={16} />
                    </button>
                  </div>
                </div>
              ) : null}

              {/* Artwork + title */}
              <div className="flex flex-col items-center text-center">
                <Artwork
                  src={artSrc}
                  title={ep.bookTitle}
                  author={ep.bookAuthor}
                  className="h-56 w-56 shadow-2xl shadow-black/50 md:h-72 md:w-72"
                  rounded="rounded-2xl"
                />
                <p className="mt-7 text-xs font-medium uppercase tracking-[0.2em] text-amber">
                  Episode {ep.episodeNumber}
                  {ep.chapterRef ? ` · ${ep.chapterRef}` : ""}
                </p>
                <h1 className="mt-2 max-w-xl font-serif text-2xl font-bold leading-tight md:text-4xl">
                  {ep.title}
                </h1>
                <p className="mt-2 text-sm text-stone-mid">
                  {ep.bookAuthor}
                  {ep.durationSeconds ? ` · ${Math.round(ep.durationSeconds / 60)} min` : ""}
                </p>
              </div>

              {/* Transport */}
              <div className="mx-auto mt-8 max-w-xl">
                {activeAudioUrl ? (
                  <div onClickCapture={claimPlayer}>
                    <Transport mustRead={ep.mustRead} />
                  </div>
                ) : (
                  <p className="text-center text-sm text-stone-mid">
                    Audio is not ready for this episode yet.
                  </p>
                )}

                {/* Slim secondary row */}
                {activeAudioUrl && (
                  <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSheetOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-graphite px-4 py-1.5 text-xs text-stone-mid transition-colors hover:border-stone-mid hover:text-stone"
                    >
                      {player.playbackRate.toFixed(1)}× · {getVoiceByKey(selectedVoice).label} ·{" "}
                      {PLAYBACK_MODES.find((m) => m.key === playbackMode)?.label}
                      <ChevronDown size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={toggleFocusMode}
                      aria-pressed={isFocusMode}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-1.5 text-xs transition-colors ${
                        isFocusMode
                          ? "border-amber/40 bg-amber/15 text-amber"
                          : "border-graphite text-stone-mid hover:text-stone"
                      }`}
                    >
                      <FocusIcon size={13} /> Focus
                    </button>
                    <button
                      type="button"
                      onClick={toggleSleepMode}
                      aria-pressed={isSleepMode}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-1.5 text-xs transition-colors ${
                        isSleepMode
                          ? "border-stone-mid/40 bg-stone-mid/15 text-stone"
                          : "border-graphite text-stone-mid hover:text-stone"
                      }`}
                    >
                      <Moon size={13} /> Sleep
                    </button>
                    {user.tier === "pro" && (
                      <button
                        type="button"
                        onClick={() => void saveQuickHighlight()}
                        disabled={savingQuickHighlight}
                        className="inline-flex items-center gap-1.5 rounded-full border border-graphite px-4 py-1.5 text-xs text-stone-mid transition-colors hover:text-stone disabled:opacity-40"
                      >
                        <Highlighter size={13} />
                        {quickHighlightMessage || "Highlight"}
                      </button>
                    )}
                    {player.sleepTimerLabel && (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber/30 bg-amber/10 px-3 py-1.5 text-[11px] uppercase tracking-widest text-amber tabular-nums">
                        <Moon size={11} />
                        {player.sleepRemainingMs !== null
                          ? `${formatTimeClock(Math.ceil(player.sleepRemainingMs / 1000))}`
                          : "Ends with episode"}
                      </span>
                    )}
                  </div>
                )}

                {playbackMessage && (
                  <p className="mt-4 text-center text-xs text-stone-mid">{playbackMessage}</p>
                )}

                {(isFocusMode || isSleepMode) && (
                  <p className="mt-4 text-center text-xs text-stone-mid">
                    {isFocusMode
                      ? "Focus mode — panels hidden, auto-advance on."
                      : "Sleep mode — slowed playback, screen dims when idle."}
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* ── Reading layer ────────────────────────────────────────── */}
          <main className="mx-auto max-w-5xl px-4 pb-28 md:px-6">
            <section className="grid grid-cols-1 gap-8 lg:grid-cols-[2fr,1fr]">
              <div className="rounded-lg border border-graphite bg-obsidian-surface p-6 md:p-8">
                <div className="mb-5 flex items-center justify-between gap-4">
                  <h2 className="font-serif text-xl font-semibold">Transcript</h2>
                  <p className="text-xs uppercase tracking-widest text-stone-mid">
                    {PLAYBACK_MODES.find((m) => m.key === playbackMode)?.label} depth
                  </p>
                </div>
                <InteractiveTranscript cues={transcriptCues} fallbackText={transcript} />
              </div>

              {!isFocusMode && !isSleepMode && (
                <aside className="space-y-6">
                  <div className="rounded-lg border border-graphite bg-obsidian-surface p-6">
                    <h2 className="mb-4 font-serif text-xl font-semibold">Commentary</h2>
                    <p className="whitespace-pre-wrap text-sm leading-7 text-stone-mid">
                      {ep.commentary || "Commentary for this episode is awaiting review."}
                    </p>
                    {ep.commentary && ep.commentaryDisclaimer && (
                      <p className="mt-4 border-t border-graphite pt-3 text-[11px] leading-5 text-stone-deep">
                        {ep.commentaryDisclaimer}
                      </p>
                    )}
                  </div>

                  {ep.mostQuotedPassages.length > 0 && (
                    <div className="rounded-lg border border-graphite bg-obsidian-surface p-6">
                      <h2 className="mb-4 font-serif text-xl font-semibold">Most quoted</h2>
                      <div className="space-y-4">
                        {ep.mostQuotedPassages.map((passage) => (
                          <blockquote key={passage} className="border-l-2 border-amber/40 pl-4">
                            <p className="font-serif text-sm leading-7 text-stone">
                              &ldquo;{passage}&rdquo;
                            </p>
                            <footer className="mt-2 text-[11px] uppercase tracking-widest text-stone-mid">
                              {ep.bookAuthor} · Episode {ep.episodeNumber}
                            </footer>
                          </blockquote>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="rounded-lg border border-graphite bg-obsidian-surface p-6">
                    <h2 className="mb-4 font-serif text-xl font-semibold">Navigation</h2>
                    <div className="grid grid-cols-2 gap-3">
                      {data.navigation.previousEpisodeId ? (
                        <Link
                          href={`/app/library/${params.bookId}/episodes/${data.navigation.previousEpisodeId}`}
                          className="rounded bg-graphite px-4 py-3 text-center text-sm font-medium text-stone transition-colors hover:bg-obsidian-high"
                        >
                          Previous
                        </Link>
                      ) : (
                        <span className="rounded bg-obsidian px-4 py-3 text-center text-sm font-medium text-stone-deep">
                          Previous
                        </span>
                      )}
                      {data.navigation.nextEpisodeId ? (
                        <Link
                          href={`/app/library/${params.bookId}/episodes/${data.navigation.nextEpisodeId}`}
                          className="rounded bg-amber px-4 py-3 text-center text-sm font-semibold text-obsidian transition-colors hover:bg-amber-light"
                        >
                          Next
                        </Link>
                      ) : (
                        <span className="rounded bg-obsidian px-4 py-3 text-center text-sm font-medium text-stone-deep">
                          Next
                        </span>
                      )}
                    </div>
                  </div>

                  {user.tier === "pro" && (
                    <CapturePanels bookId={ep.bookId} episodeId={ep.id} />
                  )}
                </aside>
              )}
            </section>
          </main>

          {/* Options bottom sheet */}
          <OptionsSheet
            open={sheetOpen}
            onClose={() => setSheetOpen(false)}
            playbackMode={playbackMode}
            onPlaybackModeChange={handlePlaybackModeChange}
            audioAvailability={audioAvailability}
            selectedVoice={selectedVoice}
            onVoiceSelect={(v) => void handleVoiceSelect(v)}
            voiceSaving={voiceSaving}
            voiceMessage={voiceMessage}
            isDualTrack={isDualTrack}
            commentaryMode={commentaryMode}
            onCommentaryModeChange={setCommentaryMode}
            hasCommentaryTrack={hasCommentary}
          />
        </>
      )}

      {/* Sleep Mode: dim overlay after 5 s of inactivity */}
      {isSleepMode && sleepScreenActive && (
        <div
          className="fixed inset-0 z-50 flex cursor-pointer items-center justify-center bg-black"
          onClick={() => setSleepScreenActive(false)}
          role="button"
          tabIndex={0}
          aria-label="Tap to wake screen"
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") setSleepScreenActive(false);
          }}
        >
          <p className="select-none text-sm text-white/10">Tap to wake</p>
        </div>
      )}
    </div>
  );
}
