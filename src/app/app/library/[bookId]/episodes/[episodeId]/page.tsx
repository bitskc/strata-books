"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AppNav } from "@/components/app/app-nav";
import { useSession } from "@/lib/session-context";

interface EpisodeResponse {
  episode: {
    id: number;
    bookId: number;
    title: string;
    episodeNumber: number;
    chapterRef: string | null;
    durationSeconds: number | null;
    audioUrlFull: string | null;
    transcript: string | null;
    transcriptStandard: string | null;
    transcriptEssentials: string | null;
    transcriptHighlights: string | null;
    commentary: string | null;
    status: string;
    sceneMood: string | null;
    mustRead: boolean;
    bookTitle: string;
    bookAuthor: string;
  };
  progress: {
    positionSeconds: number;
    completed: boolean;
    updatedAt: string;
  } | null;
  navigation: {
    previousEpisodeId: number | null;
    nextEpisodeId: number | null;
  };
  tier: "free" | "pro";
}

type TranscriptMode = "full" | "standard" | "essentials" | "highlights";

export default function EpisodePlayerPage() {
  const params = useParams<{ bookId: string; episodeId: string }>();
  const router = useRouter();
  const { user, loading } = useSession();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const lastSyncedPositionRef = useRef(0);
  const initialSeekAppliedRef = useRef(false);

  const [data, setData] = useState<EpisodeResponse | null>(null);
  const [pageLoading, setPageLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [transcriptMode, setTranscriptMode] = useState<TranscriptMode>("full");
  const [noteText, setNoteText] = useState("");
  const [notesMessage, setNotesMessage] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const [highlightText, setHighlightText] = useState("");
  const [highlightAnnotation, setHighlightAnnotation] = useState("");
  const [highlightMessage, setHighlightMessage] = useState("");
  const [savingHighlight, setSavingHighlight] = useState(false);

  useEffect(() => {
    if (!loading && !user) {
      router.push("/app/signin");
    }
  }, [loading, router, user]);

  useEffect(() => {
    if (!user || !params?.episodeId) return;

    let cancelled = false;

    async function fetchEpisode() {
      setPageLoading(true);
      setPageError("");

      try {
        const res = await fetch(`/api/episodes/${params.episodeId}`);
        const body = await res.json();
        if (!res.ok) {
          throw new Error(body.error || "Failed to load episode");
        }

        if (!cancelled) {
          setData(body);
          lastSyncedPositionRef.current = body.progress?.positionSeconds ?? 0;
          initialSeekAppliedRef.current = false;
        }
      } catch (error) {
        if (!cancelled) {
          setPageError(
            error instanceof Error ? error.message : "Failed to load episode"
          );
        }
      } finally {
        if (!cancelled) {
          setPageLoading(false);
        }
      }
    }

    fetchEpisode();

    return () => {
      cancelled = true;
    };
  }, [params?.episodeId, user]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !data?.progress || initialSeekAppliedRef.current) return;

    const applyInitialSeek = () => {
      if (data.progress && data.progress.positionSeconds > 0) {
        audio.currentTime = data.progress.positionSeconds;
      }
      initialSeekAppliedRef.current = true;
    };

    audio.addEventListener("loadedmetadata", applyInitialSeek, { once: true });
    return () => audio.removeEventListener("loadedmetadata", applyInitialSeek);
  }, [data]);

  const transcript = useMemo(() => {
    if (!data) return null;

    switch (transcriptMode) {
      case "standard":
        return data.episode.transcriptStandard || data.episode.transcript;
      case "essentials":
        return data.episode.transcriptEssentials || data.episode.transcript;
      case "highlights":
        return data.episode.transcriptHighlights || data.episode.transcript;
      case "full":
      default:
        return data.episode.transcript;
    }
  }, [data, transcriptMode]);

  async function syncProgress(completed = false) {
    const audio = audioRef.current;
    if (!audio || !data) return;

    const positionSeconds = Math.round(audio.currentTime);
    if (
      !completed &&
      Math.abs(positionSeconds - lastSyncedPositionRef.current) < 15
    ) {
      return;
    }

    setSyncing(true);
    try {
      await fetch("/api/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookId: data.episode.bookId,
          episodeId: data.episode.id,
          positionSeconds,
          completed,
        }),
      });
      lastSyncedPositionRef.current = positionSeconds;
    } finally {
      setSyncing(false);
    }
  }

  async function saveNote() {
    const audio = audioRef.current;
    if (!audio || !data || !noteText.trim()) return;

    setSavingNote(true);
    setNotesMessage("");

    try {
      const res = await fetch("/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookId: data.episode.bookId,
          episodeId: data.episode.id,
          positionSeconds: Math.round(audio.currentTime),
          annotation: noteText.trim(),
        }),
      });

      const body = await res.json();
      if (!res.ok) {
        throw new Error(body.error || "Failed to save note");
      }

      setNoteText("");
      setNotesMessage("Note saved.");
    } catch (error) {
      setNotesMessage(
        error instanceof Error ? error.message : "Failed to save note"
      );
    } finally {
      setSavingNote(false);
    }
  }

  async function saveHighlight() {
    const audio = audioRef.current;
    if (!audio || !data || !highlightText.trim()) return;

    setSavingHighlight(true);
    setHighlightMessage("");

    try {
      const res = await fetch("/api/highlights", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookId: data.episode.bookId,
          episodeId: data.episode.id,
          positionSeconds: Math.round(audio.currentTime),
          textSnippet: highlightText.trim(),
          annotation: highlightAnnotation.trim() || null,
        }),
      });

      const body = await res.json();
      if (!res.ok) {
        throw new Error(body.error || "Failed to save highlight");
      }

      setHighlightText("");
      setHighlightAnnotation("");
      setHighlightMessage("Highlight saved.");
    } catch (error) {
      setHighlightMessage(
        error instanceof Error ? error.message : "Failed to save highlight"
      );
    } finally {
      setSavingHighlight(false);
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

  return (
    <div className="min-h-screen bg-[#0F0B08] text-[#F5F0E8]">
      <AppNav active="library" />
      <main className="max-w-5xl mx-auto px-6 py-12">
        <Link
          href={`/app/library/${params.bookId}`}
          className="text-sm text-[#8B7D6B] hover:text-[#F5F0E8] transition-colors"
        >
          ← Back to book
        </Link>

        {pageLoading ? (
          <div className="mt-8 space-y-4 animate-pulse">
            <div className="h-10 w-2/3 bg-[#2C1810] rounded" />
            <div className="h-6 w-1/3 bg-[#2C1810] rounded" />
            <div className="h-32 bg-[#15100C] rounded" />
          </div>
        ) : pageError || !data ? (
          <div className="mt-8 bg-[#1A1410] border border-red-400/20 rounded-lg p-8 text-center">
            <h1 className="text-2xl font-serif font-semibold mb-3">Couldn&apos;t load this episode</h1>
            <p className="text-red-300 text-sm">{pageError || "Unknown error"}</p>
          </div>
        ) : (
          <>
            <header className="mt-8 mb-8">
              <p className="text-sm text-[#C9A84C] font-medium uppercase tracking-widest">
                {data.episode.bookTitle}
              </p>
              <h1 className="text-4xl font-serif font-bold mt-3">
                Episode {data.episode.episodeNumber}: {data.episode.title}
              </h1>
              <p className="text-[#8B7D6B] mt-3">
                {data.episode.chapterRef || data.episode.bookAuthor}
                {data.episode.sceneMood ? ` • ${data.episode.sceneMood}` : ""}
                {data.episode.durationSeconds
                  ? ` • ${Math.round(data.episode.durationSeconds / 60)} min`
                  : ""}
              </p>
            </header>

            <section className="bg-[#1A1410] border border-[#2C1810] rounded-lg p-6 mb-8">
              {data.episode.audioUrlFull ? (
                <>
                  <audio
                    ref={audioRef}
                    controls
                    preload="metadata"
                    className="w-full"
                    src={data.episode.audioUrlFull}
                    onPause={() => {
                      void syncProgress(false);
                    }}
                    onEnded={() => {
                      void syncProgress(true);
                    }}
                    onTimeUpdate={() => {
                      const audio = audioRef.current;
                      if (!audio) return;
                      if (Math.abs(audio.currentTime - lastSyncedPositionRef.current) >= 30) {
                        void syncProgress(false);
                      }
                    }}
                  />

                  <div className="flex items-center justify-between gap-3 mt-4 text-sm">
                    <span className="text-[#8B7D6B]">
                      {data.progress?.completed
                        ? "Completed"
                        : data.progress?.positionSeconds
                        ? `Resume point: ${formatTime(data.progress.positionSeconds)}`
                        : "Fresh start"}
                    </span>
                    <span className="text-[#8B7D6B]">
                      {syncing ? "Saving progress…" : "Progress sync ready"}
                    </span>
                  </div>
                </>
              ) : (
                <p className="text-sm text-[#8B7D6B]">
                  Audio is not ready for this episode yet.
                </p>
              )}
            </section>

            <section className="grid grid-cols-1 lg:grid-cols-[2fr,1fr] gap-8">
              <div className="bg-[#1A1410] border border-[#2C1810] rounded-lg p-6">
                <div className="flex items-center justify-between gap-4 mb-5">
                  <h2 className="text-xl font-serif font-semibold">Transcript</h2>
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        ["full", "Full"],
                        ["standard", "Standard"],
                        ["essentials", "Essentials"],
                        ["highlights", "Highlights"],
                      ] as const
                    ).map(([mode, label]) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setTranscriptMode(mode)}
                        className={`px-3 py-1.5 rounded text-xs transition-colors ${
                          transcriptMode === mode
                            ? "bg-[#C9A84C] text-[#0F0B08]"
                            : "bg-[#2C1810] text-[#8B7D6B] hover:text-[#F5F0E8]"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="text-sm leading-7 text-[#D7CCBF] whitespace-pre-wrap">
                  {transcript || "Transcript not available yet."}
                </div>
              </div>

              <aside className="space-y-6">
                <div className="bg-[#1A1410] border border-[#2C1810] rounded-lg p-6">
                  <h2 className="text-xl font-serif font-semibold mb-4">Commentary</h2>
                  <p className="text-sm leading-7 text-[#8B7D6B] whitespace-pre-wrap">
                    {data.episode.commentary || "Commentary is still being generated for this episode."}
                  </p>
                </div>

                <div className="bg-[#1A1410] border border-[#2C1810] rounded-lg p-6">
                  <h2 className="text-xl font-serif font-semibold mb-4">Navigation</h2>
                  <div className="grid grid-cols-2 gap-3">
                    {data.navigation.previousEpisodeId ? (
                      <Link
                        href={`/app/library/${params.bookId}/episodes/${data.navigation.previousEpisodeId}`}
                        className="text-center bg-[#2C1810] text-[#F5F0E8] text-sm font-medium px-4 py-3 rounded hover:border-[#C9A84C] transition-colors"
                      >
                        Previous
                      </Link>
                    ) : (
                      <span className="text-center bg-[#15100C] text-[#6F665D] text-sm font-medium px-4 py-3 rounded">
                        Previous
                      </span>
                    )}

                    {data.navigation.nextEpisodeId ? (
                      <Link
                        href={`/app/library/${params.bookId}/episodes/${data.navigation.nextEpisodeId}`}
                        className="text-center bg-[#C9A84C] text-[#0F0B08] text-sm font-semibold px-4 py-3 rounded hover:bg-[#A88B3A] transition-colors"
                      >
                        Next
                      </Link>
                    ) : (
                      <span className="text-center bg-[#15100C] text-[#6F665D] text-sm font-medium px-4 py-3 rounded">
                        Next
                      </span>
                    )}
                  </div>
                </div>

                {user.tier === "pro" && (
                  <div className="bg-[#1A1410] border border-[#2C1810] rounded-lg p-6">
                    <div className="flex items-center justify-between gap-3 mb-4">
                      <h2 className="text-xl font-serif font-semibold">Quick note</h2>
                      <Link href="/app/notes" className="text-sm text-[#C9A84C] hover:underline">
                        View all
                      </Link>
                    </div>

                    <textarea
                      value={noteText}
                      onChange={(event) => setNoteText(event.target.value)}
                      placeholder="Capture the idea, quote, or question worth revisiting..."
                      className="w-full min-h-28 bg-[#15100C] border border-[#2C1810] rounded px-4 py-3 text-sm text-[#F5F0E8] placeholder-[#8B7D6B] focus:outline-none focus:border-[#C9A84C]"
                    />

                    <div className="flex items-center justify-between gap-3 mt-4">
                      <span className="text-xs text-[#8B7D6B]">
                        Saves at the current playback position.
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          void saveNote();
                        }}
                        disabled={savingNote || !noteText.trim()}
                        className="bg-[#C9A84C] text-[#0F0B08] text-sm font-semibold px-4 py-2 rounded hover:bg-[#A88B3A] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {savingNote ? "Saving…" : "Save note"}
                      </button>
                    </div>

                    {notesMessage && (
                      <p className="text-sm text-[#8B7D6B] mt-3">{notesMessage}</p>
                    )}
                  </div>
                )}

                {user.tier === "pro" && (
                  <div className="bg-[#1A1410] border border-[#2C1810] rounded-lg p-6">
                    <div className="flex items-center justify-between gap-3 mb-4">
                      <h2 className="text-xl font-serif font-semibold">Quick highlight</h2>
                      <Link
                        href="/app/highlights"
                        className="text-sm text-[#C9A84C] hover:underline"
                      >
                        View all
                      </Link>
                    </div>

                    <textarea
                      value={highlightText}
                      onChange={(event) => setHighlightText(event.target.value)}
                      placeholder="Paste the exact line or passage you want to keep..."
                      className="w-full min-h-24 bg-[#15100C] border border-[#2C1810] rounded px-4 py-3 text-sm text-[#F5F0E8] placeholder-[#8B7D6B] focus:outline-none focus:border-[#C9A84C]"
                    />

                    <textarea
                      value={highlightAnnotation}
                      onChange={(event) => setHighlightAnnotation(event.target.value)}
                      placeholder="Optional note: why this matters to you"
                      className="mt-3 w-full min-h-20 bg-[#15100C] border border-[#2C1810] rounded px-4 py-3 text-sm text-[#F5F0E8] placeholder-[#8B7D6B] focus:outline-none focus:border-[#C9A84C]"
                    />

                    <div className="flex items-center justify-between gap-3 mt-4">
                      <span className="text-xs text-[#8B7D6B]">
                        Saved with current playback timestamp.
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          void saveHighlight();
                        }}
                        disabled={savingHighlight || !highlightText.trim()}
                        className="bg-[#C9A84C] text-[#0F0B08] text-sm font-semibold px-4 py-2 rounded hover:bg-[#A88B3A] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {savingHighlight ? "Saving..." : "Save highlight"}
                      </button>
                    </div>

                    {highlightMessage && (
                      <p className="text-sm text-[#8B7D6B] mt-3">{highlightMessage}</p>
                    )}
                  </div>
                )}
              </aside>
            </section>
          </>
        )}
      </main>
    </div>
  );
}

function formatTime(positionSeconds: number): string {
  const hours = Math.floor(positionSeconds / 3600);
  const minutes = Math.floor((positionSeconds % 3600) / 60);

  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }

  return `${minutes}m`;
}