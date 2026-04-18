import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { episodes, books } from "../../../../../../../shared/schema";
import { requireAdmin } from "@/lib/api-auth";
import { inngest } from "@/lib/inngest/client";
import { eq } from "drizzle-orm";

export async function POST(
  _req: NextRequest,
  { params }: { params: { episodeId: string } }
) {
  const { response } = await requireAdmin();
  if (response) return response;

  const episodeId = parseInt(params.episodeId, 10);
  if (isNaN(episodeId)) {
    return NextResponse.json({ error: "Invalid episodeId" }, { status: 400 });
  }

  const [ep] = await db
    .select({ id: episodes.id, audioUrlFull: episodes.audioUrlFull })
    .from(episodes)
    .where(eq(episodes.id, episodeId))
    .limit(1);

  if (!ep) return NextResponse.json({ error: "Episode not found" }, { status: 404 });
  if (!ep.audioUrlFull) return NextResponse.json({ error: "Episode has no audio — generate audio first" }, { status: 409 });

  await inngest.send({ name: "episode/generate-youtube-video", data: { episodeId } });

  return NextResponse.json({ success: true, message: "Video generation queued" }, { status: 202 });
}
