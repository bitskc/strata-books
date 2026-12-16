/**
 * Multi-voice cast for a book (admin only).
 *
 * GET  → { cast, stats }   members (narrator, guide, characters) + speaker stats
 * POST { action: "autocast", providers? } → fill every UNLOCKED member's voice
 * PUT  { id, voiceRef?, gender?, ageBand?, traits?, locked? } → edit one member
 */
import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { characterVoices } from "../../../../../../../shared/schema";
import { requireAdmin } from "@/lib/api-auth";
import { autoCast } from "@/lib/pipeline/cast";
import { ensureCastRows, loadCast, persistCast, speakerStatsForBook } from "@/lib/pipeline/cast-store";
import { parseVoiceRef } from "@/lib/pipeline/tts";
import { isKokoroVoiceId } from "@/lib/pipeline/tts-kokoro";
import { VOICE_CATALOGUE, findVoice, type VoiceProvider } from "@/lib/voice-catalogue";
import { loadVoicePrefs } from "@/lib/voice-prefs";

function parseBookId(raw: string): number | null {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

async function snapshot(bookId: number) {
  const stats = await speakerStatsForBook(bookId);
  await ensureCastRows(bookId, stats);
  return { cast: await loadCast(bookId), stats };
}

export async function GET(_req: NextRequest, props: { params: Promise<{ bookId: string }> }) {
  const { response } = await requireAdmin();
  if (response) return response;
  const bookId = parseBookId((await props.params).bookId);
  if (!bookId) return NextResponse.json({ error: "Invalid bookId" }, { status: 400 });
  return NextResponse.json(await snapshot(bookId));
}

const AUTOCAST_PROVIDERS: VoiceProvider[] = ["gemini", "kokoro", "edge"];

export async function POST(req: NextRequest, props: { params: Promise<{ bookId: string }> }) {
  const { response } = await requireAdmin();
  if (response) return response;
  const bookId = parseBookId((await props.params).bookId);
  if (!bookId) return NextResponse.json({ error: "Invalid bookId" }, { status: 400 });

  const body = (await req.json().catch(() => ({}))) as { action?: string; providers?: string[] };
  if (body.action !== "autocast") return NextResponse.json({ error: "Unknown action" }, { status: 400 });

  const providers = (body.providers ?? ["gemini", "kokoro"]).filter((p): p is VoiceProvider =>
    (AUTOCAST_PROVIDERS as string[]).includes(p)
  );
  if (providers.length === 0) return NextResponse.json({ error: "Pick at least one provider" }, { status: 400 });

  const { stats } = await snapshot(bookId);
  const prefs = await loadVoicePrefs();
  const pool = VOICE_CATALOGUE.filter((v) => providers.includes(v.provider) && !prefs.hidden.includes(v.ref));

  // Re-cast everyone who isn't locked: clear their voice, then assign.
  const current = await loadCast(bookId);
  const cleared = current.map((m) => (m.locked ? m : { ...m, voiceRef: null }));
  const cast = autoCast(cleared, stats, { pool }).map((m, i) => ({ ...m, id: current[i].id }));
  await persistCast(bookId, cast, stats);
  return NextResponse.json({ cast: await loadCast(bookId), stats });
}

const GENDERS = ["F", "M", "N"];
const AGES = ["child", "young", "adult", "senior"];

export async function PUT(req: NextRequest, props: { params: Promise<{ bookId: string }> }) {
  const { response } = await requireAdmin();
  if (response) return response;
  const bookId = parseBookId((await props.params).bookId);
  if (!bookId) return NextResponse.json({ error: "Invalid bookId" }, { status: 400 });

  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b || typeof b.id !== "number") return NextResponse.json({ error: "id is required" }, { status: 400 });

  const patch: Partial<typeof characterVoices.$inferInsert> = { updatedAt: new Date() };
  if ("voiceRef" in b) {
    const ref = b.voiceRef;
    if (ref === null || ref === "") patch.voiceId = null;
    else if (typeof ref === "string") {
      const parsed = parseVoiceRef(ref);
      const ok = !!findVoice(ref) || (parsed.provider === "kokoro" && isKokoroVoiceId(parsed.id));
      if (!ok) return NextResponse.json({ error: "Unknown voice" }, { status: 400 });
      patch.voiceId = ref;
    } else return NextResponse.json({ error: "Invalid voiceRef" }, { status: 400 });
  }
  if ("gender" in b) {
    if (b.gender !== null && !GENDERS.includes(b.gender as string)) return NextResponse.json({ error: "Invalid gender" }, { status: 400 });
    patch.gender = (b.gender as string | null) ?? null;
  }
  if ("ageBand" in b) {
    if (b.ageBand !== null && !AGES.includes(b.ageBand as string)) return NextResponse.json({ error: "Invalid ageBand" }, { status: 400 });
    patch.ageBand = (b.ageBand as string | null) ?? null;
  }
  if ("traits" in b) patch.traits = typeof b.traits === "string" && b.traits.trim() ? b.traits.trim().slice(0, 300) : null;
  if ("locked" in b) patch.locked = b.locked === true;

  await db
    .update(characterVoices)
    .set(patch)
    .where(and(eq(characterVoices.id, b.id), eq(characterVoices.bookId, bookId)));
  return NextResponse.json({ cast: await loadCast(bookId) });
}
