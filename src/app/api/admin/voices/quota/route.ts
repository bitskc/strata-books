import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { getSetting } from "@/lib/settings";

export async function GET(req: NextRequest) {
  const { response } = await requireAdmin();
  if (response) return response;

  const apiKey = await getSetting("ELEVENLABS_API_KEY");
  if (!apiKey) {
    return NextResponse.json({ error: "ELEVENLABS_API_KEY not configured" }, { status: 503 });
  }

  const res = await fetch("https://api.elevenlabs.io/v1/user", {
    headers: { "xi-api-key": apiKey },
  });

  if (!res.ok) {
    return NextResponse.json(
      { error: `ElevenLabs API returned ${res.status}` },
      { status: 502 },
    );
  }

  const data = await res.json();
  const sub = data.subscription ?? {};

  return NextResponse.json({
    tier: sub.tier ?? "unknown",
    characterCount: sub.character_count ?? 0,
    characterLimit: sub.character_limit ?? 0,
    nextResetUnix: sub.next_character_count_reset_unix ?? null,
  });
}
