/**
 * GET  /api/account/feed-token?bookId=N  → { feedUrl } (creates the key on first use)
 * POST /api/account/feed-token?bookId=N  → rotate: revokes the old key, returns the new feedUrl
 *
 * Pro only (tier read from the DB, not the JWT). The feed URL embeds a secret
 * key so podcast apps — bassed, Apple Podcasts, Overcast — can subscribe
 * without a cookie. Rotating breaks every existing subscription by design.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api-auth";
import { getProfileFromSession } from "@/lib/user-profile";
import { getOrCreateFeedKey, rotateFeedKey, withFeedKey } from "@/lib/feed-token";
import { getSetting } from "@/lib/settings";

async function handle(req: NextRequest, rotate: boolean) {
  const { session, response } = await requireAuth();
  if (response) return response;

  const profile = await getProfileFromSession(session);
  if (!profile) {
    return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }
  if (profile.tier !== "pro") {
    return NextResponse.json(
      { error: "Private podcast feeds require Pro", requiresUpgrade: true },
      { status: 403 }
    );
  }

  const bookId = Number(req.nextUrl.searchParams.get("bookId"));
  if (!Number.isInteger(bookId) || bookId <= 0) {
    return NextResponse.json({ error: "Invalid bookId" }, { status: 400 });
  }

  const key = rotate ? await rotateFeedKey(profile.id) : await getOrCreateFeedKey(profile.id);
  const baseUrl = ((await getSetting("PODCAST_FEED_BASE_URL")) ?? req.nextUrl.origin).replace(/\/$/, "");
  const res = NextResponse.json({
    feedUrl: withFeedKey(`${baseUrl}/api/podcast/feed/${bookId}`, key),
  });
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}

export async function GET(req: NextRequest) {
  return handle(req, false);
}

export async function POST(req: NextRequest) {
  return handle(req, true);
}
