import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { users, type User } from "../../shared/schema";
import type { SessionPayload } from "@/lib/auth";

/**
 * The session JWT stores the serial `users.id` as a string
 * (set at signup/signin). Parse it back; reject anything that
 * isn't a positive integer so bad tokens can't turn into queries.
 */
export function parseSessionUserId(userId: string): number | null {
  if (!/^\d+$/.test(userId)) return null;
  const id = Number(userId);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

/**
 * Resolve the full user row for a session. This is the ONE way API
 * routes turn a session into a profile — always by `users.id`, never
 * by the abandoned Supabase `auth_id`.
 */
export async function getProfileFromSession(
  session: SessionPayload
): Promise<User | null> {
  const id = parseSessionUserId(session.userId);
  if (id === null) return null;

  const [profile] = await db
    .select()
    .from(users)
    .where(eq(users.id, id))
    .limit(1);

  return profile ?? null;
}

/** Convenience wrapper when only the profile id is needed. */
export async function getProfileIdFromSession(
  session: SessionPayload
): Promise<number | null> {
  const profile = await getProfileFromSession(session);
  return profile?.id ?? null;
}
