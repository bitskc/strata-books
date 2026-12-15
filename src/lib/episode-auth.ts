import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getProfileFromSession } from "@/lib/user-profile";
import { canAccessEpisode, isFreePreview, type Tier } from "@/lib/episode-access";
import { feedKeyFrom, resolveFeedKey } from "@/lib/feed-token";

/**
 * Gate for anything that exposes a Pro episode's content (audio, chapters,
 * transcript). Free-preview episodes are public. Otherwise the caller needs a
 * Pro DB tier, via either a session cookie (the web app) or a private feed
 * key (podcast apps, which cannot send cookies). Returns an error response to
 * send, or null when access is granted.
 */
export async function authorizeEpisode(
  req: NextRequest,
  episodeIndex: number
): Promise<NextResponse | null> {
  if (isFreePreview(episodeIndex)) return null;

  let tier: Tier | null = null;
  const session = await getSession();
  if (session) {
    tier = (await getProfileFromSession(session))?.tier ?? null;
  } else {
    const access = await resolveFeedKey(feedKeyFrom(req));
    if (access.kind !== "valid") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    tier = access.tier;
  }

  if (!canAccessEpisode(episodeIndex, tier)) {
    return NextResponse.json(
      { error: "This episode requires Pro", requiresUpgrade: true },
      { status: 403 }
    );
  }
  return null;
}
