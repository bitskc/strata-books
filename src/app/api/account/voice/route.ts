import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { users } from "../../../../../shared/schema";
import {
  DEFAULT_PREFERRED_VOICE,
  isPreferredVoice,
  VOICE_OPTIONS,
} from "@/lib/voice-options";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [profile] = await db
    .select({ preferredVoice: users.preferredVoice })
    .from(users)
    .where(eq(users.authId, session.userId))
    .limit(1);

  return NextResponse.json({
    preferredVoice: profile?.preferredVoice ?? DEFAULT_PREFERRED_VOICE,
    options: VOICE_OPTIONS,
  });
}

interface VoiceBody {
  preferredVoice?: string;
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: VoiceBody;
  try {
    body = (await req.json()) as VoiceBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!isPreferredVoice(body.preferredVoice)) {
    return NextResponse.json(
      { error: "preferredVoice must be one of: adam, rachel, bella" },
      { status: 400 }
    );
  }

  const [updated] = await db
    .update(users)
    .set({
      preferredVoice: body.preferredVoice,
      updatedAt: new Date(),
    })
    .where(eq(users.authId, session.userId))
    .returning({ preferredVoice: users.preferredVoice });

  if (!updated) {
    return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }

  return NextResponse.json({ success: true, preferredVoice: updated.preferredVoice });
}
