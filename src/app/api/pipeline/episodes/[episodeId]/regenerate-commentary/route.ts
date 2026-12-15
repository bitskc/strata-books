import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { episodes } from "../../../../../../../shared/schema";
import { requireAdmin } from "@/lib/api-auth";
import { inngest } from "@/lib/inngest/client";
import { eq } from "drizzle-orm";

export async function POST(_req: NextRequest, props: { params: Promise<{ episodeId: string }> }) {
  const params = await props.params;
  const { response } = await requireAdmin();
  if (response) return response;

  const episodeId = parseInt(params.episodeId, 10);
  if (isNaN(episodeId)) {
    return NextResponse.json({ error: "Invalid episodeId" }, { status: 400 });
  }

  const [ep] = await db
    .select({ id: episodes.id, transcript: episodes.transcript })
    .from(episodes)
    .where(eq(episodes.id, episodeId))
    .limit(1);

  if (!ep) {
    return NextResponse.json({ error: "Episode not found" }, { status: 404 });
  }
  if (!ep.transcript) {
    return NextResponse.json({ error: "Episode has no transcript — cannot regenerate commentary" }, { status: 409 });
  }

  await inngest.send({ name: "episode/regenerate-commentary", data: { episodeId } });

  return NextResponse.json({ queued: true }, { status: 202 });
}
