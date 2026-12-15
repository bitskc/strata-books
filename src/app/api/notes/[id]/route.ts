import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { requirePro } from "@/lib/api-auth";
import { getProfileIdFromSession } from "@/lib/user-profile";
import { notes } from "../../../../../shared/schema";

export async function PATCH(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const { session, response } = await requirePro("Notes require Pro");
  if (response) return response;

  const noteId = Number(params.id);
  if (Number.isNaN(noteId)) {
    return NextResponse.json({ error: "Invalid note ID" }, { status: 400 });
  }

  const profileId = await getProfileIdFromSession(session);
  if (!profileId) {
    return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }

  const body = await req.json();
  const { annotation } = body;

  if (typeof annotation !== "string") {
    return NextResponse.json({ error: "annotation is required" }, { status: 400 });
  }

  const trimmed = annotation.trim();
  if (!trimmed) {
    return NextResponse.json({ error: "Annotation cannot be empty" }, { status: 400 });
  }

  const [updated] = await db
    .update(notes)
    .set({ annotation: trimmed, updatedAt: new Date() })
    .where(and(eq(notes.id, noteId), eq(notes.userId, profileId)))
    .returning({ id: notes.id });

  if (!updated) {
    return NextResponse.json({ error: "Note not found" }, { status: 404 });
  }

  return NextResponse.json({ success: true });
}

export async function DELETE(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const { session, response } = await requirePro("Notes require Pro");
  if (response) return response;

  const noteId = Number(params.id);
  if (Number.isNaN(noteId)) {
    return NextResponse.json({ error: "Invalid note ID" }, { status: 400 });
  }

  const profileId = await getProfileIdFromSession(session);
  if (!profileId) {
    return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }

  const [deleted] = await db
    .delete(notes)
    .where(and(eq(notes.id, noteId), eq(notes.userId, profileId)))
    .returning({ id: notes.id });

  if (!deleted) {
    return NextResponse.json({ error: "Note not found" }, { status: 404 });
  }

  return NextResponse.json({ success: true });
}
