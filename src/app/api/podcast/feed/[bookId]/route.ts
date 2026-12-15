/**
 * GET /api/podcast/feed/[bookId]
 *
 * Returns a Podcast 2.0 + iTunes-compatible RSS feed for a single book.
 * Each episode = one <item>.
 *
 * Subscribe in any podcast app by pasting:
 *   https://yourdomain.com/api/podcast/feed/[bookId]
 *
 * Namespaces included:
 *  - itunes:  Apple Podcasts / standard podcast directories
 *  - podcast: Podcast 2.0 (podcastindex.org) — chapters, transcripts, value
 */

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { books, episodes } from "@shared/schema";
import { eq, asc } from "drizzle-orm";
import { getSetting } from "@/lib/settings";
import { FREE_PREVIEW_COUNT } from "@/lib/episode-access";
import { commentaryExcerpt } from "@/lib/commentary";
import { feedKeyFrom, resolveFeedKey, withFeedKey } from "@/lib/feed-token";

// Escape XML special characters
function xmlEscape(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function rfc2822(date: Date | string): string {
  return new Date(date).toUTCString();
}

function formatDuration(secs: number | null): string {
  if (!secs) return "00:00:00";
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  return [h, m, s].map((v) => String(v).padStart(2, "0")).join(":");
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ bookId: string }> }
) {
  const { bookId } = await params;
  const id = parseInt(bookId, 10);
  if (isNaN(id)) {
    return new NextResponse("Invalid book ID", { status: 400 });
  }

  const [book] = await db
    .select()
    .from(books)
    .where(eq(books.id, id))
    .limit(1);

  if (!book) {
    return new NextResponse("Book not found", { status: 404 });
  }

  // The public RSS feed exposes ONLY the free-preview episodes (the first
  // FREE_PREVIEW_COUNT of the book) that are ready and actually published.
  // Pro episodes are never enumerated here — that was the paywall bypass.
  // A Pro subscriber's private feed (`?key=`, revocable) lists every published
  // episode. A supplied-but-unknown key is a hard 401 so the podcast app shows
  // an error instead of silently subscribing to the 3-episode preview. Tier is
  // read from the DB per request, so a lapsed subscription falls back to the
  // preview. LIMIT at the DB so a public request never loads an entire book,
  // and select only the columns the feed actually renders.
  const feedKey = feedKeyFrom(req);
  const access = await resolveFeedKey(feedKey);
  if (feedKey && access.kind !== "valid") {
    return new NextResponse("Invalid or revoked feed key", { status: 401 });
  }
  const privateFeed = access.kind === "valid" && access.tier === "pro";
  const urlKey = privateFeed ? feedKey : null;

  const now = new Date();
  const episodeQuery = db
      .select({
        id: episodes.id,
        episodeNumber: episodes.episodeNumber,
        title: episodes.title,
        status: episodes.status,
        publishedAt: episodes.publishedAt,
        commentary: episodes.commentary,
        commentaryStatus: episodes.commentaryStatus,
        durationSeconds: episodes.durationSeconds,
        imageUrl: episodes.imageUrl,
        audioUrlFull: episodes.audioUrlFull,
        audioUrlNarration: episodes.audioUrlNarration,
      })
      .from(episodes)
      .where(eq(episodes.bookId, id))
      .orderBy(asc(episodes.episodeNumber));
  const bookEpisodes = (
    privateFeed ? await episodeQuery : await episodeQuery.limit(FREE_PREVIEW_COUNT)
  ).filter(
    (ep) =>
      (ep.status === "ready" || ep.status === "text_ready") &&
      ep.publishedAt != null &&
      new Date(ep.publishedAt) <= now
  );

  // Load podcast settings
  const [feedTitle, feedAuthor, baseUrl, lightningAddress, v4vName, v4vAddress] =
    await Promise.all([
      getSetting("PODCAST_FEED_TITLE"),
      getSetting("PODCAST_FEED_AUTHOR"),
      getSetting("PODCAST_FEED_BASE_URL"),
      getSetting("PODCAST_LIGHTNING_ADDRESS"),
      getSetting("PODCAST_V4V_SPLIT_NAME"),
      getSetting("PODCAST_V4V_SPLIT_ADDRESS"),
    ]);

  const base = (baseUrl ?? req.nextUrl.origin).replace(/\/$/, "");
  const showTitle = feedTitle ? `${feedTitle} — ${book.title}` : book.title;
  const author = feedAuthor ?? book.author;
  const pubDate = book.createdAt ? rfc2822(book.createdAt) : rfc2822(new Date());
  const coverUrl = book.coverImageUrl ?? `${base}/icon-512.png`;

  // ── Value4Value block ────────────────────────────────────────────────────
  // Lightning address (user@domain) → type="lnaddress"
  // Raw node pubkey (hex)          → type="node" method="keysend"
  let valueBlock = "";
  if (lightningAddress) {
    const isLnAddress = lightningAddress.includes("@");
    const recipientType = isLnAddress ? "lnaddress" : "node";
    const methodAttr = isLnAddress ? "" : ` method="keysend"`;
    valueBlock = `
    <podcast:value type="lightning"${methodAttr}>
      <podcast:valueRecipient
        name="${xmlEscape(author)}"
        type="${recipientType}"
        address="${xmlEscape(lightningAddress)}"
        split="100"
      />
      ${v4vName && v4vAddress ? `
      <podcast:valueRecipient
        name="${xmlEscape(v4vName)}"
        type="${recipientType}"
        address="${xmlEscape(v4vAddress)}"
        split="1"
      />` : ""}
    </podcast:value>`;
  }

  // ── Episode items ────────────────────────────────────────────────────────
  const items = bookEpisodes.map((ep) => {
    // Free-preview audio streams through the tier-checked endpoint (public for
    // these episodes), so we never leak a raw storage path in the feed.
    const audioVariant = ep.audioUrlFull ? "full" : ep.audioUrlNarration ? "narration" : null;
    const audioUrl = audioVariant
      ? withFeedKey(`${base}/api/episodes/${ep.id}/audio?variant=${audioVariant}`, urlKey)
      : "";
    const chaptersUrl = withFeedKey(`${base}/api/podcast/chapters/${ep.id}`, urlKey);
    const transcriptUrl = withFeedKey(`${base}/api/podcast/transcript/${ep.id}`, urlKey);
    const epPubDate = ep.publishedAt ? rfc2822(ep.publishedAt) : pubDate;
    const summary =
      commentaryExcerpt(ep.commentaryStatus, ep.commentary) ??
      `Episode ${ep.episodeNumber} of ${book.title}`;

    const audioTag = audioUrl
      ? `<enclosure url="${xmlEscape(audioUrl)}" length="0" type="audio/mpeg" />`
      : `<!-- audio not yet generated -->`;

    const chaptersTag = `<podcast:chapters url="${xmlEscape(chaptersUrl)}" type="application/json+chapters" />`;
    const transcriptTag = `<podcast:transcript url="${xmlEscape(transcriptUrl)}" type="text/plain" language="en" />`;
    const episodeImageTag = ep.imageUrl
      ? `<itunes:image href="${xmlEscape(ep.imageUrl)}" />`
      : "";

    return `
    <item>
      <title>${xmlEscape(`Ep ${ep.episodeNumber}: ${ep.title}`)}</title>
      <itunes:title>${xmlEscape(ep.title)}</itunes:title>
      <description><![CDATA[${summary}]]></description>
      <itunes:summary><![CDATA[${summary}]]></itunes:summary>
      ${audioTag}
      ${episodeImageTag}
      <guid isPermaLink="false">strata-ep-${ep.id}</guid>
      <pubDate>${epPubDate}</pubDate>
      <itunes:duration>${formatDuration(ep.durationSeconds)}</itunes:duration>
      <itunes:episodeType>full</itunes:episodeType>
      <itunes:episode>${ep.episodeNumber}</itunes:episode>
      <itunes:season>1</itunes:season>
      ${chaptersTag}
      ${transcriptTag}
    </item>`;
  }).join("\n");

  // ── RSS document ─────────────────────────────────────────────────────────
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"
  xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd"
  xmlns:podcast="https://podcastindex.org/namespace/1.0"
  xmlns:content="http://purl.org/rss/1.0/modules/content/"
  xmlns:atom="http://www.w3.org/2005/Atom"
>
  <channel>
    <title>${xmlEscape(showTitle)}</title>
    <link>${xmlEscape(base)}</link>
    <description><![CDATA[${book.description ?? `A guided audio experience of ${book.title} by ${book.author}.`}]]></description>
    <language>en</language>
    <pubDate>${pubDate}</pubDate>
    <lastBuildDate>${rfc2822(new Date())}</lastBuildDate>
    <atom:link href="${xmlEscape(withFeedKey(`${base}/api/podcast/feed/${id}`, urlKey))}" rel="self" type="application/rss+xml" />
    <podcast:medium>audiobook</podcast:medium>${privateFeed ? "\n    <itunes:block>Yes</itunes:block>" : ""}

    <itunes:author>${xmlEscape(author)}</itunes:author>
    <itunes:owner>
      <itunes:name>${xmlEscape(author)}</itunes:name>
    </itunes:owner>
    <itunes:image href="${xmlEscape(coverUrl)}" />
    <image>
      <url>${xmlEscape(coverUrl)}</url>
      <title>${xmlEscape(showTitle)}</title>
      <link>${xmlEscape(base)}</link>
    </image>
    <itunes:category text="Arts">
      <itunes:category text="Books" />
    </itunes:category>
    <itunes:explicit>false</itunes:explicit>
    <itunes:type>serial</itunes:type>
    ${valueBlock}
    ${items}
  </channel>
</rss>`;

  return new NextResponse(xml.trim(), {
    status: 200,
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      // A private feed embeds a secret: never let a shared cache keep it.
      "Cache-Control": privateFeed
        ? "private, no-store"
        : "public, max-age=3600, stale-while-revalidate=86400",
      ...(privateFeed ? { "Referrer-Policy": "no-referrer" } : {}),
    },
  });
}
