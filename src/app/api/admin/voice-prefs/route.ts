import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { loadVoicePrefs, saveVoicePrefs } from "@/lib/voice-prefs";

/** GET/PUT the owner's voice favorites, hidden voices and notes (admin only). */
export async function GET() {
  const { response } = await requireAdmin();
  if (response) return response;
  return NextResponse.json(await loadVoicePrefs());
}

export async function PUT(req: NextRequest) {
  const { response } = await requireAdmin();
  if (response) return response;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  return NextResponse.json(await saveVoicePrefs(body));
}
