import type { User } from "@supabase/supabase-js";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "../../shared/schema";

function getTier(user: User): "free" | "pro" {
  return user.user_metadata?.tier === "pro" ? "pro" : "free";
}

function getIsAdmin(user: User): boolean {
  return user.app_metadata?.isAdmin === true || user.user_metadata?.isAdmin === true;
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
