import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { getSetting } from "@/lib/settings";

interface ElevenLabsVoice {
  voice_id: string;
  name: string;
  category: string;
  labels: Record<string, string>;
  preview_url: string | null;
}

interface SharedVoice {
  voice_id: string;
  name: string;
  category: string;
  gender: string | null;
  accent: string | null;
  age: string | null;
  language: string | null;
  description: string | null;
  preview_url: string | null;
  use_case: string | null;
  usage_character_count_1y: number;
}

interface MappedVoice {
  voiceId: string;
  name: string;
  category: string;
  gender: string | null;
  accent: string | null;
  previewUrl: string | null;
  description: string | null;
  own: boolean;
}

export async function GET(req: NextRequest) {
  const { response } = await requireAdmin();
  if (response) return response;

  const apiKey = await getSetting("ELEVENLABS_API_KEY");
  if (!apiKey) {
    return NextResponse.json({ error: "ELEVENLABS_API_KEY not configured" }, { status: 503 });
  }

  const headers = { "xi-api-key": apiKey };

  // 1. Fetch user's own/saved voices
  const ownRes = await fetch("https://api.elevenlabs.io/v1/voices", {
    headers,
    next: { revalidate: 300 },
  });

  const ownVoices: MappedVoice[] = [];
  if (ownRes.ok) {
    const data = await ownRes.json() as { voices: ElevenLabsVoice[] };
    for (const v of data.voices ?? []) {
      ownVoices.push({
        voiceId: v.voice_id,
        name: v.name,
        category: v.category,
        gender: v.labels?.gender ?? null,
        accent: v.labels?.accent ?? null,
        previewUrl: v.preview_url ?? null,
        description: null,
        own: true,
      });
    }
  }

  // 2. Fetch shared voice library (English voices, paginated)
  const sharedVoices: MappedVoice[] = [];
  const ownIds = new Set(ownVoices.map((v) => v.voiceId));
  const pageSize = 100;
  const maxPages = 5; // Up to 500 shared voices
  let page = 0;
  let hasMore = true;

  while (hasMore && page < maxPages) {
    const params = new URLSearchParams({
      page_size: String(pageSize),
      page: String(page),
      language: "en",
    });
    const sharedRes = await fetch(
      `https://api.elevenlabs.io/v1/shared-voices?${params}`,
      { headers, next: { revalidate: 300 } }
    );
    if (!sharedRes.ok) break;

    const data = await sharedRes.json() as { voices: SharedVoice[]; has_more: boolean };
    for (const v of data.voices ?? []) {
      if (ownIds.has(v.voice_id)) continue; // skip dupes
      sharedVoices.push({
        voiceId: v.voice_id,
        name: v.name,
        category: v.category ?? "shared",
        gender: v.gender ?? null,
        accent: v.accent ?? null,
        previewUrl: v.preview_url ?? null,
        description: v.description ?? null,
        own: false,
      });
    }
    hasMore = data.has_more;
    page++;
  }

  // 3. Sort: own voices first, then shared; alphabetical within each group
  const voices = [...ownVoices, ...sharedVoices];
  voices.sort((a, b) => {
    if (a.own !== b.own) return a.own ? -1 : 1;
    return a.name.localeCompare(b.name);
  });

  return NextResponse.json({ voices });
}
