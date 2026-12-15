/**
 * Decide an episode's playable audio and status after narration, optional
 * atmosphere, and the optional mix.
 *
 * Good narration is always publishable: if atmosphere or the mix failed (SFX
 * quota, ElevenLabs outage) the episode falls back to the narration as its full
 * audio and is `ready`; the failure is kept in `errorMessage` so it stays
 * visible. Only missing narration is an `audio_error`.
 */
export interface EpisodeAudioOutcome {
  audioUrlFull: string | null;
  status: "ready" | "audio_error";
  errorMessage: string | null;
  publishedAt: Date | null;
}

export function resolveEpisodeAudio(input: {
  narrationUrl: string | null;
  /** The mixed file, or null if no mix was attempted or it failed. */
  mixedUrl: string | null;
  /** First problem encountered along the way (narration, atmosphere or mix). */
  errorMessage: string | null;
  now?: Date;
}): EpisodeAudioOutcome {
  const audioUrlFull = input.mixedUrl ?? input.narrationUrl;
  if (!audioUrlFull) {
    return {
      audioUrlFull: null,
      status: "audio_error",
      errorMessage: input.errorMessage ?? "Narration missing.",
      publishedAt: null,
    };
  }
  return {
    audioUrlFull,
    status: "ready",
    errorMessage: input.mixedUrl ? null : input.errorMessage,
    publishedAt: input.now ?? new Date(),
  };
}
