import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { hosts } from "../../../../shared/schema";
import { requireAdmin } from "@/lib/api-auth";
import { eq } from "drizzle-orm";

// GET /api/hosts — list all hosts
export async function GET() {
  const { response } = await requireAdmin();
  if (response) return response;

  const all = await db
    .select()
    .from(hosts)
    .orderBy(hosts.name);

  return NextResponse.json(all);
}

// POST /api/hosts — create a new host
export async function POST(req: NextRequest) {
  const { response } = await requireAdmin();
  if (response) return response;

  const body = await req.json();
  const { name, description, voiceId, stability, similarityBoost, style, useSpeakerBoost } = body;

  if (!name || typeof name !== "string" || !name.trim()) {
    return NextResponse.json({ error: "name is required" }, { status: 400 });
  }
  if (!voiceId || typeof voiceId !== "string" || !voiceId.trim()) {
    return NextResponse.json({ error: "voiceId is required" }, { status: 400 });
  }

  const [host] = await db
    .insert(hosts)
    .values({
      name: name.trim(),
      description: typeof description === "string" && description.trim() ? description.trim() : null,
      voiceId: voiceId.trim(),
      stability: typeof stability === "number" ? Math.max(0, Math.min(1, stability)) : 0.3,
      similarityBoost: typeof similarityBoost === "number" ? Math.max(0, Math.min(1, similarityBoost)) : 0.75,
      style: typeof style === "number" ? Math.max(0, Math.min(1, style)) : 0.6,
      useSpeakerBoost: useSpeakerBoost !== false,
    })
    .returning();

  return NextResponse.json(host, { status: 201 });
}
