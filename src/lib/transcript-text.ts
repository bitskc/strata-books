import { shouldServeCommentary } from "@/lib/commentary";

interface TranscriptEpisode {
  episodeNumber: number;
  title: string;
  transcript: string | null;
  commentary: string | null;
  commentaryStatus: string | null;
  mostQuotedPassages: string | null;
}

/**
 * Plain-text transcript for the Podcast 2.0 <podcast:transcript> tag. The
 * COMMENTARY section is included only when a human approved it — the same
 * trust gate the web player applies.
 */
export function buildTranscriptText(
  book: { title: string; author: string } | null | undefined,
  ep: TranscriptEpisode
): string {
  const parts: string[] = [];

  if (book) {
    parts.push(`${book.title} by ${book.author}`);
    parts.push(`Episode ${ep.episodeNumber}: ${ep.title}`);
    parts.push("=".repeat(60));
    parts.push("");
  }

  if (ep.transcript) {
    parts.push("NARRATION", "-".repeat(40), ep.transcript.trim(), "");
  }

  if (shouldServeCommentary(ep.commentaryStatus, ep.commentary)) {
    parts.push("COMMENTARY", "-".repeat(40), (ep.commentary as string).trim(), "");
  }

  if (ep.mostQuotedPassages) {
    parts.push("NOTABLE PASSAGES", "-".repeat(40), ep.mostQuotedPassages.trim(), "");
  }

  return parts.join("\n");
}
