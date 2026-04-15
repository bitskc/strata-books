import { NextRequest, NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { users } from "../../../../../shared/schema";
import {
  isSupabaseConfigured,
  requireSupabaseAdminEnv,
} from "@/lib/supabase/config";

interface DevRoleBody {
  tier?: "free" | "pro";
  isAdmin?: boolean;
}

export async function POST(req: NextRequest) {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json(
      { error: "This endpoint is disabled in production" },
      { status: 403 }
    );
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase is not configured" },
      { status: 503 }
    );
  }

  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: DevRoleBody;
  try {
    body = (await req.json()) as DevRoleBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (body.tier === undefined && body.isAdmin === undefined) {
    return NextResponse.json(
      { error: "Provide tier and/or isAdmin" },
      { status: 400 }
    );
  }

  if (body.tier !== undefined && body.tier !== "free" && body.tier !== "pro") {
    return NextResponse.json(
      { error: "tier must be 'free' or 'pro'" },
      { status: 400 }
    );
  }

  const [currentUser] = await db
    .select({
      id: users.id,
      authId: users.authId,
      tier: users.tier,
      isAdmin: users.isAdmin,
    })
    .from(users)
    .where(eq(users.authId, session.userId))
    .limit(1);

  if (!currentUser?.authId) {
    return NextResponse.json({ error: "User profile not found" }, { status: 404 });
  }

  const nextTier = body.tier ?? currentUser.tier;
  const nextIsAdmin = body.isAdmin ?? currentUser.isAdmin;

  const [updated] = await db
    .update(users)
    .set({
      tier: nextTier,
      isAdmin: nextIsAdmin,
      updatedAt: new Date(),
    })
    .where(eq(users.id, currentUser.id))
    .returning({ authId: users.authId, tier: users.tier, isAdmin: users.isAdmin });

  const adminEnv = requireSupabaseAdminEnv();
  const supabaseAdmin = createSupabaseClient(adminEnv.url, adminEnv.serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  const { data: fetchedUser, error: fetchError } =
    await supabaseAdmin.auth.admin.getUserById(currentUser.authId);
  if (fetchError || !fetchedUser.user) {
    return NextResponse.json(
      {
        error: "Updated DB role, but failed to read auth metadata",
        details: fetchError?.message,
      },
      { status: 502 }
    );
  }

  const currentUserMeta = fetchedUser.user.user_metadata ?? {};
  const currentAppMeta = fetchedUser.user.app_metadata ?? {};

  const { error: authUpdateError } = await supabaseAdmin.auth.admin.updateUserById(
    currentUser.authId,
    {
      user_metadata: {
        ...currentUserMeta,
        tier: nextTier,
        isAdmin: nextIsAdmin,
      },
      app_metadata: {
        ...currentAppMeta,
        isAdmin: nextIsAdmin,
      },
    }
  );

  if (authUpdateError) {
    return NextResponse.json(
      {
        error: "Updated DB role, but failed to update auth metadata",
        details: authUpdateError.message,
      },
      { status: 502 }
    );
  }

  return NextResponse.json({
    success: true,
    user: {
      authId: updated.authId,
      tier: updated.tier,
      isAdmin: updated.isAdmin,
    },
  });
}