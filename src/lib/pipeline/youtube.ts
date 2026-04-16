/**
 * YouTube chapter marker utilities.
 *
 * YouTube chapters format rules:
 *  - First chapter must start at 0:00
 *  - At least 3 chapters required for YouTube to recognize the feature
 *  - Format: "H:MM:SS Title" or "M:SS Title"
 *  - Paste the list into the video description
 */

/** Format seconds as M:SS or H:MM:SS YouTube timestamp string */
export function formatYouTubeTimestamp(totalSeconds: number): string {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${m}:${String(s).padStart(2, "0")}`;
}

/**
 * Generate YouTube chapter markers for a single episode upload.
 * Sections: (Intro?) → Narration → Commentary → (Outro?)
 *
 * YouTube requires ≥3 chapters, so short episodes with only narration+commentary
 * get an extra "End" marker to satisfy the minimum.
 */
export function generateEpisodeYouTubeChapters(episode: {
  title: string;
  durationNarrationSecs: number | null;
  durationCommentarySecs: number | null;
  durationIntroSecs?: number | null;
  durationOutroSecs?: number | null;
  durationSeconds?: number | null;
}): string {
  const lines: string[] = [];
  let cursor = 0;

  if (episode.durationIntroSecs) {
    lines.push(`${formatYouTubeTimestamp(cursor)} Intro`);
    cursor += episode.durationIntroSecs;
  }

  // Narration
  lines.push(`${formatYouTubeTimestamp(cursor)} ${episode.title}`);
  if (episode.durationNarrationSecs) {
    cursor += episode.durationNarrationSecs;
  }

  // Commentary
  if (episode.durationCommentarySecs) {
    lines.push(`${formatYouTubeTimestamp(cursor)} Commentary`);
    cursor += episode.durationCommentarySecs;
  }

  if (episode.durationOutroSecs) {
    lines.push(`${formatYouTubeTimestamp(cursor)} Outro`);
    cursor += episode.durationOutroSecs;
  }

  // YouTube needs ≥3 chapters; add an "End" marker if we're short
  if (lines.length < 3) {
    const total = episode.durationSeconds ?? cursor;
    if (total > cursor) {
      lines.push(`${formatYouTubeTimestamp(total)} End`);
    }
  }

  return lines.join("\n");
}

/**
 * Generate YouTube chapter markers for a full-book upload (single video,
 * all episodes concatenated). Each episode becomes one chapter.
 * Episodes with no durationSeconds are given 0 width (still listed).
 */
export function generateBookYouTubeChapters(
  bookTitle: string,
  eps: Array<{
    episodeNumber: number;
    title: string;
    durationSeconds: number | null;
  }>
): string {
  const lines: string[] = [];
  let cursor = 0;

  for (const ep of eps) {
    lines.push(
      `${formatYouTubeTimestamp(cursor)} Ep ${ep.episodeNumber}: ${ep.title}`
    );
    cursor += ep.durationSeconds ?? 0;
  }

  // If fewer than 3 episodes, YouTube won't show chapters — note this
  if (lines.length < 3) {
    lines.push(
      `# Note: YouTube requires at least 3 chapters. Add more episodes or split into sections.`
    );
  }

  return lines.join("\n");
}
