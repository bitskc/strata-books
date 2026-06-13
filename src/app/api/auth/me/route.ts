import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ user: null });
  }
  return NextResponse.json({
    user: {
      id: session.userId,
      email: session.email,
      tier: session.tier,
      isAdmin: session.isAdmin,
      preferredVoice: session.preferredVoice,
    },
  });
}
