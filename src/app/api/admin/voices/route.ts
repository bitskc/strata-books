import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";

interface ElevenLabsVoice {
  voice_id: string;
  name: string;
  category: string;
  labels: Record<string, string>;
  preview_url: string | null;
}

export async function GET() {
  const { response } = await requireAdmin();
  if (response) return response;

  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "ELEVENLABS_API_KEY not configured" }, { status: 503 });
  }

  const res = await fetch("https://api.elevenlabs.io/v1/voices", {
    headers: { "xi-api-key": apiKey },
    // Cache for 5 minutes — voice list rarely changes
    next: { revalidate: 300 },
  });

  if (!res.ok) {
    const err = await res.text();
    return NextResponse.json(
      { error: `ElevenLabs voices API failed: ${err}` },
      { status: 502 }
    );
  }

  const data = await res.json() as { voices: ElevenLabsVoice[] };

  const voices = (data.voices ?? []).map((v) => ({
    voiceId: v.voice_id,
    name: v.name,
    category: v.category,
    gender: v.labels?.gender ?? null,
    accent: v.labels?.accent ?? null,
    previewUrl: v.preview_url ?? null,
  }));

  // Sort: cloned (library) voices first, then alphabetical
  voices.sort((a, b) => {
    if (a.category !== b.category) {
      return a.category === "cloned" ? -1 : b.category === "cloned" ? 1 : a.category.localeCompare(b.category);
    }
    return a.name.localeCompare(b.name);
  });

  return NextResponse.json({ voices });
}
