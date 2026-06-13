import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { users } from "../../../../../shared/schema";

interface DevRoleBody {
  tier?: "free" | "pro";
  isAdmin?: boolean;
}

export async function POST(req: NextRequest) {
  if (process.env.ENABLE_DEV_CONTROLS !== "true") {
    return NextResponse.json(
      { error: "This endpoint is not enabled" },
      { status: 403 }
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

  const [updated] = await db
    .update(users)
    .set({
      ...(body.tier !== undefined && { tier: body.tier }),
      ...(body.isAdmin !== undefined && { isAdmin: body.isAdmin }),
      updatedAt: new Date(),
    })
    .where(eq(users.id, parseInt(session.userId)))
    .returning({ id: users.id, tier: users.tier, isAdmin: users.isAdmin });

  if (!updated) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  return NextResponse.json({
    success: true,
    user: updated,
    note: "Re-sign in to get a fresh token with the updated role.",
  });
}
