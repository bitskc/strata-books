"use client";

import { useState, useEffect, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";

// ---------------------------------------------------------------------------
// Types (mirroring the API shape)
// ---------------------------------------------------------------------------

interface Book {
  id: number;
  slug: string;
  title: string;
  author: string;
  gutenbergUrl: string | null;
  gutenbergId: string | null;
  description: string | null;
  coverImageUrl: string | null;
  processingStage: string | null;
  status: string;
  totalEpisodes: number;
  voiceId: string | null;
  commentaryVoiceId: string | null;
  hostId: number | null;
  audiobookMode: boolean;
  isSleepRated: boolean;
  createdAt: string;
  updatedAt: string;
  rawTextLength: number | null;
}

interface PipelineJob {
  id: number;
  bookId: number;
  status: string;
  currentStep: string | null;
  totalEpisodes: number;
  episodesDone: number;
  errorMessage: string | null;
  llmProvider: string | null;
  llmModel: string | null;
  customInstructions: string | null;
  commentaryPrompt: string | null;
  maxChars: number | null;
  stepsLog: Array<{ step: string; status: string; message?: string; ts: string }>;
  textOnly: boolean;
  skipCommentary: boolean;
  skipAtmosphere: boolean;
  atmosphereStyle: string | null;
  multiVoice: boolean;
  episodeLength: string | null;
  audiobookMode: boolean;
  audiobookIntroText: string | null;
  createdAt: string;
  completedAt: string | null;
}

interface Episode {
  id: number;
  episodeNumber: number;
  title: string;
  status: string;
  durationSeconds: number | null;
  durationNarrationSecs: number | null;
  durationCommentarySecs: number | null;
  durationIntroSecs: number | null;
  mustRead: boolean;
  sceneMood: string | null;
  segmentType: string | null;
  characters: string | null;
  audioUrlFull: string | null;
  audioUrlNarration: string | null;
  imageUrl: string | null;
  imagePrompt: string | null;
  videoShortUrl: string | null;
  introText: string | null;
  commentary: string | null;
  transcript: string | null;
  mostQuotedPassages: string | null;
  publishedAt: string | null;
  updatedAt: string;
  errorMessage: string | null;
}

interface DetailData {
  book: Book;
  job: PipelineJob | null;
  allJobs: PipelineJob[];
  episodes: Episode[];
  failedAudioCount: number;
}

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

function fmtDur(secs: number | null): string {
  if (!secs) return "—";
  const m = Math.floor(secs / 60);
  const s = Math.round(secs % 60);
  return `${m}m ${s}s`;
}

function fmtDate(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function StatusPill({ status }: { status: string }) {
  const map: Record<string, string> = {
    ready: "bg-emerald-900/60 text-emerald-300 border-emerald-700",
    processing: "bg-blue-900/60 text-blue-300 border-blue-700",
    done: "bg-emerald-900/60 text-emerald-300 border-emerald-700",
    running: "bg-blue-900/60 text-blue-300 border-blue-700",
    pending: "bg-gray-700 text-gray-300 border-gray-600",
    paused: "bg-amber-900/60 text-amber-300 border-amber-700",
    error: "bg-red-900/60 text-red-300 border-red-700",
    audio_error: "bg-red-900/60 text-red-300 border-red-700",
    commentary_done: "bg-amber-900/60 text-amber-300 border-amber-700",
    text_ready: "bg-amber-900/60 text-amber-300 border-amber-700",
  };
  const cls = map[status] ?? "bg-gray-700 text-gray-300 border-gray-600";
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded border text-xs font-medium ${cls}`}>
      {status.replace(/_/g, " ")}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Extend book modal
// ---------------------------------------------------------------------------

function ExtendModal({
  book,
  latestJob,
  onClose,
  onSuccess,
}: {
  book: Book;
  latestJob: PipelineJob | null;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const current = latestJob?.maxChars ?? book.rawTextLength ?? 0;
  const [newMax, setNewMax] = useState(String(Math.round((current || 50000) * 2)));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit() {
    const n = parseInt(newMax, 10);
    if (!n || n <= current) {
      setErr(`Must be greater than current processed length (${current.toLocaleString()} chars)`);
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch(`/api/pipeline/jobs/${book.id}/extend`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newMaxChars: n }),
      });
      const data = await res.json();
      if (!res.ok) { setErr(data.error ?? "Error"); return; }
      onSuccess();
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Network error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={onClose}>
      <div className="bg-gray-900 border border-gray-700 rounded-xl p-6 w-full max-w-md space-y-4" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-lg font-semibold text-gray-100">Continue processing</h3>
        <p className="text-sm text-gray-400">
          Current processed length: <span className="text-gray-200">{current.toLocaleString()} chars</span>
          {book.rawTextLength && (
            <> of <span className="text-gray-200">{book.rawTextLength.toLocaleString()}</span> total</>
          )}
        </p>
        <div>
          <label className="block text-sm font-medium text-gray-300 mb-1">Process up to (chars)</label>
          <input
            type="number"
            value={newMax}
            onChange={(e) => setNewMax(e.target.value)}
            className="w-full bg-gray-800 border border-gray-600 rounded px-3 py-2 text-gray-100 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
          />
          <p className="text-xs text-gray-500 mt-1">Set to a very large number (e.g. 9999999) to process the full book.</p>
        </div>
        {err && <p className="text-sm text-red-400">{err}</p>}
        <div className="flex gap-3 justify-end">
          <button onClick={onClose} className="px-4 py-2 text-sm text-gray-300 hover:text-gray-100 transition-colors">Cancel</button>
          <button
            onClick={submit}
            disabled={busy}
            className="px-4 py-2 text-sm bg-blue-600 hover:bg-blue-500 disabled:bg-blue-800 text-white rounded-lg transition-colors"
          >
            {busy ? "Queuing…" : "Continue →"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Episode row
// ---------------------------------------------------------------------------

function EpisodeRow({
  ep,
  bookId,
  onRefresh,
}: {
  ep: Episode;
  bookId: number;
  onRefresh: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [genVideo, setGenVideo] = useState(false);
  const [regenCommentary, setRegenCommentary] = useState(false);

  async function retryAudio() {
    setRetrying(true);
    try {
      await fetch(`/api/pipeline/episodes/${ep.id}/retry`, { method: "POST" });
    } catch { /* network error – user will see no state change */ }
    setRetrying(false);
    setTimeout(onRefresh, 1500);
  }

  async function generateVideo() {
    setGenVideo(true);
    try {
      await fetch(`/api/pipeline/episodes/${ep.id}/generate-video`, { method: "POST" });
    } catch { /* network error */ }
    setGenVideo(false);
    setTimeout(onRefresh, 2000);
  }

  async function regenerateCommentary() {
    setRegenCommentary(true);
    try {
      await fetch(`/api/pipeline/episodes/${ep.id}/regenerate-commentary`, { method: "POST" });
    } catch { /* network error */ }
    setRegenCommentary(false);
    setTimeout(onRefresh, 2000);
  }

  const needsAudio = !ep.audioUrlFull && ep.status !== "pending";
  const hasError = ep.status === "audio_error" || ep.status === "error";

  return (
    <div className={`border rounded-lg transition-colors ${hasError ? "border-red-800 bg-red-950/20" : "border-gray-700 bg-gray-800/40"}`}>
      {/* Header row */}
      <div
        role="button"
        tabIndex={0}
        className="flex items-center gap-3 px-4 py-3 cursor-pointer hover:bg-gray-700/20 transition-colors"
        onClick={() => setExpanded((v) => !v)}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setExpanded((v) => !v); } }}
      >
        <span className="text-xs text-gray-500 w-8 text-right flex-shrink-0">#{ep.episodeNumber}</span>
        <p className="flex-1 text-sm font-medium text-gray-100 truncate">{ep.title}</p>

        {/* Duration */}
        <span className="text-xs text-gray-500 hidden sm:block">{fmtDur(ep.durationSeconds)}</span>

        {/* Badges */}
        <div className="flex items-center gap-1.5 flex-shrink-0">
          {ep.imageUrl && <span title="Has image" className="text-xs">🖼</span>}
          {ep.audioUrlFull && <span title="Has audio" className="text-xs">🔊</span>}
          {ep.videoShortUrl && <span title="Has video" className="text-xs">🎬</span>}
          {ep.commentary && <span title={`Commentary: ${ep.commentary.length.toLocaleString()} chars`} className="text-xs">💬</span>}
        </div>

        {/* Text stats */}
        <span className="text-xs text-gray-600 hidden md:block tabular-nums">
          {ep.transcript ? `${(ep.transcript.length / 1000).toFixed(0)}K` : "—"}
          {ep.commentary ? ` / ${ep.commentary.length}c` : ""}
        </span>

        <StatusPill status={ep.status} />
        <span className="text-gray-500 text-xs">{expanded ? "▲" : "▼"}</span>
      </div>

      {expanded && (
        <div className="px-4 pb-4 space-y-4 border-t border-gray-700">

          {/* Error */}
          {ep.errorMessage && (
            <div className="mt-3 bg-red-950/40 border border-red-800 rounded p-3 text-xs text-red-300">
              {ep.errorMessage}
            </div>
          )}

          {/* Audio player */}
          {ep.audioUrlFull && (
            <div className="mt-3">
              <p className="text-xs text-gray-400 mb-1">Audio
                {ep.durationSeconds && <> · {fmtDur(ep.durationSeconds)}</>}
                {ep.durationNarrationSecs && <> (narr: {fmtDur(ep.durationNarrationSecs)}</>}
                {ep.durationCommentarySecs && <>, commentary: {fmtDur(ep.durationCommentarySecs)}</>}
                {ep.durationNarrationSecs && <>)</>}
              </p>
              <audio controls src={ep.audioUrlFull} className="w-full h-10" />
              <a href={ep.audioUrlFull} download className="mt-1 inline-flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300 transition-colors">↓ Download audio</a>
            </div>
          )}

          {/* Image preview */}
          {ep.imageUrl && (
            <div className="mt-3">
              <p className="text-xs text-gray-400 mb-1">Episode image</p>
              <img src={ep.imageUrl} alt={ep.title} className="rounded-lg max-h-40 object-cover" />
              {ep.imagePrompt && <p className="text-xs text-gray-500 mt-1 italic truncate">{ep.imagePrompt}</p>}
            </div>
          )}

          {/* Video */}
          {ep.videoShortUrl && (
            <div className="mt-3">
              <p className="text-xs text-gray-400 mb-1">YouTube video</p>
              <a href={ep.videoShortUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-blue-400 hover:text-blue-300 transition-colors break-all">
                {ep.videoShortUrl} ↗
              </a>
            </div>
          )}

          {/* Transcript */}
          {ep.transcript && (
            <details className="mt-3">
              <summary className="text-xs text-gray-400 cursor-pointer hover:text-gray-200 transition-colors">Transcript ({ep.transcript.length.toLocaleString()} chars)</summary>
              <pre className="mt-2 text-xs text-gray-300 whitespace-pre-wrap max-h-64 overflow-y-auto bg-gray-900 rounded p-3 leading-relaxed">{ep.transcript}</pre>
            </details>
          )}

          {/* Intro text */}
          {ep.introText && (
            <details className="mt-2">
              <summary className="text-xs text-gray-400 cursor-pointer hover:text-gray-200 transition-colors">Intro text</summary>
              <p className="mt-2 text-xs text-gray-300 bg-gray-900 rounded p-3 italic">{ep.introText}</p>
            </details>
          )}

          {/* Commentary */}
          {ep.commentary && (
            <details className="mt-2">
              <summary className="text-xs text-gray-400 cursor-pointer hover:text-gray-200 transition-colors">Commentary ({ep.commentary.length.toLocaleString()} chars)</summary>
              <p className="mt-2 text-xs text-gray-300 bg-gray-900 rounded p-3 whitespace-pre-wrap max-h-48 overflow-y-auto">{ep.commentary}</p>
            </details>
          )}

          {/* Actions */}
          <div className="flex flex-wrap gap-2 mt-3 pt-3 border-t border-gray-700">
            {(hasError || needsAudio || ep.audioUrlFull) && (
              <button
                onClick={retryAudio}
                disabled={retrying}
                className="px-3 py-1.5 text-xs bg-gray-700 hover:bg-gray-600 disabled:opacity-50 text-gray-200 rounded transition-colors"
              >
                {retrying ? "Queuing…" : "↻ Retry audio"}
              </button>
            )}
            {!ep.commentary && (
              <button
                onClick={regenerateCommentary}
                disabled={regenCommentary}
                className="px-3 py-1.5 text-xs bg-gray-700 hover:bg-gray-600 disabled:opacity-50 text-gray-200 rounded transition-colors"
              >
                {regenCommentary ? "Queuing…" : "↻ Regen commentary"}
              </button>
            )}
            {ep.audioUrlFull && !ep.videoShortUrl && (
              <button
                onClick={generateVideo}
                disabled={genVideo}
                className="px-3 py-1.5 text-xs bg-gray-700 hover:bg-gray-600 disabled:opacity-50 text-gray-200 rounded transition-colors"
              >
                {genVideo ? "Queuing…" : "🎬 Generate video"}
              </button>
            )}
            {ep.videoShortUrl && (
              <button
                onClick={generateVideo}
                disabled={genVideo}
                className="px-3 py-1.5 text-xs bg-gray-700 hover:bg-gray-600 disabled:opacity-50 text-gray-200 rounded transition-colors"
              >
                {genVideo ? "Queuing…" : "🎬 Regenerate video"}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main page
// ---------------------------------------------------------------------------

export default function BookDetailPage() {
  const params = useParams();
  const router = useRouter();
  const bookId = Number(params?.bookId);

  const [data, setData] = useState<DetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showExtend, setShowExtend] = useState(false);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"episodes" | "jobs" | "settings">("episodes");
  const [genBookVideo, setGenBookVideo] = useState(false);
  const [downloadBusy, setDownloadBusy] = useState<string | null>(null);

  // Edit form state
  const [editProvider, setEditProvider] = useState("");
  const [editModel, setEditModel] = useState("");
  const [editInstructions, setEditInstructions] = useState("");
  const [editCommentaryPrompt, setEditCommentaryPrompt] = useState("");
  const [editSaving, setEditSaving] = useState(false);
  const [editMsg, setEditMsg] = useState<string | null>(null);
  const [llmModels, setLlmModels] = useState<{ id: string; name: string; description?: string }[]>([]);
  const [llmModelsLoading, setLlmModelsLoading] = useState(false);

  const fetchLlmModels = useCallback(async (provider: string) => {
    if (!provider) return;
    setLlmModelsLoading(true);
    setLlmModels([]);
    try {
      const res = await fetch(`/api/admin/llm-models?provider=${provider}`);
      if (res.ok) {
        const data = await res.json();
        setLlmModels(data.models ?? []);
      }
    } catch { /* ignore */ } finally {
      setLlmModelsLoading(false);
    }
  }, []);

  const fetchData = useCallback(async () => {
    if (!bookId) return;
    try {
      const res = await fetch(`/api/pipeline/jobs/${bookId}`);
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error ?? `HTTP ${res.status}`);
        return;
      }
      const d: DetailData = await res.json();
      setData(d);
      if (!editProvider && d.job?.llmProvider) { setEditProvider(d.job.llmProvider); fetchLlmModels(d.job.llmProvider); }
      if (!editModel && d.job?.llmModel) setEditModel(d.job.llmModel);
      if (!editInstructions && d.job?.customInstructions) setEditInstructions(d.job.customInstructions);
      if (!editCommentaryPrompt && d.job?.commentaryPrompt) setEditCommentaryPrompt(d.job.commentaryPrompt);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Network error");
    } finally {
      setLoading(false);
    }
  }, [bookId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Auto-refresh while a job is active
  useEffect(() => {
    if (!data?.job) return;
    const active = ["running", "pending"].includes(data.job.status);
    if (!active) return;
    const id = setInterval(fetchData, 5000);
    return () => clearInterval(id);
  }, [data?.job?.status, fetchData]);

  async function jobAction(path: string, method = "POST", label = "action") {
    setActionBusy(label);
    setActionMsg(null);
    const res = await fetch(`/api/pipeline/jobs/${bookId}/${path}`, { method });
    const d = await res.json().catch(() => ({}));
    setActionBusy(null);
    if (!res.ok) { setActionMsg(`✗ ${d.error ?? "Error"}`); return false; }
    setActionMsg(`✓ ${label}`);
    fetchData();
    return true;
  }

  async function retryAllAudio() {
    setActionBusy("retry-audio");
    setActionMsg(null);
    const res = await fetch(`/api/pipeline/jobs/${bookId}/bulk-audio`, { method: "POST" });
    const d = await res.json().catch(() => ({}));
    setActionBusy(null);
    if (!res.ok) { setActionMsg(`✗ ${d.error ?? "Error"}`); return; }
    setActionMsg(`✓ Queued ${d.queued} audio jobs`);
    fetchData();
  }

  async function saveEdit() {
    setEditSaving(true);
    setEditMsg(null);
    const res = await fetch(`/api/pipeline/jobs/${bookId}/edit`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        llmProvider: editProvider || undefined,
        llmModel: editModel || undefined,
        customInstructions: editInstructions || undefined,
        commentaryPrompt: editCommentaryPrompt || undefined,
      }),
    });
    const d = await res.json().catch(() => ({}));
    setEditSaving(false);
    setEditMsg(res.ok ? "✓ Saved" : `✗ ${d.error ?? "Error"}`);
  }

  async function generateBookVideo() {
    setGenBookVideo(true);
    const res = await fetch(`/api/pipeline/jobs/${bookId}/generate-book-video`, { method: "POST" });
    const d = await res.json().catch(() => ({}));
    setGenBookVideo(false);
    setActionMsg(res.ok ? "✓ Full-book video generation queued" : `✗ ${d.error ?? "Error"}`);
  }

  function download(type: "transcripts" | "commentary") {
    setDownloadBusy(type);
    const url = `/api/pipeline/jobs/${bookId}/download?type=${type}`;
    const a = document.createElement("a");
    a.href = url;
    a.click();
    setTimeout(() => setDownloadBusy(null), 2000);
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <span className="text-gray-400 animate-pulse">Loading…</span>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="space-y-4">
        <Link href="/admin/pipeline" className="text-sm text-blue-400 hover:text-blue-300 transition-colors">← Back to Pipeline</Link>
        <div className="bg-red-950 border border-red-700 rounded-lg p-4 text-red-300">{error ?? "Book not found"}</div>
      </div>
    );
  }

  const { book, job, allJobs, episodes: epList, failedAudioCount } = data;
  const isActive = job && ["running", "pending"].includes(job.status);
  const isPaused = job?.status === "paused";
  const readyCount = epList.filter((e) => e.status === "ready").length;
  const audioCount = epList.filter((e) => !!e.audioUrlFull).length;
  const imageCount = epList.filter((e) => !!e.imageUrl).length;
  const videoCount = epList.filter((e) => !!e.videoShortUrl).length;
  const totalDur = epList.reduce((s, e) => s + (e.durationSeconds ?? 0), 0);

  return (
    <div className="space-y-6 max-w-5xl">

      {/* Breadcrumb */}
      <Link href="/admin/pipeline" className="inline-flex items-center gap-1 text-sm text-blue-400 hover:text-blue-300 transition-colors">
        ← Pipeline
      </Link>

      {/* Book header */}
      <div className="flex flex-col sm:flex-row gap-5 items-start">
        {book.coverImageUrl ? (
          <img src={book.coverImageUrl} alt={book.title} className="w-24 h-36 object-cover rounded-lg border border-gray-700 flex-shrink-0" />
        ) : (
          <div className="w-24 h-36 rounded-lg border border-gray-700 bg-gray-800 flex items-center justify-center flex-shrink-0">
            <span className="text-3xl">📖</span>
          </div>
        )}
        <div className="flex-1 space-y-2">
          <div className="flex items-start gap-3 flex-wrap">
            <h1 className="text-2xl font-serif font-bold text-gray-100 leading-tight">{book.title}</h1>
            <StatusPill status={book.status} />
            {book.audiobookMode && (
              <span className="inline-flex items-center px-2 py-0.5 rounded border text-xs font-medium bg-amber-900/40 text-amber-300 border-amber-700">
                Audiobook
              </span>
            )}
          </div>
          <p className="text-gray-400">by {book.author}</p>

          {/* Stats row */}
          <div className="flex flex-wrap gap-4 text-sm text-gray-400 pt-1">
            <span>{epList.length} episodes</span>
            {totalDur > 0 && <span>{fmtDur(totalDur)} total</span>}
            <span>{audioCount}/{epList.length} audio</span>
            <span>{imageCount}/{epList.length} images</span>
            {videoCount > 0 && <span>{videoCount} videos</span>}
            {book.rawTextLength && <span>{(book.rawTextLength / 1000).toFixed(0)}K chars raw</span>}
          </div>

          {/* Job status */}
          {job && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-gray-500">Latest job:</span>
              <StatusPill status={job.status} />
              {job.currentStep && <span className="text-gray-400">{job.currentStep.replace(/_/g, " ")}</span>}
              {isActive && job.totalEpisodes > 0 && (
                <span className="text-gray-400">{job.episodesDone}/{job.totalEpisodes}</span>
              )}
            </div>
          )}

          {/* Gutenberg link */}
          {book.gutenbergUrl && (
            <a href={book.gutenbergUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-blue-400 hover:text-blue-300 transition-colors">
              Gutenberg #{book.gutenbergId} ↗
            </a>
          )}
        </div>
      </div>

      {/* Action feedback */}
      {actionMsg && (
        <div className={`text-sm rounded px-3 py-2 ${actionMsg.startsWith("✓") ? "bg-emerald-950 border border-emerald-800 text-emerald-300" : "bg-red-950 border border-red-800 text-red-300"}`}>
          {actionMsg}
        </div>
      )}

      {/* Main action buttons */}
      <div className="flex flex-wrap gap-2">
        {(isPaused || (!isActive && job?.status !== "done")) && (
          <button
            onClick={() => jobAction("resume", "POST", "Resume")}
            disabled={!!actionBusy}
            className="px-4 py-2 text-sm bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 text-white rounded-lg transition-colors"
          >
            ▶ Resume
          </button>
        )}
        {isActive && (
          <button
            onClick={() => jobAction("pause", "POST", "Pause")}
            disabled={!!actionBusy}
            className="px-4 py-2 text-sm bg-amber-700 hover:bg-amber-600 disabled:opacity-50 text-white rounded-lg transition-colors"
          >
            ⏸ Pause
          </button>
        )}
        <button
          onClick={() => setShowExtend(true)}
          className="px-4 py-2 text-sm bg-blue-700 hover:bg-blue-600 text-white rounded-lg transition-colors"
        >
          ＋ Continue / Process more
        </button>
        {failedAudioCount > 0 && (
          <button
            onClick={retryAllAudio}
            disabled={actionBusy === "retry-audio"}
            className="px-4 py-2 text-sm bg-gray-700 hover:bg-gray-600 disabled:opacity-50 text-gray-200 rounded-lg transition-colors"
          >
            {actionBusy === "retry-audio" ? "Queuing…" : `↻ Retry ${failedAudioCount} failed audio`}
          </button>
        )}
        {isActive && (
          <button
            onClick={() => jobAction("cancel", "POST", "Cancel")}
            disabled={!!actionBusy}
            className="px-4 py-2 text-sm bg-red-900/60 hover:bg-red-800 disabled:opacity-50 text-red-200 rounded-lg transition-colors"
          >
            ✕ Cancel
          </button>
        )}
      </div>

      {/* Download + video row */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => download("transcripts")}
          disabled={downloadBusy === "transcripts"}
          className="px-3 py-1.5 text-xs bg-gray-700 hover:bg-gray-600 disabled:opacity-50 text-gray-200 rounded transition-colors"
        >
          {downloadBusy === "transcripts" ? "…" : "↓ Transcripts (.txt)"}
        </button>
        <button
          onClick={() => download("commentary")}
          disabled={downloadBusy === "commentary"}
          className="px-3 py-1.5 text-xs bg-gray-700 hover:bg-gray-600 disabled:opacity-50 text-gray-200 rounded transition-colors"
        >
          {downloadBusy === "commentary" ? "…" : "↓ Commentary (.txt)"}
        </button>
        {audioCount > 0 && (
          <button
            onClick={generateBookVideo}
            disabled={genBookVideo}
            className="px-3 py-1.5 text-xs bg-gray-700 hover:bg-gray-600 disabled:opacity-50 text-gray-200 rounded transition-colors"
          >
            {genBookVideo ? "Queuing…" : "🎬 Generate full-book video"}
          </button>
        )}
      </div>

      {/* Live pipeline progress (shown for active/errored jobs) */}
      {job && (isActive || job.status === "error") && (
        <div className={`rounded-lg border p-4 space-y-3 ${job.status === "error" ? "border-red-800 bg-red-950/20" : "border-blue-800 bg-blue-950/20"}`}>
          <div className="flex items-center gap-3">
            <StatusPill status={job.status} />
            <span className="text-sm text-gray-200 font-medium">
              {job.currentStep?.replace(/_/g, " ") ?? "Starting…"}
            </span>
            {isActive && job.totalEpisodes > 0 && (
              <span className="text-xs text-gray-400 ml-auto">{job.episodesDone}/{job.totalEpisodes} episodes</span>
            )}
          </div>
          {isActive && job.totalEpisodes > 0 && (
            <div>
              <div className="h-1.5 bg-gray-700 rounded-full overflow-hidden">
                <div
                  className="h-full bg-blue-500 rounded-full transition-all duration-500"
                  style={{ width: `${Math.round((job.episodesDone / job.totalEpisodes) * 100)}%` }}
                />
              </div>
            </div>
          )}
          {job.errorMessage && (
            <p className="text-xs text-red-400 bg-red-950/40 rounded p-2">{job.errorMessage}</p>
          )}
          {job.stepsLog && job.stepsLog.length > 0 && (
            <div className="space-y-1 max-h-48 overflow-y-auto">
              {job.stepsLog.map((s, i) => (
                <div key={i} className="flex items-start gap-2 text-xs">
                  <span className={`flex-shrink-0 ${s.status === "ok" ? "text-emerald-400" : s.status === "error" ? "text-red-400" : "text-amber-400"}`}>
                    {s.status === "ok" ? "✓" : s.status === "error" ? "✗" : "⊘"} {s.step}
                  </span>
                  {s.message && <span className="text-gray-400">{s.message}</span>}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tabs */}
      <div className="border-b border-gray-700">
        <div className="flex gap-0">
          {(["episodes", "jobs", "settings"] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors capitalize ${
                activeTab === tab
                  ? "border-blue-400 text-blue-400"
                  : "border-transparent text-gray-400 hover:text-gray-200"
              }`}
            >
              {tab === "episodes" ? `Episodes (${epList.length})` : tab === "jobs" ? `Job history (${allJobs.length})` : "Settings"}
            </button>
          ))}
        </div>
      </div>

      {/* Episodes tab */}
      {activeTab === "episodes" && (
        <div className="space-y-2">
          {/* Episode status summary */}
          {epList.length > 0 && (
            <div className="flex flex-wrap gap-3 text-xs text-gray-400 pb-2 border-b border-gray-700/50">
              {readyCount > 0 && <span className="text-emerald-400">{readyCount} ready</span>}
              {failedAudioCount > 0 && <span className="text-red-400">{failedAudioCount} audio errors</span>}
              {epList.filter((e) => e.status === "commentary_done").length > 0 && (
                <span className="text-amber-400">{epList.filter((e) => e.status === "commentary_done").length} awaiting audio</span>
              )}
              {epList.filter((e) => e.status === "pending").length > 0 && (
                <span>{epList.filter((e) => e.status === "pending").length} pending</span>
              )}
              {epList.some((e) => e.commentary) && (
                <span className="ml-auto">Avg commentary: {Math.round(epList.filter((e) => e.commentary).reduce((s, e) => s + (e.commentary?.length ?? 0), 0) / epList.filter((e) => e.commentary).length)} chars</span>
              )}
            </div>
          )}
          {epList.length === 0 ? (
            <p className="text-sm text-gray-400 py-6 text-center">No episodes yet — start or continue the pipeline.</p>
          ) : (
            epList.map((ep) => (
              <EpisodeRow key={ep.id} ep={ep} bookId={bookId} onRefresh={fetchData} />
            ))
          )}
        </div>
      )}

      {/* Job history tab */}
      {activeTab === "jobs" && (
        <div className="space-y-3">
          {allJobs.length === 0 ? (
            <p className="text-sm text-gray-400 py-6 text-center">No pipeline jobs found.</p>
          ) : (
            allJobs.map((j, idx) => (
              <div key={j.id} className="bg-gray-800 border border-gray-700 rounded-lg p-4 space-y-2">
                <div className="flex items-center gap-3 flex-wrap">
                  <span className="text-sm font-medium text-gray-200">Job #{j.id}</span>
                  <StatusPill status={j.status} />
                  {j.currentStep && <span className="text-xs text-gray-400">{j.currentStep}</span>}
                  <span className="text-xs text-gray-500 ml-auto">{fmtDate(j.createdAt)}</span>
                </div>
                <div className="flex flex-wrap gap-3 text-xs text-gray-400">
                  {j.llmProvider && <span>LLM: {j.llmProvider}{j.llmModel ? ` / ${j.llmModel}` : ""}</span>}
                  {j.maxChars && <span>Max chars: {j.maxChars.toLocaleString()}</span>}
                  {j.episodeLength && <span>Episode length: {j.episodeLength}</span>}
                  {j.skipCommentary && <span className="text-amber-400">no commentary</span>}
                  {j.skipAtmosphere && <span className="text-amber-400">no atmosphere</span>}
                  {j.audiobookMode && <span className="text-amber-400">audiobook mode</span>}
                  {j.multiVoice && <span className="text-blue-400">multi-voice</span>}
                  {j.totalEpisodes > 0 && <span>{j.episodesDone}/{j.totalEpisodes} episodes</span>}
                </div>
                {j.errorMessage && (
                  <p className="text-xs text-red-400">{j.errorMessage}</p>
                )}
                {j.completedAt && (
                  <p className="text-xs text-gray-500">Completed: {fmtDate(j.completedAt)}</p>
                )}
                {j.stepsLog && j.stepsLog.length > 0 && (
                  <details open={idx === 0 || j.status === "error"}>
                    <summary className="text-xs text-gray-500 cursor-pointer hover:text-gray-300 transition-colors">Steps log ({j.stepsLog.length} entries)</summary>
                    <div className="mt-2 space-y-1">
                      {j.stepsLog.map((s, i) => (
                        <div key={i} className="flex items-start gap-2 text-xs">
                          <span className={`flex-shrink-0 ${s.status === "ok" ? "text-emerald-400" : s.status === "error" ? "text-red-400" : "text-amber-400"}`}>
                            {s.status === "ok" ? "✓" : s.status === "error" ? "✗" : "⊘"} {s.step}
                          </span>
                          {s.message && <span className="text-gray-400">{s.message}</span>}
                          <span className="text-gray-600 ml-auto flex-shrink-0">{fmtDate(s.ts)}</span>
                        </div>
                      ))}
                    </div>
                  </details>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Settings tab */}
      {activeTab === "settings" && (
        <div className="space-y-5 max-w-lg">
          <p className="text-sm text-gray-400">
            These settings apply to the active/paused job. Changes take effect at the next pipeline step.
          </p>

          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1">LLM Provider</label>
              <select
                value={editProvider}
                onChange={(e) => { setEditProvider(e.target.value); setEditModel(""); fetchLlmModels(e.target.value); }}
                className="w-full bg-gray-800 border border-gray-600 rounded px-3 py-2 text-gray-100 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
              >
                <option value="anthropic">Anthropic</option>
                <option value="gemini">Google Gemini</option>
                <option value="groq">Groq</option>
                <option value="openrouter">OpenRouter</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1">LLM Model <span className="text-gray-500 font-normal">(optional)</span></label>
              <select
                value={editModel}
                onChange={(e) => setEditModel(e.target.value)}
                disabled={llmModelsLoading}
                className="w-full bg-gray-800 border border-gray-600 rounded px-3 py-2 text-gray-100 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 disabled:opacity-50"
              >
                <option value="">{llmModelsLoading ? "Loading models…" : "Default (auto)"}</option>
                {llmModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}{m.description ? ` — ${m.description}` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1">Custom AI instructions <span className="text-gray-500 font-normal">(optional)</span></label>
              <textarea
                value={editInstructions}
                onChange={(e) => setEditInstructions(e.target.value)}
                rows={3}
                className="w-full bg-gray-800 border border-gray-600 rounded px-3 py-2 text-gray-100 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 resize-y"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1">Commentary prompt <span className="text-gray-500 font-normal">(optional)</span></label>
              <textarea
                value={editCommentaryPrompt}
                onChange={(e) => setEditCommentaryPrompt(e.target.value)}
                rows={4}
                className="w-full bg-gray-800 border border-gray-600 rounded px-3 py-2 text-gray-100 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 resize-y"
              />
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={saveEdit}
                disabled={editSaving}
                className="px-4 py-2 text-sm bg-blue-600 hover:bg-blue-500 disabled:bg-blue-800 text-white rounded-lg transition-colors"
              >
                {editSaving ? "Saving…" : "Save changes"}
              </button>
              {editMsg && (
                <span className={`text-sm ${editMsg.startsWith("✓") ? "text-emerald-400" : "text-red-400"}`}>{editMsg}</span>
              )}
            </div>
          </div>

          {/* Book metadata */}
          <div className="pt-4 border-t border-gray-700 space-y-2">
            <h3 className="text-sm font-medium text-gray-300">Book info</h3>
            <dl className="space-y-1 text-sm">
              {[
                ["Created", fmtDate(book.createdAt)],
                ["Updated", fmtDate(book.updatedAt)],
                ["Processing stage", book.processingStage ?? "—"],
                ["Raw text", book.rawTextLength ? `${book.rawTextLength.toLocaleString()} chars` : "—"],
                ["Voice ID", book.voiceId ?? "default"],
                ["Host ID", book.hostId ? String(book.hostId) : "—"],
                ["Audiobook mode", book.audiobookMode ? "Yes" : "No"],
                ["Sleep rated", book.isSleepRated ? "Yes" : "No"],
              ].map(([k, v]) => (
                <div key={k} className="flex gap-2">
                  <dt className="text-gray-500 w-36 flex-shrink-0">{k}</dt>
                  <dd className="text-gray-300">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      )}

      {/* Extend modal */}
      {showExtend && (
        <ExtendModal
          book={book}
          latestJob={job}
          onClose={() => setShowExtend(false)}
          onSuccess={fetchData}
        />
      )}
    </div>
  );
}
