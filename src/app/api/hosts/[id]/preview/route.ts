import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { hosts } from "../../../../../../shared/schema";
import { requireAdmin } from "@/lib/api-auth";
import { eq } from "drizzle-orm";
import { getSetting } from "@/lib/settings";
import { createClient } from "@supabase/supabase-js";
import { DEFAULT_HOST_VOICE_SETTINGS, HostVoiceSettings } from "@/lib/pipeline/elevenlabs";

const BASE_URL = "https://api.elevenlabs.io/v1";
const MAX_PREVIEW_CHARS = 500;
const SAMPLE_TEXT = "Welcome to today's episode. I'm your host, and I'm delighted to guide you through the most fascinating moments of this literary journey. Let's dive in.";

/**
 * POST /api/hosts/[id]/preview
 *
 * Generates a TTS preview using the given (or current saved) host settings.
 * Saves the audio to Supabase Storage and updates the host's samplePreviewUrl
 * only when the generated voice settings match the saved host settings.
 *
 * Body (all optional — falls back to saved host values):
 *   text, voiceId, stability, similarityBoost, style, useSpeakerBoost
 */
export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const { response } = await requireAdmin();
  if (response) return response;

  const id = parseInt(params.id, 10);
  if (isNaN(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

  const [host] = await db.select().from(hosts).where(eq(hosts.id, id)).limit(1);
  if (!host) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const body = await req.json().catch(() => ({}));

  // Allow live tuning: body params override saved host settings
  let text: string = (typeof body.text === "string" && body.text.trim()) ? body.text.trim() : SAMPLE_TEXT;
  const voiceId: string = (typeof body.voiceId === "string" && body.voiceId.trim()) ? body.voiceId.trim() : host.voiceId;
  const settings: HostVoiceSettings = {
    stability: typeof body.stability === "number" ? Math.max(0, Math.min(1, body.stability)) : (host.stability ?? DEFAULT_HOST_VOICE_SETTINGS.stability),
    similarityBoost: typeof body.similarityBoost === "number" ? Math.max(0, Math.min(1, body.similarityBoost)) : (host.similarityBoost ?? DEFAULT_HOST_VOICE_SETTINGS.similarityBoost),
    style: typeof body.style === "number" ? Math.max(0, Math.min(1, body.style)) : (host.style ?? DEFAULT_HOST_VOICE_SETTINGS.style),
    useSpeakerBoost: typeof body.useSpeakerBoost === "boolean" ? body.useSpeakerBoost : (host.useSpeakerBoost ?? DEFAULT_HOST_VOICE_SETTINGS.useSpeakerBoost),
  };
  const sameNumber = (a: number, b: number) => Math.abs(a - b) < 0.000001;
  const usesSavedVoiceSettings =
    voiceId === host.voiceId &&
    sameNumber(settings.stability, host.stability) &&
    sameNumber(settings.similarityBoost, host.similarityBoost) &&
    sameNumber(settings.style, host.style) &&
    settings.useSpeakerBoost === host.useSpeakerBoost;

  // Truncate preview text to prevent accidental quota spikes.
  if (text.length > MAX_PREVIEW_CHARS) {
    const truncated = text.slice(0, MAX_PREVIEW_CHARS);
    const lastSentence = truncated.search(/[.!?][^.!?]*$/);
    text = lastSentence > 100 ? truncated.slice(0, lastSentence + 1) : truncated;
  }

  // Ensure storage is configured before consuming TTS quota.
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    return NextResponse.json({ error: "Storage not configured" }, { status: 503 });
  }

  // Generate TTS
  const apiKey = await getSetting("ELEVENLABS_API_KEY");
  if (!apiKey) return NextResponse.json({ error: "ELEVENLABS_API_KEY not set" }, { status: 503 });

  const ttsRes = await fetch(`${BASE_URL}/text-to-speech/${encodeURIComponent(voiceId)}`, {
    method: "POST",
    headers: {
      "xi-api-key": apiKey,
      "Content-Type": "application/json",
      Accept: "audio/mpeg",
    },
    body: JSON.stringify({
      text,
      model_id: "eleven_multilingual_v2",
      voice_settings: {
        stability: settings.stability,
        similarity_boost: settings.similarityBoost,
        style: settings.style,
        use_speaker_boost: settings.useSpeakerBoost,
      },
    }),
    signal: AbortSignal.timeout(60_000),
  });

  if (!ttsRes.ok) {
    const err = await ttsRes.text();
    return NextResponse.json({ error: `ElevenLabs TTS failed: ${err}` }, { status: 502 });
  }

  const audioBuffer = Buffer.from(await ttsRes.arrayBuffer());

  const supabase = createClient(supabaseUrl, serviceRoleKey);
  const storagePath = usesSavedVoiceSettings
    ? `hosts/host-${id}/preview.mp3`
    : `hosts/host-${id}/preview-live.mp3`;

  const { error: uploadError } = await supabase.storage
    .from("audio")
    .upload(storagePath, audioBuffer, { contentType: "audio/mpeg", upsert: true });

  if (uploadError) {
    return NextResponse.json({ error: `Storage upload failed: ${uploadError.message}` }, { status: 502 });
  }

  const { data: { publicUrl } } = supabase.storage.from("audio").getPublicUrl(storagePath);

  if (usesSavedVoiceSettings) {
    await db.update(hosts).set({ samplePreviewUrl: publicUrl, updatedAt: new Date() }).where(eq(hosts.id, id));
  }

  return NextResponse.json({ previewUrl: publicUrl });
}
