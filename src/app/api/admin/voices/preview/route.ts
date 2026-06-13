import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { getSetting } from "@/lib/settings";

const MAX_PREVIEW_CHARS = 500;

export async function POST(req: NextRequest) {
  const { response } = await requireAdmin();
  if (response) return response;

  const body = await req.json();
  const voiceId = typeof body.voiceId === "string" ? body.voiceId.trim() : "";
  let text = typeof body.text === "string" ? body.text.trim() : "";

  if (!voiceId) {
    return NextResponse.json({ error: "voiceId is required" }, { status: 400 });
  }

  // Use a default sample text if none provided
  if (!text) {
    text =
      "In the quiet hours before dawn, when the world sleeps and the stars still linger, " +
      "there is a kind of magic in the turning of a page. Each chapter a doorway, " +
      "each sentence a path winding through landscapes both familiar and strange.";
  }

  // Truncate to prevent abuse — preview should be short
  if (text.length > MAX_PREVIEW_CHARS) {
    // Cut at sentence boundary if possible
    const truncated = text.slice(0, MAX_PREVIEW_CHARS);
    const lastSentence = truncated.search(/[.!?][^.!?]*$/);
    text = lastSentence > 100 ? truncated.slice(0, lastSentence + 1) : truncated;
  }

  const apiKey = await getSetting("ELEVENLABS_API_KEY");
  if (!apiKey) {
    return NextResponse.json({ error: "ELEVENLABS_API_KEY not configured" }, { status: 503 });
  }

  const ttsRes = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`,
    {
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
          stability: 0.5,
          similarity_boost: 0.75,
          style: 0.2,
          use_speaker_boost: true,
        },
      }),
    }
  );

  if (!ttsRes.ok) {
    const err = await ttsRes.text();
    return NextResponse.json(
      { error: `ElevenLabs TTS preview failed (${ttsRes.status}): ${err}` },
      { status: 502 }
    );
  }

  const audioBuffer = await ttsRes.arrayBuffer();

  return new NextResponse(audioBuffer, {
    status: 200,
    headers: {
      "Content-Type": "audio/mpeg",
      "Content-Length": String(audioBuffer.byteLength),
      "Cache-Control": "private, max-age=3600",
    },
  });
}
