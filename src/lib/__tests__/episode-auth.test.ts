import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import type * as FeedToken from "@/lib/feed-token";

const getSession = vi.fn();
const getProfileFromSession = vi.fn();
const resolveFeedKey = vi.fn();

vi.mock("@/lib/auth", () => ({ getSession: () => getSession() }));
vi.mock("@/lib/user-profile", () => ({
  getProfileFromSession: (s: unknown) => getProfileFromSession(s),
}));
vi.mock("@/lib/feed-token", async (orig) => ({
  ...(await orig<typeof FeedToken>()),
  resolveFeedKey: (k: string | null) => resolveFeedKey(k),
}));
vi.mock("@/lib/db", () => ({ db: {} }));

import { authorizeEpisode } from "@/lib/episode-auth";
import { hashFeedKey, withFeedKey } from "@/lib/feed-token";

const req = (qs = "") => new NextRequest(`https://x.test/api/episodes/1/audio${qs}`);
const PRO_INDEX = 5; // past the 3-episode free preview

beforeEach(() => {
  getSession.mockReset().mockResolvedValue(null);
  getProfileFromSession.mockReset();
  resolveFeedKey.mockReset().mockResolvedValue({ kind: "none" });
});

describe("authorizeEpisode", () => {
  it("lets anyone fetch a free-preview episode", async () => {
    expect(await authorizeEpisode(req(), 0)).toBeNull();
    expect(resolveFeedKey).not.toHaveBeenCalled();
  });

  it("rejects a Pro episode with no session and no key (401)", async () => {
    expect((await authorizeEpisode(req(), PRO_INDEX))?.status).toBe(401);
  });

  it("rejects an unknown or revoked key (401)", async () => {
    resolveFeedKey.mockResolvedValue({ kind: "invalid" });
    expect((await authorizeEpisode(req("?key=old"), PRO_INDEX))?.status).toBe(401);
  });

  it("allows a Pro episode for a valid key whose user is Pro", async () => {
    resolveFeedKey.mockResolvedValue({ kind: "valid", userId: 1, tier: "pro" });
    expect(await authorizeEpisode(req("?key=k"), PRO_INDEX)).toBeNull();
  });

  it("refuses a valid key once the subscription lapsed (403)", async () => {
    resolveFeedKey.mockResolvedValue({ kind: "valid", userId: 1, tier: "free" });
    expect((await authorizeEpisode(req("?key=k"), PRO_INDEX))?.status).toBe(403);
  });

  it("uses the DB tier for a session, not the JWT (free profile → 403)", async () => {
    getSession.mockResolvedValue({ userId: "1", tier: "pro" });
    getProfileFromSession.mockResolvedValue({ tier: "free" });
    expect((await authorizeEpisode(req(), PRO_INDEX))?.status).toBe(403);
  });

  it("allows a Pro session", async () => {
    getSession.mockResolvedValue({ userId: "1", tier: "pro" });
    getProfileFromSession.mockResolvedValue({ tier: "pro" });
    expect(await authorizeEpisode(req(), PRO_INDEX)).toBeNull();
  });
});

describe("feed key helpers", () => {
  it("withFeedKey appends with the right separator and encodes", () => {
    expect(withFeedKey("https://x/a", "k+/=")).toBe("https://x/a?key=k%2B%2F%3D");
    expect(withFeedKey("https://x/a?variant=full", "k")).toBe("https://x/a?variant=full&key=k");
    expect(withFeedKey("https://x/a", null)).toBe("https://x/a");
  });

  it("hashFeedKey is a stable 64-char hex digest", () => {
    expect(hashFeedKey("abc")).toBe(hashFeedKey("abc"));
    expect(hashFeedKey("abc")).toMatch(/^[0-9a-f]{64}$/);
    expect(hashFeedKey("abc")).not.toBe(hashFeedKey("abd"));
  });
});
