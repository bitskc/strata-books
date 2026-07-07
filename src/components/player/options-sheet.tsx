"use client";

/**
 * Bottom sheet for everything that is NOT the focal listening surface:
 * abridgment depth, narration voice, sleep timer, speed, dual-track mix.
 * One tap away instead of 14 controls on one screen.
 */

import { useEffect } from "react";
import { usePlayer } from "@/lib/player-context";
import { formatTimeClock } from "@/lib/format";
import { X, Check } from "@/components/icons";
import {
  VOICE_OPTIONS,
  type PreferredVoice,
} from "@/lib/voice-options";

export type PlaybackMode = "full" | "standard" | "essentials" | "highlights";

export const PLAYBACK_MODES: Array<{
  key: PlaybackMode;
  label: string;
  description: string;
}> = [
  { key: "full", label: "Full", description: "Complete text, full pacing." },
  { key: "standard", label: "Standard", description: "Minor trims, full arc intact." },
  { key: "essentials", label: "Essentials", description: "Core narrative and main turns." },
  { key: "highlights", label: "Highlights", description: "Landmark passages only." },
];

interface OptionsSheetProps {
  open: boolean;
  onClose: () => void;
  playbackMode: PlaybackMode;
  onPlaybackModeChange: (mode: PlaybackMode) => void;
  audioAvailability: Record<PlaybackMode, boolean>;
  selectedVoice: PreferredVoice;
  onVoiceSelect: (voice: PreferredVoice) => void;
  voiceSaving: boolean;
  voiceMessage: string;
  isDualTrack: boolean;
  commentaryMode: "guided" | "narration-only";
  onCommentaryModeChange: (mode: "guided" | "narration-only") => void;
  hasCommentaryTrack: boolean;
}

export function OptionsSheet({
  open,
  onClose,
  playbackMode,
  onPlaybackModeChange,
  audioAvailability,
  selectedVoice,
  onVoiceSelect,
  voiceSaving,
  voiceMessage,
  isDualTrack,
  commentaryMode,
  onCommentaryModeChange,
  hasCommentaryTrack,
}: OptionsSheetProps) {
  const player = usePlayer();

  // Close on Escape.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Playback options">
      {/* Scrim */}
      <button
        type="button"
        aria-label="Close options"
        onClick={onClose}
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
      />

      {/* Sheet */}
      <div className="absolute inset-x-0 bottom-0 max-h-[85vh] overflow-y-auto rounded-t-2xl border-t border-graphite bg-obsidian-surface pb-safe">
        <div className="mx-auto max-w-2xl px-6 py-6">
          <div className="mb-6 flex items-center justify-between">
            <div className="mx-auto h-1 w-10 rounded-full bg-graphite absolute left-1/2 top-3 -translate-x-1/2" />
            <h2 className="font-serif text-lg text-stone">Listening options</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex h-8 w-8 items-center justify-center rounded-full text-stone-mid hover:text-stone"
            >
              <X size={18} />
            </button>
          </div>

          {/* Depth (abridgment) */}
          <section className="mb-7">
            <h3 className="mb-3 text-xs font-medium uppercase tracking-widest text-stone-mid">Depth</h3>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {PLAYBACK_MODES.map((mode) => {
                const active = playbackMode === mode.key;
                const hasAudio = mode.key === "full" || audioAvailability[mode.key];
                return (
                  <button
                    key={mode.key}
                    type="button"
                    onClick={() => onPlaybackModeChange(mode.key)}
                    aria-pressed={active}
                    className={`rounded-lg border px-3 py-2.5 text-left transition-colors ${
                      active ? "border-amber bg-amber/10" : "border-graphite bg-obsidian hover:border-stone-mid"
                    }`}
                  >
                    <span className={`block text-sm font-medium ${active ? "text-amber" : "text-stone"}`}>
                      {mode.label}
                    </span>
                    <span className="mt-0.5 block text-[11px] leading-4 text-stone-mid">
                      {hasAudio ? mode.description : "Text only for now"}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Commentary mode (guided vs narration-only) */}
          {hasCommentaryTrack && playbackMode === "full" && (
            <section className="mb-7">
              <h3 className="mb-3 text-xs font-medium uppercase tracking-widest text-stone-mid">Commentary</h3>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onCommentaryModeChange("guided")}
                  aria-pressed={commentaryMode === "guided"}
                  className={`rounded-lg border px-3 py-2.5 text-left transition-colors ${
                    commentaryMode === "guided" ? "border-amber bg-amber/10" : "border-graphite bg-obsidian hover:border-stone-mid"
                  }`}
                >
                  <span className={`block text-sm font-medium ${commentaryMode === "guided" ? "text-amber" : "text-stone"}`}>
                    Guided
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-4 text-stone-mid">
                    Narration + expert commentary
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onCommentaryModeChange("narration-only")}
                  aria-pressed={commentaryMode === "narration-only"}
                  className={`rounded-lg border px-3 py-2.5 text-left transition-colors ${
                    commentaryMode === "narration-only" ? "border-amber bg-amber/10" : "border-graphite bg-obsidian hover:border-stone-mid"
                  }`}
                >
                  <span className={`block text-sm font-medium ${commentaryMode === "narration-only" ? "text-amber" : "text-stone"}`}>
                    Narration only
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-4 text-stone-mid">
                    Just the story, no commentary
                  </span>
                </button>
              </div>
            </section>
          )}

          {/* Voice */}
          <section className="mb-7">
            <h3 className="mb-3 text-xs font-medium uppercase tracking-widest text-stone-mid">Narration voice</h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {VOICE_OPTIONS.map((voice) => {
                const active = selectedVoice === voice.key;
                return (
                  <button
                    key={voice.key}
                    type="button"
                    onClick={() => onVoiceSelect(voice.key)}
                    disabled={voiceSaving}
                    aria-pressed={active}
                    className={`flex items-center justify-between rounded-lg border px-3 py-2.5 text-left transition-colors disabled:opacity-60 ${
                      active ? "border-amber bg-amber/10" : "border-graphite bg-obsidian hover:border-stone-mid"
                    }`}
                  >
                    <span>
                      <span className={`block text-sm font-medium ${active ? "text-amber" : "text-stone"}`}>
                        {voice.label}
                      </span>
                      <span className="mt-0.5 block text-[11px] text-stone-mid">{voice.subtitle}</span>
                    </span>
                    {active && <Check size={16} className="text-amber" />}
                  </button>
                );
              })}
            </div>
            {voiceMessage && <p className="mt-2 text-[11px] text-stone-mid">{voiceMessage}</p>}
          </section>

          {/* Sleep timer */}
          <section className="mb-7">
            <h3 className="mb-3 text-xs font-medium uppercase tracking-widest text-stone-mid">Sleep timer</h3>
            <div className="flex flex-wrap items-center gap-2">
              {([15, 30, 45, 0] as const).map((min) => {
                const label = min === 0 ? "End of episode" : `${min} min`;
                const active =
                  player.sleepTimerLabel === (min === 0 ? "End of episode" : `${min}m`);
                return (
                  <button
                    key={min}
                    type="button"
                    onClick={() => player.setSleepTimer(active ? null : min)}
                    aria-pressed={active}
                    className={`rounded-full border px-4 py-1.5 text-sm transition-colors ${
                      active
                        ? "border-amber/40 bg-amber/15 text-amber"
                        : "border-graphite text-stone-mid hover:text-stone"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
              {player.sleepRemainingMs !== null && (
                <span className="text-xs uppercase tracking-widest text-amber tabular-nums">
                  {formatTimeClock(Math.ceil(player.sleepRemainingMs / 1000))} left
                </span>
              )}
            </div>
          </section>

          {/* Speed */}
          <section className="mb-7">
            <h3 className="mb-3 text-xs font-medium uppercase tracking-widest text-stone-mid">Speed</h3>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => player.setRate(player.playbackRate - 0.1)}
                disabled={player.playbackRate <= 0.5}
                aria-label="Decrease speed"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-graphite text-lg text-stone-mid transition-colors hover:text-stone disabled:opacity-30"
              >
                −
              </button>
              <button
                type="button"
                onClick={() => player.setRate(1)}
                title="Reset to 1×"
                className="min-w-[64px] rounded-lg px-3 py-1.5 text-center text-base font-semibold text-amber tabular-nums transition-colors hover:text-stone"
              >
                {player.playbackRate.toFixed(1)}×
              </button>
              <button
                type="button"
                onClick={() => player.setRate(player.playbackRate + 0.1)}
                disabled={player.playbackRate >= 3.0}
                aria-label="Increase speed"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-graphite text-lg text-stone-mid transition-colors hover:text-stone disabled:opacity-30"
              >
                +
              </button>
            </div>
          </section>

          {/* Dual-track mix (Pro) */}
          {isDualTrack && (
            <section className="mb-2">
              <h3 className="mb-3 text-xs font-medium uppercase tracking-widest text-stone-mid">Mix</h3>
              <div className="grid grid-cols-2 gap-6">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="narration-vol" className="text-xs text-stone-mid">
                    Narration · {Math.round(player.narrationVolume * 100)}%
                  </label>
                  <input
                    id="narration-vol"
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={player.narrationVolume}
                    onChange={(e) => player.setNarrationVolume(Number(e.target.value))}
                    className="h-1.5 w-full cursor-pointer accent-amber"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="atmosphere-vol" className="text-xs text-stone-mid">
                    Atmosphere · {Math.round(player.atmosphereVolume * 100)}%
                  </label>
                  <input
                    id="atmosphere-vol"
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={player.atmosphereVolume}
                    onChange={(e) => player.setAtmosphereVolume(Number(e.target.value))}
                    className="h-1.5 w-full cursor-pointer accent-amber"
                  />
                </div>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
