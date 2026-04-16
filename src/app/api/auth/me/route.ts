import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ user: null, authUnavailable: true });
  }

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
