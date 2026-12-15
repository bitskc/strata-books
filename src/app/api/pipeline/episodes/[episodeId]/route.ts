import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { episodes } from "../../../../../../shared/schema";
import { requireAdmin } from "@/lib/api-auth";
import { eq } from "drizzle-orm";

export async function PATCH(req: NextRequest, props: { params: Promise<{ episodeId: string }> }) {
  const params = await props.params;
  const { response } = await requireAdmin();
  if (response) return response;

  const episodeId = Number(params.episodeId);
  if (!Number.isInteger(episodeId) || episodeId < 1) {
    return NextResponse.json({ error: "Invalid episode ID" }, { status: 400 });
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { transcript, commentary } = body as Record<string, unknown>;

  if (transcript !== undefined && typeof transcript !== "string") {
    return NextResponse.json({ error: "transcript must be a string" }, { status: 400 });
  }
  if (commentary !== undefined && typeof commentary !== "string") {
    return NextResponse.json({ error: "commentary must be a string" }, { status: 400 });
  }

  const updates: Partial<typeof episodes.$inferInsert> = { updatedAt: new Date() };
  if (transcript !== undefined) updates.transcript = transcript || null;
  if (commentary !== undefined) updates.commentary = commentary || null;

  const [updated] = await db
    .update(episodes)
    .set(updates)
    .where(eq(episodes.id, episodeId))
    .returning({ id: episodes.id });

  if (!updated) {
    return NextResponse.json({ error: "Episode not found" }, { status: 404 });
  }

  return NextResponse.json({ success: true });
}
