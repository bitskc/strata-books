"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { formatTime, formatTimeClock } from "@/lib/format";
import { AppNav } from "@/components/app/app-nav";
import { useSession } from "@/lib/session-context";

interface EpisodeDetail {
  id: number;
  title: string;
  episodeNumber: number;
  chapterRef: string | null;
  durationSeconds: number | null;
  status: string;
  mustRead: boolean;
  mostQuotedPassages: string[];
  sceneMood: string | null;
  audioUrlFull: string | null;
  publishedAt: string | null;
  canAccess: boolean;
  progress: {
    positionSeconds: number;
    completed: boolean;
    updatedAt: string;
  } | null;
}

interface BookDetailResponse {
  book: {
    id: number;
    title: string;
    author: string;
    description: string | null;
    status: string;
    processingStage: string | null;
    totalEpisodes: number;
    isSleepRated: boolean;
  };
  episodes: EpisodeDetail[];
  tier: "free" | "pro";
}

interface NoteRow {
  id: number;
  bookId: number;
  episodeId: number;
  positionSeconds: number;
  textSnippet: string | null;
  annotation: string | null;
  createdAt: string;
  episodeTitle: string;
  episodeNumber: number;
}

interface HighlightRow {
  id: number;
  bookId: number;
  episodeId: number;
  positionSeconds: number;
  textSnippet: string;
  annotation: string | null;
  createdAt: string;
  episodeTitle: string;
  episodeNumber: number;
}

type ActiveTab = "episodes" | "most-quoted" | "notes";

function NoteCard({
  note,
  bookId,
  onDelete,
  onSaveEdit,
  deletingId,
}: {
  note: NoteRow;
  bookId: string;
  onDelete: (id: number) => void;
  onSaveEdit: (id: number, annotation: string) => void;
  deletingId: number | null;
}) {
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState(note.annotation ?? "");
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!editText.trim()) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/notes/${note.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ annotation: editText }),
      });
      if (!res.ok) {
        const body = await res.json() as { error?: string };
        throw new Error(body.error ?? "Failed to save");
      }
      onSaveEdit(note.id, editText);
      setEditing(false);
    } catch (error) {
      alert(error instanceof Error ? error.message : "Failed to save note");
    } finally {
      setSaving(false);
    }
  }

  return (
    <article className="bg-[#1A1410] border border-[#2C1810] rounded-lg p-5">
      <div className="flex items-start justify-between gap-4 mb-2">
        <div>
          <p className="text-sm text-[#8B7D6B]">
            Episode {note.episodeNumber}: {note.episodeTitle}
          </p>
          <p className="text-xs text-[#8B7D6B] mt-0.5">
            {formatTimeClock(note.positionSeconds)}
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <Link
            href={`/app/library/${bookId}/episodes/${note.episodeId}`}
            className="text-xs text-[#C9A84C] hover:underline"
          >
            Go to moment
          </Link>
          <button
            type="button"
            onClick={() => {
              setEditText(note.annotation ?? "");
              setEditing(true);
            }}
            className="text-xs text-[#8B7D6B] hover:text-[#F5F0E8] transition-colors"
          >
            Edit
          </button>
          <button
            type="button"
            onClick={() => { onDelete(note.id); }}
            disabled={deletingId === note.id}
            className="text-xs text-[#8B7D6B] hover:text-red-400 transition-colors disabled:opacity-40"
          >
            {deletingId === note.id ? "…" : "Delete"}
          </button>
        </div>
      </div>
      {note.textSnippet && (
        <blockquote className="border-l-2 border-[#2C1810] pl-4 text-sm italic text-[#B8AB9A] mb-2">
          {note.textSnippet}
        </blockquote>
      )}
      {editing ? (
        <div className="mt-2">
          <textarea
            value={editText}
            onChange={(e) => setEditText(e.target.value)}
            rows={4}
            className="w-full bg-[#15100C] border border-[#2C1810] rounded px-3 py-2 text-sm text-[#F5F0E8] placeholder-[#8B7D6B] focus:outline-none focus:border-[#C9A84C]"
          />
          <div className="flex items-center gap-2 mt-2">
            <button
              type="button"
              onClick={() => { void save(); }}
              disabled={saving || !editText.trim()}
              className="text-xs bg-[#C9A84C] text-[#0F0B08] font-semibold px-3 py-1.5 rounded hover:bg-[#A88B3A] transition-colors disabled:opacity-50"
            >
              {saving ? "Saving…" : "Save"}
            </button>
            <button
              type="button"
              onClick={() => { setEditing(false); setEditText(note.annotation ?? ""); }}
              className="text-xs text-[#8B7D6B] hover:text-[#F5F0E8] transition-colors px-2 py-1.5"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        note.annotation && (
          <p className="text-sm leading-7 text-[#D7CCBF] whitespace-pre-wrap">
            {note.annotation}
          </p>
        )
      )}
    </article>
  );
}

export default function BookDetailPage() {
  const params = useParams<{ bookId: string }>();
  const router = useRouter();
  const { user, loading } = useSession();
  const [detail, setDetail] = useState<BookDetailResponse | null>(null);
  const [pageLoading, setPageLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [mustReadOnly, setMustReadOnly] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>("episodes");

  // Notes & highlights panel state
  const [notes, setNotes] = useState<NoteRow[]>([]);
  const [highlights, setHighlights] = useState<HighlightRow[]>([]);
  const [notesLoading, setNotesLoading] = useState(false);
  const [deletingNoteId, setDeletingNoteId] = useState<number | null>(null);
  const [deletingHighlightId, setDeletingHighlightId] = useState<number | null>(null);

  function handleNoteEditSaved(id: number, annotation: string) {
    setNotes((prev) =>
      prev.map((n) => (n.id === id ? { ...n, annotation } : n))
    );
  }

  useEffect(() => {
    if (!loading && !user) {
      router.push("/app/signin");
    }
  }, [loading, router, user]);

  useEffect(() => {
    if (!user || !params?.bookId) return;

    let cancelled = false;

    async function fetchDetail() {
      setPageLoading(true);
      setPageError("");

      try {
        const res = await fetch(`/api/library/${params.bookId}`);
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Failed to load book");
        }

        if (!cancelled) {
          setDetail(data);
        }
      } catch (error) {
        if (!cancelled) {
          setPageError(
            error instanceof Error ? error.message : "Failed to load book"
          );
        }
      } finally {
        if (!cancelled) {
          setPageLoading(false);
        }
      }
    }

    fetchDetail();

    return () => {
      cancelled = true;
    };
  }, [params?.bookId, user]);

  useEffect(() => {
    if (activeTab !== "notes" || !user || user.tier !== "pro" || !params?.bookId) return;

    let cancelled = false;

    async function fetchAnnotations() {
      setNotesLoading(true);
      try {
        const [notesRes, highlightsRes] = await Promise.all([
          fetch(`/api/notes?bookId=${params.bookId}`),
          fetch(`/api/highlights?bookId=${params.bookId}`),
        ]);
        const [notesData, highlightsData] = await Promise.all([
          notesRes.json(),
          highlightsRes.json(),
        ]);
        if (!cancelled) {
          setNotes(notesData.notes ?? []);
          setHighlights(highlightsData.highlights ?? []);
        }
      } catch {
        // silently fail — user may not be pro
      } finally {
        if (!cancelled) setNotesLoading(false);
      }
    }

    fetchAnnotations();
    return () => { cancelled = true; };
  }, [activeTab, user, params?.bookId]);

  async function deleteNote(id: number) {
    setDeletingNoteId(id);
    try {
      const res = await fetch(`/api/notes/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to delete");
      }
      setNotes((prev) => prev.filter((n) => n.id !== id));
    } catch (error) {
      alert(error instanceof Error ? error.message : "Failed to delete note");
    } finally {
      setDeletingNoteId(null);
    }
  }

  async function deleteHighlight(id: number) {
    setDeletingHighlightId(id);
    try {
      const res = await fetch(`/api/highlights/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to delete");
      }
      setHighlights((prev) => prev.filter((h) => h.id !== id));
    } catch (error) {
      alert(error instanceof Error ? error.message : "Failed to delete highlight");
    } finally {
      setDeletingHighlightId(null);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0F0B08] flex items-center justify-center">
        <div className="text-[#8B7D6B] text-sm animate-pulse">Loading…</div>
      </div>
    );
  }

  if (!user) return null;

  const visibleEpisodes = mustReadOnly
    ? (detail?.episodes ?? []).filter((episode) => episode.mustRead)
    : detail?.episodes ?? [];

  const featuredQuotes = (detail?.episodes ?? [])
    .flatMap((episode) =>
      episode.mostQuotedPassages.slice(0, 2).map((passage) => ({
        episodeId: episode.id,
        episodeNumber: episode.episodeNumber,
        episodeTitle: episode.title,
        passage,
      }))
    )
    .slice(0, 6);

  const mustReadCount = (detail?.episodes ?? []).filter((e) => e.mustRead).length;

  return (
    <div className="min-h-screen bg-[#0F0B08] text-[#F5F0E8]">
      <AppNav active="library" />
      <main className="max-w-5xl mx-auto px-6 py-12">
        <Link href="/app/library" className="text-sm text-[#8B7D6B] hover:text-[#F5F0E8] transition-colors">
          ← Back to library
        </Link>

        {pageLoading ? (
          <div className="mt-8 space-y-4 animate-pulse">
            <div className="h-10 w-2/3 bg-[#2C1810] rounded" />
            <div className="h-5 w-1/3 bg-[#2C1810] rounded" />
            <div className="h-28 bg-[#15100C] rounded" />
          </div>
        ) : pageError || !detail ? (
          <div className="mt-8 bg-[#1A1410] border border-red-400/20 rounded-lg p-8 text-center">
            <h1 className="text-2xl font-serif font-semibold mb-3">Couldn&apos;t load this book</h1>
            <p className="text-red-300 text-sm">{pageError || "Unknown error"}</p>
          </div>
        ) : (
          <>
            <header className="mt-8 mb-8">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h1 className="text-4xl font-serif font-bold">{detail.book.title}</h1>
                  <p className="text-lg text-[#8B7D6B] mt-2">{detail.book.author}</p>
                </div>
                <span className="text-xs px-3 py-1 rounded-full border border-[#2C1810] text-[#8B7D6B]">
                  {detail.book.status === "ready"
                    ? `${detail.episodes.filter((episode) => episode.audioUrlFull).length} ready episodes`
                    : detail.book.processingStage || detail.book.status}
                </span>
              </div>

              <p className="text-[#8B7D6B] leading-relaxed mt-6 max-w-3xl">
                {detail.book.description ||
                  "This title is in your library. Episode-level playback and notes are being layered in as the catalog takes shape."}
              </p>

              <div className="flex flex-wrap gap-2 mt-5">
                <span className="bg-[#2C1810] text-[#8B7D6B] text-xs px-3 py-1 rounded-full">
                  {detail.book.totalEpisodes || detail.episodes.length} total episodes
                </span>
                {mustReadCount > 0 && (
                  <span className="bg-[#C9A84C]/10 text-[#C9A84C] text-xs px-3 py-1 rounded-full border border-[#C9A84C]/20">
                    {mustReadCount} must-read {mustReadCount === 1 ? "episode" : "episodes"}
                  </span>
                )}
                {detail.book.isSleepRated && (
                  <span className="bg-[#C9A84C]/10 text-[#C9A84C] text-xs px-3 py-1 rounded-full border border-[#C9A84C]/20">
                    Sleep-rated
                  </span>
                )}
                {detail.tier === "free" && (
                  <span className="bg-[#2C1810] text-[#8B7D6B] text-xs px-3 py-1 rounded-full">
                    Free tier: first 3 episodes unlocked
                  </span>
                )}
              </div>
            </header>

            {/* Tab bar */}
            <div className="flex items-center gap-1 border-b border-[#2C1810] mb-8">
              {(["episodes", "most-quoted", "notes"] as const).map((tab) => {
                const labels: Record<ActiveTab, string> = {
                  episodes: "Episodes",
                  "most-quoted": "Most Quoted",
                  notes: user.tier === "pro" ? "Notes & Highlights" : "Notes & Highlights (Pro)",
                };
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setActiveTab(tab)}
                    className={`px-4 py-2.5 text-sm font-medium transition-colors border-b-2 -mb-px ${
                      activeTab === tab
                        ? "border-[#C9A84C] text-[#F5F0E8]"
                        : "border-transparent text-[#8B7D6B] hover:text-[#F5F0E8]"
                    }`}
                  >
                    {labels[tab]}
                    {tab === "most-quoted" && featuredQuotes.length > 0 && (
                      <span className="ml-2 text-xs text-[#8B7D6B]">({featuredQuotes.length})</span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Episodes tab */}
            {activeTab === "episodes" && (
              <section className="space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h2 className="text-xl font-serif font-semibold text-[#F5F0E8]">Episodes</h2>
                    <p className="text-sm text-[#8B7D6B] mt-1">
                      Browse the full sequence or focus only on pivotal scenes.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setMustReadOnly((current) => !current)}
                    className={`rounded-full border px-4 py-2 text-xs uppercase tracking-widest transition-colors ${
                      mustReadOnly
                        ? "border-[#C9A84C] bg-[#C9A84C]/10 text-[#C9A84C]"
                        : "border-[#2C1810] text-[#8B7D6B] hover:text-[#F5F0E8]"
                    }`}
                  >
                    {mustReadOnly ? "Showing Must Read" : "Show Must Read Only"}
                  </button>
                </div>

                {detail.episodes.length === 0 ? (
                  <div className="bg-[#1A1410] border border-[#2C1810] rounded-lg p-6 text-sm text-[#8B7D6B]">
                    This book doesn&apos;t have episode records yet.
                  </div>
                ) : visibleEpisodes.length === 0 ? (
                  <div className="bg-[#1A1410] border border-[#2C1810] rounded-lg p-6 text-sm text-[#8B7D6B]">
                    No episodes in this book are tagged as must-read yet.
                  </div>
                ) : (
                  visibleEpisodes.map((episode) => (
                    <article
                      key={episode.id}
                      className="bg-[#1A1410] border border-[#2C1810] rounded-lg p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4"
                    >
                      <div>
                        <div className="flex items-center gap-3 mb-1">
                          <h2 className="text-lg font-semibold text-[#F5F0E8]">
                            Episode {episode.episodeNumber}: {episode.title}
                          </h2>
                          {episode.mustRead && (
                            <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#C9A84C]/10 text-[#C9A84C] border border-[#C9A84C]/20">
                              Must-read
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-[#8B7D6B]">
                          {episode.chapterRef || "Scene chapter details coming soon"}
                          {episode.durationSeconds
                            ? ` • ${Math.round(episode.durationSeconds / 60)} min`
                            : ""}
                          {episode.sceneMood ? ` • ${episode.sceneMood}` : ""}
                        </p>
                        {episode.progress && (
                          <p className="text-xs text-[#8B7D6B] mt-2">
                            {episode.progress.completed
                              ? "Completed"
                              : `Resume from ${formatTime(episode.progress.positionSeconds)}`}
                          </p>
                        )}
                        {episode.mostQuotedPassages.length > 0 && (
                          <p className="text-sm text-[#D7CCBF] mt-3 line-clamp-2">
                            &ldquo;{episode.mostQuotedPassages[0]}&rdquo;
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-3">
                        {episode.audioUrlFull && episode.canAccess ? (
                          <Link
                            href={`/app/library/${params.bookId}/episodes/${episode.id}`}
                            className="bg-[#C9A84C] text-[#0F0B08] text-sm font-semibold px-4 py-2 rounded hover:bg-[#A88B3A] transition-colors"
                          >
                            Play episode
                          </Link>
                        ) : episode.audioUrlFull ? (
                          <span className="text-xs text-[#8B7D6B] px-3 py-2 border border-[#2C1810] rounded">
                            Pro required
                          </span>
                        ) : (
                          <span className="text-xs text-[#8B7D6B] px-3 py-2 border border-[#2C1810] rounded">
                            Not ready yet
                          </span>
                        )}
                      </div>
                    </article>
                  ))
                )}
              </section>
            )}

            {/* Most Quoted tab */}
            {activeTab === "most-quoted" && (
              <section>
                <div className="mb-6">
                  <h2 className="text-xl font-serif font-semibold text-[#F5F0E8]">Most Quoted Passages</h2>
                  <p className="text-sm text-[#8B7D6B] mt-1">
                    Landmark lines surfaced by the pipeline — quick re-entry points into the text.
                  </p>
                </div>

                {featuredQuotes.length === 0 ? (
                  <div className="bg-[#1A1410] border border-[#2C1810] rounded-lg p-8 text-center text-sm text-[#8B7D6B]">
                    No quoted passages have been tagged for this book yet.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {featuredQuotes.map((quote) => {
                      const cardUrl = `/api/quotes/card?text=${encodeURIComponent(quote.passage)}&book=${encodeURIComponent(detail.book.title)}&author=${encodeURIComponent(detail.book.author)}&episode=${encodeURIComponent(`Episode ${quote.episodeNumber}: ${quote.episodeTitle}`)}`;

                      return (
                        <div
                          key={`${quote.episodeId}-${quote.passage}`}
                          className="rounded-lg border border-[#2C1810] bg-[#15100C] px-4 py-4"
                        >
                          <Link
                            href={`/app/library/${params.bookId}/episodes/${quote.episodeId}`}
                            className="block hover:text-[#C9A84C] transition-colors"
                          >
                            <p className="text-sm leading-7 text-[#D7CCBF]">&ldquo;{quote.passage}&rdquo;</p>
                            <p className="text-xs uppercase tracking-widest text-[#8B7D6B] mt-3">
                              Episode {quote.episodeNumber}: {quote.episodeTitle}
                            </p>
                          </Link>
                          <div className="flex items-center gap-2 mt-3 pt-3 border-t border-[#2C1810]">
                            <button
                              type="button"
                              onClick={async () => {
                                const shareData = {
                                  title: `"${quote.passage.slice(0, 80)}…"`,
                                  text: `"${quote.passage}" — ${detail.book.title} by ${detail.book.author}`,
                                  url: window.location.origin + cardUrl,
                                };
                                if (navigator.share) {
                                  try {
                                    await navigator.share(shareData);
                                  } catch {
                                    // user cancelled
                                  }
                                } else {
                                  window.open(cardUrl, "_blank");
                                }
                              }}
                              className="text-xs text-[#8B7D6B] hover:text-[#C9A84C] transition-colors"
                            >
                              Share card ↗
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const a = document.createElement("a");
                                a.href = cardUrl;
                                a.download = `strata-quote-${quote.episodeNumber}.png`;
                                a.click();
                              }}
                              className="text-xs text-[#8B7D6B] hover:text-[#C9A84C] transition-colors"
                            >
                              Download
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* Notes & Highlights tab */}
            {activeTab === "notes" && (
              <section>
                <div className="flex items-start justify-between gap-4 mb-6">
                  <div>
                    <h2 className="text-xl font-serif font-semibold text-[#F5F0E8]">Notes & Highlights</h2>
                    <p className="text-sm text-[#8B7D6B] mt-1">
                      Your annotations for this book, sorted by episode.
                    </p>
                  </div>
                  {user.tier === "pro" && (notes.length > 0 || highlights.length > 0) && (
                    <div className="flex flex-wrap gap-2 shrink-0">
                      <a
                        href={`/api/notes/export?format=markdown&bookId=${params.bookId}`}
                        download
                        className="rounded-lg border border-[#2C1810] bg-[#15100C] px-3 py-2 text-xs text-[#8B7D6B] hover:border-[#8B7D6B] hover:text-[#F5F0E8] transition-colors"
                      >
                        Export Notes .md
                      </a>
                      <a
                        href={`/api/highlights/export?format=markdown&bookId=${params.bookId}`}
                        download
                        className="rounded-lg border border-[#2C1810] bg-[#15100C] px-3 py-2 text-xs text-[#8B7D6B] hover:border-[#8B7D6B] hover:text-[#F5F0E8] transition-colors"
                      >
                        Export Highlights .md
                      </a>
                      {detail && (
                        <a
                          href={(() => {
                            const title = detail.book.title;
                            const subject = encodeURIComponent(`My notes: ${title}`);
                            let body = `Notes & Highlights — ${title}\n\n`;
                            highlights.forEach((h) => {
                              body += `★ Ep.${h.episodeNumber} at ${formatTimeClock(h.positionSeconds)}: ${h.textSnippet}\n`;
                              if (h.annotation) body += `  → ${h.annotation}\n`;
                              body += "\n";
                            });
                            notes.forEach((n) => {
                              body += `📝 Ep.${n.episodeNumber} at ${formatTimeClock(n.positionSeconds)}:\n`;
                              if (n.annotation) body += `${n.annotation}\n`;
                              body += "\n";
                            });
                            return `mailto:?subject=${subject}&body=${encodeURIComponent(body)}`;
                          })()}
                          className="rounded-lg border border-[#2C1810] bg-[#15100C] px-3 py-2 text-xs text-[#8B7D6B] hover:border-[#8B7D6B] hover:text-[#F5F0E8] transition-colors"
                        >
                          📧 Email digest
                        </a>
                      )}
                    </div>
                  )}
                </div>

                {user.tier !== "pro" ? (
                  <div className="bg-[#1A1410] border border-[#2C1810] rounded-lg p-8 text-center">
                    <p className="text-sm text-[#8B7D6B]">Notes & highlights are a Pro feature.</p>
                    <Link
                      href="/app/library?upgrade=1"
                      className="mt-4 inline-block text-sm text-[#C9A84C] hover:underline"
                    >
                      Upgrade to Pro →
                    </Link>
                  </div>
                ) : notesLoading ? (
                  <div className="space-y-4">
                    {Array.from({ length: 3 }).map((_, i) => (
                      <div key={i} className="bg-[#1A1410] border border-[#2C1810] rounded-lg p-5 animate-pulse">
                        <div className="h-4 w-1/3 bg-[#2C1810] rounded mb-3" />
                        <div className="h-12 bg-[#15100C] rounded" />
                      </div>
                    ))}
                  </div>
                ) : notes.length === 0 && highlights.length === 0 ? (
                  <div className="bg-[#1A1410] border border-[#2C1810] rounded-lg p-8 text-center">
                    <h3 className="text-lg font-serif font-semibold mb-2">No annotations yet</h3>
                    <p className="text-sm text-[#8B7D6B] max-w-md mx-auto">
                      While listening, use the Quick note and Quick highlight panels in the player sidebar.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {highlights.length > 0 && (
                      <>
                        <h3 className="text-sm font-semibold text-[#8B7D6B] uppercase tracking-widest mt-4 mb-2">
                          Highlights ({highlights.length})
                        </h3>
                        {highlights.map((highlight) => (
                          <article key={highlight.id} className="bg-[#1A1410] border border-[#2C1810] rounded-lg p-5">
                            <div className="flex items-start justify-between gap-4 mb-2">
                              <div>
                                <p className="text-sm text-[#8B7D6B]">
                                  Episode {highlight.episodeNumber}: {highlight.episodeTitle}
                                </p>
                                <p className="text-xs text-[#8B7D6B] mt-0.5">
                                  {formatTimeClock(highlight.positionSeconds)}
                                </p>
                              </div>
                              <div className="flex items-center gap-3 shrink-0">
                                <Link
                                  href={`/app/library/${params.bookId}/episodes/${highlight.episodeId}`}
                                  className="text-xs text-[#C9A84C] hover:underline"
                                >
                                  Go to moment
                                </Link>
                                <button
                                  type="button"
                                  onClick={() => { void deleteHighlight(highlight.id); }}
                                  disabled={deletingHighlightId === highlight.id}
                                  className="text-xs text-[#8B7D6B] hover:text-red-400 transition-colors disabled:opacity-40"
                                >
                                  {deletingHighlightId === highlight.id ? "…" : "Delete"}
                                </button>
                              </div>
                            </div>
                            <blockquote className="border-l-2 border-[#C9A84C]/40 pl-4 text-sm italic text-[#B8AB9A]">
                              {highlight.textSnippet}
                            </blockquote>
                            {highlight.annotation && (
                              <p className="text-sm text-[#D7CCBF] mt-2">{highlight.annotation}</p>
                            )}
                          </article>
                        ))}
                      </>
                    )}

                    {notes.length > 0 && (
                      <>
                        <h3 className="text-sm font-semibold text-[#8B7D6B] uppercase tracking-widest mt-6 mb-2">
                          Notes ({notes.length})
                        </h3>
                        {notes.map((note) => (
                          <NoteCard
                            key={note.id}
                            note={note}
                            bookId={params.bookId}
                            onDelete={deleteNote}
                            onSaveEdit={handleNoteEditSaved}
                            deletingId={deletingNoteId}
                          />
                        ))}
                      </>
                    )}
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
