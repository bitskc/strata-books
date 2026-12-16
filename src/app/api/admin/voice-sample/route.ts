/**
 * Voice audition samples (admin only).
 *
 * GET  ?ref=gemini:Charon             → the cached sample (404 if none yet)
 * POST ?ref=gemini:Charon[&confirm=1] → render the sample line once and cache it
 *
 * Gemini/ElevenLabs samples cost quota or money, so POST needs `confirm=1` for
 * those. Samples are rendered with the voice's OWN provider — never through the
 * fallback chain — so what you hear is what that voice sounds like.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { findVoice, PAID_PROVIDERS, SAMPLE_LINE } from "@/lib/voice-catalogue";
import { getStorage } from "@/lib/storage/index";
import { getTTS } from "@/lib/pipeline/tts";

const sampleKey = (provider: string, id: string) => `voice-samples/${provider}/${id}.mp3`;

function audio(body: Buffer): NextResponse {
  return new NextResponse(new Uint8Array(body), {
    headers: { "Content-Type": "audio/mpeg", "Cache-Control": "private, max-age=3600" },
  });
}

export async function GET(req: NextRequest) {
  const { response } = await requireAdmin();
  if (response) return response;
  const voice = findVoice(req.nextUrl.searchParams.get("ref") ?? "");
  if (!voice) return NextResponse.json({ error: "Unknown voice" }, { status: 400 });

  const obj = await getStorage().getObject(sampleKey(voice.provider, voice.id));
  if (!obj) return NextResponse.json({ error: "No sample yet" }, { status: 404 });
  return audio(obj.body);
}

export async function POST(req: NextRequest) {
  const { response } = await requireAdmin();
  if (response) return response;
  const voice = findVoice(req.nextUrl.searchParams.get("ref") ?? "");
  if (!voice) return NextResponse.json({ error: "Unknown voice" }, { status: 400 });

  if (PAID_PROVIDERS.includes(voice.provider) && req.nextUrl.searchParams.get("confirm") !== "1") {
    return NextResponse.json(
      { error: `A ${voice.provider} sample uses quota/credit. Confirm to generate.`, requiresConfirm: true },
      { status: 409 }
    );
  }

  try {
    const buffer = await (await getTTS(voice.provider)).synthesize({ text: SAMPLE_LINE, voice: voice.id });
    await getStorage().putObject(sampleKey(voice.provider, voice.id), buffer, { contentType: "audio/mpeg" });
    return audio(buffer);
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Sample failed" }, { status: 502 });
  }
}
