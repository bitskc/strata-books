import { createClient as createServerSupabaseClient } from "@/lib/supabase/server";
import { db } from "@/lib/db";
import { users } from "../../shared/schema";
import { eq } from "drizzle-orm";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { ensureUserProfileFromAuthUser } from "@/lib/user-profile";

export interface SessionPayload {
  userId: string;
  email: string;
  tier: "free" | "pro";
  isAdmin: boolean;
}

/**
 * Retrieve the current session from the Supabase auth cookie, then
 * join the public.users row to attach tier and isAdmin.
 *
 * Returns null when no valid session exists.
 */
export async function getSession(): Promise<SessionPayload | null> {
  if (!isSupabaseConfigured()) {
    return null;
  }

  const supabase = createServerSupabaseClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) return null;

  await ensureUserProfileFromAuthUser(user);

  const [profile] = await db
    .select({
      tier: users.tier,
      isAdmin: users.isAdmin,
    })
    .from(users)
    .where(eq(users.authId, user.id))
    .limit(1);

  if (!profile) return null;

  return {
    userId: user.id,
    email: user.email ?? "",
    tier: profile.tier,
    isAdmin: profile.isAdmin,
  };
}
