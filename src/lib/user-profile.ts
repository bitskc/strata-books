import type { User } from "@supabase/supabase-js";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "../../shared/schema";

function getTier(_user: User): "free" | "pro" {
  // New profiles always start as free — Stripe webhook upgrades after payment
  return "free";
}

function getIsAdmin(user: User): boolean {
  // Only trust app_metadata (server-set) — never user_metadata (user-writable)
  return user.app_metadata?.isAdmin === true;
}

function getName(user: User): string | null {
  return typeof user.user_metadata?.name === "string" && user.user_metadata.name.trim()
    ? user.user_metadata.name.trim()
    : null;
}

export async function ensureUserProfileFromAuthUser(user: User): Promise<void> {
  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.authId, user.id))
    .limit(1);

  if (existing) {
    return;
  }

  await db
    .insert(users)
    .values({
      authId: user.id,
      email: user.email ?? "",
      name: getName(user),
      tier: getTier(user),
      isAdmin: getIsAdmin(user),
      updatedAt: new Date(),
    })
    .onConflictDoNothing({ target: users.authId });
}
