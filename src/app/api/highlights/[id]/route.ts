import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { requirePro } from "@/lib/api-auth";
import { getProfileIdFromSession } from "@/lib/user-profile";
import { highlights } from "../../../../../shared/schema";

export async function DELETE(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const { session, response } = await requirePro("Highlights require Pro");
  if (response) return response;

  const highlightId = Number(params.id);
  if (Number.isNaN(highlightId)) {
    return NextResponse.json({ error: "Invalid highlight ID" }, { status: 400 });
  }

  const profileId = await getProfileIdFromSession(session);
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
