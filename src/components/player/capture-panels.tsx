"use client";

/**
 * Pro capture panels — quick note and quick highlight, saved at the current
 * playback position. Extracted from the old 1,525-line player page.
 */

import Link from "next/link";
import { useState } from "react";
import { usePlayer } from "@/lib/player-context";

interface CapturePanelsProps {
  bookId: number;
  episodeId: number;
}

export function CapturePanels({ bookId, episodeId }: CapturePanelsProps) {
  const { currentTime } = usePlayer();

  const [noteText, setNoteText] = useState("");
  const [notesMessage, setNotesMessage] = useState("");
  const [savingNote, setSavingNote] = useState(false);

  const [highlightText, setHighlightText] = useState("");
  const [highlightAnnotation, setHighlightAnnotation] = useState("");
  const [highlightMessage, setHighlightMessage] = useState("");
  const [savingHighlight, setSavingHighlight] = useState(false);

  async function saveNote() {
    if (!noteText.trim()) return;
    setSavingNote(true);
    setNotesMessage("");
    try {
      const res = await fetch("/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookId,
          episodeId,
          positionSeconds: Math.round(currentTime),
          annotation: noteText.trim(),
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Failed to save note");
      setNoteText("");
      setNotesMessage("Note saved.");
    } catch (error) {
      setNotesMessage(error instanceof Error ? error.message : "Failed to save note");
    } finally {
      setSavingNote(false);
    }
  }

  async function saveHighlight() {
    if (!highlightText.trim()) return;
    setSavingHighlight(true);
    setHighlightMessage("");
    try {
      const res = await fetch("/api/highlights", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookId,
          episodeId,
          positionSeconds: Math.round(currentTime),
          textSnippet: highlightText.trim(),
          annotation: highlightAnnotation.trim() || null,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Failed to save highlight");
      setHighlightText("");
      setHighlightAnnotation("");
      setHighlightMessage("Highlight saved.");
    } catch (error) {
      setHighlightMessage(error instanceof Error ? error.message : "Failed to save highlight");
    } finally {
      setSavingHighlight(false);
    }
  }

  const inputClass =
    "w-full bg-obsidian border border-graphite rounded px-4 py-3 text-sm text-stone placeholder-stone-mid focus:outline-none focus-visible:ring-2 focus-visible:ring-amber focus:border-amber";

  return (
    <>
      <div className="rounded-lg border border-graphite bg-obsidian-surface p-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="font-serif text-xl font-semibold">Quick note</h2>
          <Link href="/app/notes" className="text-sm text-amber hover:underline">
            View all
          </Link>
        </div>
        <textarea
          value={noteText}
          onChange={(e) => setNoteText(e.target.value)}
          placeholder="Capture the idea, quote, or question worth revisiting..."
          className={`${inputClass} min-h-28`}
        />
        <div className="mt-4 flex items-center justify-between gap-3">
          <span className="text-xs text-stone-mid">Saves at the current playback position.</span>
          <button
            type="button"
            onClick={() => void saveNote()}
            disabled={savingNote || !noteText.trim()}
            className="rounded bg-amber px-4 py-2 text-sm font-semibold text-obsidian transition-colors hover:bg-amber-light disabled:cursor-not-allowed disabled:opacity-50"
          >
            {savingNote ? "Saving…" : "Save note"}
          </button>
        </div>
        {notesMessage && <p className="mt-3 text-sm text-stone-mid">{notesMessage}</p>}
      </div>

      <div className="rounded-lg border border-graphite bg-obsidian-surface p-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="font-serif text-xl font-semibold">Quick highlight</h2>
          <Link href="/app/highlights" className="text-sm text-amber hover:underline">
            View all
          </Link>
        </div>
        <textarea
          value={highlightText}
          onChange={(e) => setHighlightText(e.target.value)}
          placeholder="Paste the exact line or passage you want to keep..."
          className={`${inputClass} min-h-24`}
        />
        <textarea
          value={highlightAnnotation}
          onChange={(e) => setHighlightAnnotation(e.target.value)}
          placeholder="Optional note: why this matters to you"
          className={`${inputClass} mt-3 min-h-20`}
        />
        <div className="mt-4 flex items-center justify-between gap-3">
          <span className="text-xs text-stone-mid">Saved with current playback timestamp.</span>
          <button
            type="button"
            onClick={() => void saveHighlight()}
            disabled={savingHighlight || !highlightText.trim()}
            className="rounded bg-amber px-4 py-2 text-sm font-semibold text-obsidian transition-colors hover:bg-amber-light disabled:cursor-not-allowed disabled:opacity-50"
          >
            {savingHighlight ? "Saving..." : "Save highlight"}
          </button>
        </div>
        {highlightMessage && <p className="mt-3 text-sm text-stone-mid">{highlightMessage}</p>}
      </div>
    </>
  );
}
