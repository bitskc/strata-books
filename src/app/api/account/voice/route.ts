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
import { getProfileFromSession, parseSessionUserId } from "@/lib/user-profile";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const profile = await getProfileFromSession(session);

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

  const profileId = parseSessionUserId(session.userId);
  if (profileId === null) {
    return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }

  const [updated] = await db
    .update(users)
    .set({
      preferredVoice: body.preferredVoice,
      updatedAt: new Date(),
    })
    .where(eq(users.id, profileId))
    .returning({ preferredVoice: users.preferredVoice });

  if (!updated) {
    return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }

  return NextResponse.json({ success: true, preferredVoice: updated.preferredVoice });
}
