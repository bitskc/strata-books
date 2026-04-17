import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { getSetting } from "@/lib/settings";

export async function GET(req: NextRequest) {
  const { response } = await requireAdmin();
  if (response) return response;

  const apiKey = await getSetting("ELEVENLABS_API_KEY");
  if (!apiKey) {
    return NextResponse.json({ available: false, reason: "ELEVENLABS_API_KEY not configured" });
  }

  const res = await fetch("https://api.elevenlabs.io/v1/user", {
    headers: { "xi-api-key": apiKey },
  });

  if (!res.ok) {
    return NextResponse.json({ available: false, reason: `ElevenLabs API returned ${res.status}` });
  }

  const data = await res.json();
  const sub = data.subscription ?? {};

  return NextResponse.json({
    available: true,
    tier: sub.tier ?? "unknown",
    characterCount: sub.character_count ?? 0,
    characterLimit: sub.character_limit ?? 0,
    nextResetUnix: sub.next_character_count_reset_unix ?? null,
  });
}
