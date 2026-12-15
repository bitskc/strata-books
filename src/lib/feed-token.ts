/**
 * Private podcast-feed keys.
 *
 * Podcast apps cannot send cookies, so a Pro subscriber's private feed carries
 * a revocable secret in the URL (`?key=…`). The key identifies the user; the
 * entitlement (tier) is still read from the DB on every request, so a lapsed
 * subscription stops unlocking Pro episodes without touching the key.
 *
 * Only the SHA-256 of the key is used for lookup. The key itself is stored
 * encrypted (see crypto.ts) so the user can be shown their feed URL again.
 */
import crypto from "crypto";
import type { NextRequest } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import { feedTokens, users } from "../../shared/schema";
import type { Tier } from "@/lib/episode-access";

const MAX_KEY_LENGTH = 128;

export function generateFeedKey(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export function hashFeedKey(key: string): string {
  return crypto.createHash("sha256").update(key).digest("hex");
}

/** The `key` query parameter, or null if absent or implausibly long. */
export function feedKeyFrom(req: NextRequest): string | null {
  const key = req.nextUrl.searchParams.get("key");
  if (!key || key.length > MAX_KEY_LENGTH) return null;
  return key;
}

/** Append `key` to a URL string that may or may not already have a query. */
export function withFeedKey(url: string, key: string | null): string {
  if (!key) return url;
  return `${url}${url.includes("?") ? "&" : "?"}key=${encodeURIComponent(key)}`;
}

export type FeedAccess =
  | { kind: "none" } // no key supplied
  | { kind: "invalid" } // key supplied but unknown / revoked
  | { kind: "valid"; userId: number; tier: Tier };

export async function resolveFeedKey(key: string | null): Promise<FeedAccess> {
  if (!key) return { kind: "none" };
  const [row] = await db
    .select({ userId: feedTokens.userId, tier: users.tier })
    .from(feedTokens)
    .innerJoin(users, eq(users.id, feedTokens.userId))
    .where(and(eq(feedTokens.tokenHash, hashFeedKey(key)), isNull(feedTokens.revokedAt)))
    .limit(1);
  if (!row) return { kind: "invalid" };
  return { kind: "valid", userId: row.userId, tier: row.tier };
}

async function activeToken(userId: number): Promise<string | null> {
  const [row] = await db
    .select({ tokenEnc: feedTokens.tokenEnc })
    .from(feedTokens)
    .where(and(eq(feedTokens.userId, userId), isNull(feedTokens.revokedAt)))
    .limit(1);
  return row ? decryptSecret(row.tokenEnc) : null;
}

/** The user's active key, creating one on first use. */
export async function getOrCreateFeedKey(userId: number): Promise<string> {
  const existing = await activeToken(userId);
  if (existing) return existing;
  const key = generateFeedKey();
  // The partial unique index allows one active key per user; a concurrent
  // request that lost the race inserts nothing and reads the winner's key.
  await db
    .insert(feedTokens)
    .values({ userId, tokenHash: hashFeedKey(key), tokenEnc: encryptSecret(key) })
    .onConflictDoNothing();
  return (await activeToken(userId)) ?? key;
}

/** Revoke the user's active key and issue a new one. */
export async function rotateFeedKey(userId: number): Promise<string> {
  const key = generateFeedKey();
  await db.transaction(async (tx) => {
    await tx
      .update(feedTokens)
      .set({ revokedAt: new Date() })
      .where(and(eq(feedTokens.userId, userId), isNull(feedTokens.revokedAt)));
    await tx
      .insert(feedTokens)
      .values({ userId, tokenHash: hashFeedKey(key), tokenEnc: encryptSecret(key) });
  });
  return key;
}
