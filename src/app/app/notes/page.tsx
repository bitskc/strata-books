"use client";

import Link from "next/link";
import { Mail } from "@/components/icons";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { formatTimeClock as formatTime } from "@/lib/format";
import { AppNav } from "@/components/app/app-nav";
import { useSession } from "@/lib/session-context";

interface NoteRow {
  id: number;
  bookId: number;
  episodeId: number;
  positionSeconds: number;
  textSnippet: string | null;
  annotation: string | null;
  createdAt: string;
  updatedAt: string;
  bookTitle: string;
  episodeTitle: string;
  episodeNumber: number;
}

export default function NotesPage() {
  const { user, loading } = useSession();
  const router = useRouter();
  const [items, setItems] = useState<NoteRow[]>([]);
  const [pageLoading, setPageLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editText, setEditText] = useState("");

  useEffect(() => {
    if (!loading && !user) {
      router.push("/app/signin");
      return;
    }

    if (!loading && user && user.tier !== "pro") {
      router.push("/app/library?upgrade=1");
    }
  }, [loading, router, user]);

  useEffect(() => {
    if (!user || user.tier !== "pro") return;

    let cancelled = false;

    async function fetchNotes() {
      setPageLoading(true);
      setPageError("");

      try {
        const res = await fetch("/api/notes");
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Failed to load notes");
        }

        if (!cancelled) {
          setItems(data.notes || []);
        }
      } catch (error) {
        if (!cancelled) {
          setPageError(
            error instanceof Error ? error.message : "Failed to load notes"
          );
        }
      } finally {
        if (!cancelled) {
          setPageLoading(false);
        }
      }
    }

    fetchNotes();

    return () => {
      cancelled = true;
    };
  }, [user]);

  async function deleteNote(id: number) {
    setDeletingId(id);
    try {
      const res = await fetch(`/api/notes/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to delete");
      }
      setItems((prev) => prev.filter((n) => n.id !== id));
    } catch (error) {
      alert(error instanceof Error ? error.message : "Failed to delete note");
    } finally {
      setDeletingId(null);
    }
  }

  async function saveEdit(id: number) {
    const trimmed = editText.trim();
    if (!trimmed) return;
    try {
      const res = await fetch(`/api/notes/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ annotation: trimmed }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to save");
      }
      setItems((prev) =>
        prev.map((n) => (n.id === id ? { ...n, annotation: trimmed } : n))
      );
      setEditingId(null);
      setEditText("");
    } catch (error) {
      alert(error instanceof Error ? error.message : "Failed to save note");
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-obsidian flex items-center justify-center">
        <div className="text-stone-mid text-sm animate-pulse">Loading…</div>
      </div>
    );
  }

  if (!user || user.tier !== "pro") return null;

  return (
    <div className="min-h-screen bg-obsidian text-stone">
      <AppNav active="notes" />
      <main className="max-w-4xl mx-auto px-6 py-12">
        <header className="mb-10 flex items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-serif font-bold">Notes</h1>
            <p className="text-stone-mid mt-2">
              Save moments worth revisiting while you listen.
            </p>
          </div>
          {!pageLoading && items.length > 0 && (
            <div className="flex flex-wrap gap-2 shrink-0">
              <a
                href="/api/notes/export?format=markdown"
                download
                className="rounded-lg border border-obsidian-raised bg-obsidian px-3 py-2 text-xs text-stone-mid hover:border-stone-mid hover:text-stone transition-colors"
              >
                Export .md
              </a>
              <a
                href="/api/notes/export?format=pdf"
                download
                className="rounded-lg border border-obsidian-raised bg-obsidian px-3 py-2 text-xs text-stone-mid hover:border-stone-mid hover:text-stone transition-colors"
              >
                Export PDF
              </a>
              <a
                href={(() => {
                  const subject = encodeURIComponent("My Strata reading notes");
                  let body = "My Notes — Strata\n\n";
                  items.forEach((n) => {
                    body += `• ${n.bookTitle} · Ep.${n.episodeNumber}: ${n.episodeTitle}\n`;
                    body += `   ${formatTime(n.positionSeconds)}\n`;
                    if (n.annotation) body += `${n.annotation}\n`;
                    body += "\n";
                  });
                  return `mailto:?subject=${subject}&body=${encodeURIComponent(body)}`;
                })()}
                className="rounded-lg border border-obsidian-raised bg-obsidian px-3 py-2 text-xs text-stone-mid hover:border-stone-mid hover:text-stone transition-colors"
              >
                <Mail size={15} className="mr-1.5 inline-block align-[-2px]" />Email digest
              </a>
            </div>
          )}
        </header>

        {pageError && (
          <div className="mb-6 bg-red-400/10 border border-red-400/20 rounded-lg px-4 py-3 text-sm text-red-300">
            {pageError}
          </div>
        )}

        {pageLoading ? (
          <div className="space-y-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="bg-obsidian-surface border border-obsidian-raised rounded-lg p-5 animate-pulse">
                <div className="h-5 w-1/3 bg-obsidian-raised rounded mb-3" />
                <div className="h-16 bg-obsidian rounded" />
              </div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="bg-obsidian-surface border border-obsidian-raised rounded-lg p-8 text-center">
            <h2 className="text-xl font-serif font-semibold mb-2">No notes yet</h2>
            <p className="text-sm text-stone-mid max-w-md mx-auto">
              Start listening to any episode and save notes from the player sidebar.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {items.map((note) => (
              <article key={note.id} className="bg-obsidian-surface border border-obsidian-raised rounded-lg p-5">
                <div className="flex items-start justify-between gap-4 mb-3">
                  <div>
                    <p className="text-sm font-semibold text-stone">{note.bookTitle}</p>
                    <p className="text-sm text-stone-mid">
                      Episode {note.episodeNumber}: {note.episodeTitle}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <Link
                      href={`/app/library/${note.bookId}/episodes/${note.episodeId}`}
                      className="text-sm text-amber hover:underline"
                    >
                      Jump to moment
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(note.id);
                        setEditText(note.annotation ?? "");
                      }}
                      className="text-xs text-stone-mid hover:text-stone transition-colors"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => { void deleteNote(note.id); }}
                      disabled={deletingId === note.id}
                      aria-label="Delete note"
                      className="text-xs text-stone-mid hover:text-red-400 transition-colors disabled:opacity-40"
                    >
                      {deletingId === note.id ? "…" : "Delete"}
                    </button>
                  </div>
                </div>

                <p className="text-xs uppercase tracking-widest text-stone-mid mb-2">
                  {formatTime(note.positionSeconds)}
                </p>

                {note.textSnippet && (
                  <blockquote className="border-l-2 border-obsidian-raised pl-4 text-sm italic text-stone-mid mb-3">
                    {note.textSnippet}
                  </blockquote>
                )}

                {editingId === note.id ? (
                  <div className="mt-2">
                    <textarea
                      value={editText}
                      onChange={(e) => setEditText(e.target.value)}
                      rows={4}
                      className="w-full bg-obsidian border border-obsidian-raised rounded px-3 py-2 text-sm text-stone placeholder-stone-mid focus:outline-none focus:border-amber"
                    />
                    <div className="flex items-center gap-2 mt-2">
                      <button
                        type="button"
                        onClick={() => { void saveEdit(note.id); }}
                        disabled={!editText.trim()}
                        className="text-xs bg-amber text-obsidian font-semibold px-3 py-1.5 rounded hover:bg-amber-dim transition-colors disabled:opacity-50"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => { setEditingId(null); setEditText(""); }}
                        className="text-xs text-stone-mid hover:text-stone transition-colors px-2 py-1.5"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm leading-7 text-stone whitespace-pre-wrap">
                    {note.annotation}
                  </p>
                )}
              </article>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
