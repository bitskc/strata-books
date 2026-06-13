import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { requirePro } from "@/lib/api-auth";
import { highlights, users } from "../../../../../shared/schema";

async function getProfileId(authUserId: string): Promise<number | null> {
  const [profile] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.authId, authUserId))
    .limit(1);
  return profile?.id ?? null;
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const { session, response } = await requirePro("Highlights require Pro");
  if (response) return response;

  const highlightId = Number(params.id);
  if (Number.isNaN(highlightId)) {
    return NextResponse.json({ error: "Invalid highlight ID" }, { status: 400 });
  }

  const profileId = await getProfileId(session.userId);
  if (!profileId) {
    return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }

  const [deleted] = await db
    .delete(highlights)
    .where(and(eq(highlights.id, highlightId), eq(highlights.userId, profileId)))
    .returning({ id: highlights.id });

  if (!deleted) {
    return NextResponse.json({ error: "Highlight not found" }, { status: 404 });
  }

  return NextResponse.json({ success: true });
}
