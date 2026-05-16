import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { hosts } from "../../../../../shared/schema";
import { requireAdmin } from "@/lib/api-auth";
import { eq } from "drizzle-orm";

function normalizeSamplePreviewUrl(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== "string") return null;

  const trimmed = value.trim();
  if (!trimmed) return null;

  try {
    const url = new URL(trimmed);
    if (url.protocol !== "http:" && url.protocol !== "https:") return undefined;
    return trimmed;
  } catch {
    return undefined;
  }
}

// GET /api/hosts/[id]
export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const { response } = await requireAdmin();
  if (response) return response;

  const id = parseInt(params.id, 10);
  if (isNaN(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

  const [host] = await db.select().from(hosts).where(eq(hosts.id, id)).limit(1);
  if (!host) return NextResponse.json({ error: "Not found" }, { status: 404 });

  return NextResponse.json(host);
}

// PATCH /api/hosts/[id]
export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const { response } = await requireAdmin();
  if (response) return response;

  const id = parseInt(params.id, 10);
  if (isNaN(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

  const body = await req.json();
  const { name, description, voiceId, stability, similarityBoost, style, useSpeakerBoost, samplePreviewUrl } = body;

  const updates: Partial<typeof hosts.$inferInsert> = {
    updatedAt: new Date(),
  };

  if (typeof name === "string" && name.trim()) updates.name = name.trim();
  if (description !== undefined) updates.description = typeof description === "string" && description.trim() ? description.trim() : null;
  if (typeof voiceId === "string" && voiceId.trim()) updates.voiceId = voiceId.trim();
  if (typeof stability === "number") updates.stability = Math.max(0, Math.min(1, stability));
  if (typeof similarityBoost === "number") updates.similarityBoost = Math.max(0, Math.min(1, similarityBoost));
  if (typeof style === "number") updates.style = Math.max(0, Math.min(1, style));
  if (typeof useSpeakerBoost === "boolean") updates.useSpeakerBoost = useSpeakerBoost;
  const normalizedSamplePreviewUrl = normalizeSamplePreviewUrl(samplePreviewUrl);
  if (samplePreviewUrl !== undefined && normalizedSamplePreviewUrl === undefined) {
    return NextResponse.json({ error: "samplePreviewUrl must be a valid http(s) URL" }, { status: 400 });
  }
  if (normalizedSamplePreviewUrl !== undefined) updates.samplePreviewUrl = normalizedSamplePreviewUrl;

  const [updated] = await db
    .update(hosts)
    .set(updates)
    .where(eq(hosts.id, id))
    .returning();

  if (!updated) return NextResponse.json({ error: "Not found" }, { status: 404 });

  return NextResponse.json(updated);
}

// DELETE /api/hosts/[id]
export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const { response } = await requireAdmin();
  if (response) return response;

  const id = parseInt(params.id, 10);
  if (isNaN(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

  const [deleted] = await db.delete(hosts).where(eq(hosts.id, id)).returning({ id: hosts.id });
  if (!deleted) return NextResponse.json({ error: "Not found" }, { status: 404 });

  return NextResponse.json({ success: true });
}
