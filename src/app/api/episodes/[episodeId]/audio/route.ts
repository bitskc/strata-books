import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { episodes } from "../../../../../../shared/schema";
import { getSession } from "@/lib/auth";
import { getProfileFromSession } from "@/lib/user-profile";
import {
  canAccessEpisode,
  getEpisodePosition,
  isFreePreview,
} from "@/lib/episode-access";
import {
  getStorage,
  normalizeAudioKey,
  isExternalUrl,
  isAudioVariant,
  type AudioVariant,
} from "@/lib/storage/index";

// Map an audio variant to its episode column.
const VARIANT_COLUMN: Record<AudioVariant, keyof typeof episodes.$inferSelect> = {
  full: "audioUrlFull",
  narration: "audioUrlNarration",
  atmosphere: "audioUrlAtmosphere",
  standard: "audioUrlStandard",
  essentials: "audioUrlEssentials",
  highlights: "audioUrlHighlights",
};

const SIGNED_URL_TTL_SEC = 300;

function parseRange(header: string | null): { start: number; end?: number } | null {
  if (!header) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m) return null;
  const [, startStr, endStr] = m;
  if (startStr === "" && endStr === "") return null;
  if (startStr === "") {
    // suffix range "bytes=-N" → last N bytes; let the driver clamp via end.
    return { start: 0 }; // simplified: serve from 0 (players re-request precisely)
  }
  const start = parseInt(startStr, 10);
  const end = endStr === "" ? undefined : parseInt(endStr, 10);
  return { start, end };
}

/**
 * GET /api/episodes/[episodeId]/audio?variant=full
 *
 * The paywall's teeth: free-preview episodes stream to anyone; Pro episodes
 * require an authenticated Pro session (tier read from the DB, not the JWT).
 * Supabase → 302 to a short-lived signed URL; local → proxied bytes (Range).
 */
export async function GET(req: NextRequest, props: { params: Promise<{ episodeId: string }> }) {
  const params = await props.params;
  const episodeId = Number(params.episodeId);
  if (!Number.isInteger(episodeId) || episodeId <= 0) {
    return NextResponse.json({ error: "Invalid episodeId" }, { status: 400 });
  }

  const variantParam = req.nextUrl.searchParams.get("variant") ?? "full";
  if (!isAudioVariant(variantParam)) {
    return NextResponse.json({ error: "Invalid audio variant" }, { status: 400 });
  }
  const variant = variantParam;

  const position = await getEpisodePosition(episodeId);
  if (!position) {
    return NextResponse.json({ error: "Episode not found" }, { status: 404 });
  }

  // Entitlement — free preview is public; otherwise require a Pro DB tier.
  if (!isFreePreview(position.episodeIndex)) {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const profile = await getProfileFromSession(session);
    const tier = profile?.tier ?? null;
    if (!canAccessEpisode(position.episodeIndex, tier)) {
      return NextResponse.json(
        { error: "This episode requires Pro", requiresUpgrade: true },
        { status: 403 }
      );
    }
  }

  // Resolve the stored reference for this variant.
  const [ep] = await db.select().from(episodes).where(eq(episodes.id, episodeId)).limit(1);
  if (!ep) {
    return NextResponse.json({ error: "Episode not found" }, { status: 404 });
  }
  const stored = ep[VARIANT_COLUMN[variant]] as string | null;

  // Pass through external URLs unchanged (e.g. already-hosted audio).
  if (isExternalUrl(stored)) {
    return NextResponse.redirect(stored as string, 302);
  }

  const key = normalizeAudioKey(stored);
  if (!key) {
    return NextResponse.json({ error: "Audio not available" }, { status: 404 });
  }

  const storage = getStorage();

  // Preferred path: redirect to a short-lived signed URL (Supabase/R2).
  const signed = await storage.getSignedUrl(key, SIGNED_URL_TTL_SEC);
  if (signed) {
    const res = NextResponse.redirect(signed, 302);
    // Never let a shared cache hold a Pro user's signed URL.
    res.headers.set("Cache-Control", "private, no-store");
    return res;
  }

  // Fallback: proxy bytes (local driver), honoring Range for seeking.
  const range = parseRange(req.headers.get("range"));
  const obj = await storage.getObject(key, range ?? undefined);
  if (!obj) {
    return NextResponse.json({ error: "Audio not available" }, { status: 404 });
  }

  if (obj.status === 206 && obj.contentLength === 0 && obj.contentRange?.startsWith("bytes */")) {
    return new NextResponse(null, {
      status: 416,
      headers: { "Content-Range": obj.contentRange, "Accept-Ranges": "bytes" },
    });
  }

  const headers = new Headers({
    "Content-Type": obj.contentType,
    "Content-Length": String(obj.contentLength),
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, max-age=0, no-store",
  });
  if (obj.contentRange) headers.set("Content-Range", obj.contentRange);

  return new NextResponse(new Uint8Array(obj.body), { status: obj.status, headers });
}
