import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { episodes } from "../../../../../../../shared/schema";
import { requireAdmin } from "@/lib/api-auth";
import { inngest } from "@/lib/inngest/client";
import { eq } from "drizzle-orm";

export async function POST(
  _req: NextRequest,
  { params }: { params: { episodeId: string } }
) {
  const { response } = await requireAdmin();
  if (response) return response;

  const episodeId = Number(params.episodeId);
  if (!Number.isInteger(episodeId) || episodeId < 1) {
    return NextResponse.json({ error: "Invalid episode ID" }, { status: 400 });
  }

  // Verify episode exists and has a transcript
  const [ep] = await db
    .select({ id: episodes.id, transcript: episodes.transcript, status: episodes.status })
    .from(episodes)
    .where(eq(episodes.id, episodeId))
    .limit(1);

  if (!ep) {
    return NextResponse.json({ error: "Episode not found" }, { status: 404 });
  }

  if (!ep.transcript) {
    return NextResponse.json({ error: "Episode has no transcript — cannot generate audio" }, { status: 422 });
  }

  // Mark as pending so the UI shows progress immediately
  await db.update(episodes).set({ status: "pending", updatedAt: new Date() }).where(eq(episodes.id, episodeId));

  // Dispatch async Inngest job — audio generation can take several minutes
  await inngest.send({ name: "episode/retry-audio", data: { episodeId } });

  return NextResponse.json({ queued: true }, { status: 202 });
}
