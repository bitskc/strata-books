import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { userProgress } from "../../../../../shared/schema";
import { getSession } from "@/lib/auth";
import { eq, and } from "drizzle-orm";

export async function GET(_req: NextRequest, props: { params: Promise<{ episodeId: string }> }) {
  const params = await props.params;
  const session = await getSession();
  if (!session) return NextResponse.json({ progress: null });

  const episodeId = parseInt(params.episodeId);

  const [progress] = await db
    .select()
    .from(userProgress)
    .where(
      and(
        eq(userProgress.userId, Number(session.userId)),
        eq(userProgress.episodeId, episodeId)
      )
    )
    .limit(1);

  return NextResponse.json({ progress: progress || null });
}

export async function POST(req: NextRequest, props: { params: Promise<{ episodeId: string }> }) {
  const params = await props.params;
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const episodeId = parseInt(params.episodeId);
  const body = await req.json();
  const { positionSeconds, completed, sleepPosition, bookId } = body;

  const existing = await db
    .select({ id: userProgress.id })
    .from(userProgress)
    .where(
      and(
        eq(userProgress.userId, Number(session.userId)),
        eq(userProgress.episodeId, episodeId)
      )
    )
    .limit(1);

  if (existing.length > 0) {
    await db
      .update(userProgress)
      .set({
        positionSeconds: positionSeconds ?? undefined,
        completed: completed ?? undefined,
        sleepPosition: sleepPosition ?? undefined,
        updatedAt: new Date(),
      })
      .where(eq(userProgress.id, existing[0].id));
  } else {
    await db.insert(userProgress).values({
      userId: Number(session.userId),
      bookId: bookId,
      episodeId: episodeId,
      positionSeconds: positionSeconds ?? 0,
      completed: completed ?? false,
      sleepPosition: sleepPosition ?? null,
    });
  }

  return NextResponse.json({ success: true });
}
