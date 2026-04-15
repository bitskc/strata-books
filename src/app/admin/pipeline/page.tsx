"use client";

import { useState, useEffect, useCallback, useRef } from "react";

interface StepLog {
  step: string;
  status: "ok" | "error" | "skip";
  message?: string;
  ts: string;
}

interface Job {
  jobId: number;
  bookId: number;
  bookTitle: string;
  bookAuthor: string;
  bookStatus: string;
  processingStage: string | null;
  gutenbergUrl: string | null;
  jobStatus: "pending" | "running" | "done" | "error";
  currentStep: string | null;
  totalEpisodes: number;
  episodesDone: number;
  errorMessage: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
}

interface EpisodeRow {
  id: number;
  episodeNumber: number;
  title: string;
  status: string;
  durationSeconds: number | null;
  mustRead: boolean;
  sceneMood: string | null;
  hasAudio: string | null;
}

function StatusBadge({ status }: { status: string }) {
  const colors: Record<string, string> = {
    pending: "bg-yellow-500/20 text-yellow-400",
    running: "bg-blue-500/20 text-blue-400 animate-pulse",
    done: "bg-green-500/20 text-green-400",
    error: "bg-red-500/20 text-red-400",
    ready: "bg-green-500/20 text-green-400",
    processing: "bg-blue-500/20 text-blue-400",
    queued: "bg-yellow-500/20 text-yellow-400",
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${colors[status] || "bg-[#2C1810] text-[#8B7D6B]"}`}
    >
      {status}
    </span>
  );
}

function ProgressBar({
  done,
  total,
}: {
  done: number;
  total: number;
}) {
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  return (
    <div className="mt-2">
      <div className="flex justify-between text-xs text-[#8B7D6B] mb-1">
        <span>
          {done} / {total} episodes
        </span>
        <span>{pct}%</span>
      </div>
      <div className="h-1.5 bg-[#2C1810] rounded-full overflow-hidden">
        <div
          className="h-full bg-[#C9A84C] rounded-full transition-all duration-500"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

const CHAR_PRESETS = [
  { label: "~2 chapters (50K chars) — quick test", value: 50000 },
  { label: "~5 chapters (120K chars)", value: 120000 },
  { label: "~10 chapters (250K chars)", value: 250000 },
  { label: "Full book (slow / expensive)", value: 0 },
];

export default function PipelinePage() {
  const [url, setUrl] = useState("");
  const [maxChars, setMaxChars] = useState(50000);
  const [voiceId, setVoiceId] = useState("");
  const [voiceSearch, setVoiceSearch] = useState("");
  const [voiceFocused, setVoiceFocused] = useState(false);
  const [previewAudio, setPreviewAudio] = useState<HTMLAudioElement | null>(null);
  const [playingVoiceId, setPlayingVoiceId] = useState<string | null>(null);
  const [showFullBookConfirm, setShowFullBookConfirm] = useState(false);
  const [voices, setVoices] = useState<{ voiceId: string; name: string; category: string; gender: string | null; accent: string | null; previewUrl: string | null }[]>([]);
  const [voicesLoading, setVoicesLoading] = useState(false);
  const [llmProvider, setLlmProvider] = useState("anthropic");
  const [llmProviders, setLlmProviders] = useState<{ value: string; label: string; description: string; available: boolean }[]>([]);
  const [llmProvidersLoading, setLlmProvidersLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [retrying, setRetrying] = useState<number | null>(null);
  const [triggerResult, setTriggerResult] = useState<{
    success?: boolean;
    error?: string;
    bookId?: number;
    jobId?: number;
    maxChars?: number;
    message?: string;
  } | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [expandedJob, setExpandedJob] = useState<number | null>(null);
  const [jobDetail, setJobDetail] = useState<{
    episodes: EpisodeRow[];
    stepsLog?: StepLog[];
  } | null>(null);
  const pollingRef = useRef<NodeJS.Timeout | null>(null);

  const fetchVoices = useCallback(async () => {
    setVoicesLoading(true);
    try {
      const res = await fetch("/api/admin/voices");
      if (res.ok) {
        const data = await res.json();
        setVoices(data.voices ?? []);
      }
    } catch {
      // ignore
    } finally {
      setVoicesLoading(false);
    }
  }, []);

  const fetchLlmProviders = useCallback(async () => {
    setLlmProvidersLoading(true);
    try {
      const res = await fetch("/api/admin/llm-providers");
      if (res.ok) {
        const data = await res.json();
        setLlmProviders(data.providers ?? []);
        // Auto-select first available provider if anthropic isn't available
        const available = (data.providers ?? []).filter((p: { available: boolean }) => p.available);
        if (available.length > 0 && !available.some((p: { value: string }) => p.value === "anthropic")) {
          setLlmProvider(available[0].value);
        }
      }
    } catch {
      // ignore
    } finally {
      setLlmProvidersLoading(false);
    }
  }, []);

  const fetchJobs = useCallback(async () => {
    try {
      const res = await fetch("/api/pipeline/jobs");
      if (res.ok) {
        const data = await res.json();
        setJobs(data.jobs || []);
      }
    } catch {
      // ignore polling errors
    }
  }, []);

  const fetchJobDetail = useCallback(async (bookId: number) => {
    try {
      const res = await fetch(`/api/pipeline/jobs/${bookId}`);
      if (res.ok) {
        const data = await res.json();
        setJobDetail({
          episodes: data.episodes || [],
          stepsLog: data.job?.stepsLog || [],
        });
      }
    } catch {
      // ignore
    }
  }, []);

  const hasActiveJobs = (jobList: typeof jobs) =>
    jobList.some((j) => j.jobStatus === "pending" || j.jobStatus === "running");

  useEffect(() => {
    fetchJobs();
    fetchVoices();
    fetchLlmProviders();
    pollingRef.current = setInterval(fetchJobs, 5000);

    // Stop polling when tab is backgrounded; resume when it becomes visible again
    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (pollingRef.current) clearInterval(pollingRef.current);
        pollingRef.current = null;
      } else {
        void fetchJobs();
        pollingRef.current = setInterval(fetchJobs, 5000);
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      if (pollingRef.current) clearInterval(pollingRef.current);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [fetchJobs, fetchVoices, fetchLlmProviders]);

  // Stop polling when no active/pending jobs remain
  useEffect(() => {
    if (!hasActiveJobs(jobs) && pollingRef.current) {
      clearInterval(pollingRef.current);
      pollingRef.current = null;
    } else if (hasActiveJobs(jobs) && !pollingRef.current && !document.hidden) {
      pollingRef.current = setInterval(fetchJobs, 5000);
    }
  }, [jobs, fetchJobs]);

  useEffect(() => {
    if (expandedJob !== null) {
      fetchJobDetail(expandedJob);
      const t = setInterval(() => fetchJobDetail(expandedJob), 5000);
      return () => clearInterval(t);
    }
  }, [expandedJob, fetchJobDetail]);

  async function handleTrigger(e: React.FormEvent) {
    e.preventDefault();
    if (!url.trim()) return;

    setSubmitting(true);
    setTriggerResult(null);

    try {
      const res = await fetch("/api/pipeline/trigger", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gutenbergUrl: url.trim(),
          maxChars: maxChars || undefined,
          voiceId: voiceId || undefined,
          llmProvider,
        }),
      });
      const data = await res.json();
      setTriggerResult(data);
      if (data.success) {
        setUrl("");
        fetchJobs();
        setExpandedJob(data.bookId);
      }
    } catch {
      setTriggerResult({ error: "Network error. Please try again." });
    } finally {
      setSubmitting(false);
    }
  }

  function handlePreview(url: string | null, vid: string) {
    if (!url) return;
    if (previewAudio) {
      previewAudio.pause();
      previewAudio.src = "";
    }
    if (playingVoiceId === vid) {
      setPlayingVoiceId(null);
      setPreviewAudio(null);
      return;
    }
    const audio = new Audio(url);
    audio.onended = () => setPlayingVoiceId(null);
    audio.play();
    setPreviewAudio(audio);
    setPlayingVoiceId(vid);
  }

  async function handleRetry(bookId: number) {
    setRetrying(bookId);
    try {
      const res = await fetch(`/api/pipeline/jobs/${bookId}/retry`, { method: "POST" });
      if (res.ok) {
        fetchJobs();
        setExpandedJob(bookId);
      }
    } catch {
      // ignore — jobs list will reflect state on next poll
    } finally {
      setRetrying(null);
    }
  }

  function formatStep(step: string | null): string {
    if (!step) return "—";
    const match = step.match(/^(commentary|audio):(\d+)\/(\d+)$/);
    if (match) {
      const label = match[1] === "commentary" ? "Generating commentary" : "Rendering audio";
      return `${label} — Episode ${match[2]} of ${match[3]}`;
    }
    const labels: Record<string, string> = {
      queued: "Queued",
      ingest: "Fetching from Gutenberg",
      segmentation: "Segmenting chapters",
      "insert-episodes": "Saving episodes",
      commentary: "Generating commentary",
      audio_generation: "Audio generation",
      complete: "Complete",
      enqueue_failed: "Failed to enqueue",
    };
    return labels[step] ?? step;
  }

  const activeJobs = jobs.filter(
    (j) => j.jobStatus === "running" || j.jobStatus === "pending"
  );

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-3xl font-serif font-bold text-[#F5F0E8]">
          Content Pipeline
        </h1>
        <p className="text-[#8B7D6B] mt-2 text-sm">
          Paste a Project Gutenberg URL to kick off the full processing pipeline.
        </p>
      </div>

      {/* Trigger form */}
      <div className="bg-[#1A1410] border border-[#2C1810] rounded-lg p-6 mb-8">
        <h2 className="text-sm font-medium uppercase tracking-widest text-[#8B7D6B] mb-4">
          Add New Book
        </h2>
        <form onSubmit={handleTrigger} className="space-y-4">
          {/* URL */}
          <div>
            <label className="block text-xs text-[#8B7D6B] mb-1">Gutenberg URL or ID</label>
            <input
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://www.gutenberg.org/ebooks/28054"
              className="w-full bg-[#0F0B08] border border-[#2C1810] rounded px-4 py-3 text-[#F5F0E8] placeholder-[#8B7D6B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A84C] focus:border-[#C9A84C] text-sm transition-colors"
            />
            <p className="mt-1.5 text-xs text-[#8B7D6B]">
              Also accepts: <span className="font-mono">/files/28054/28054-0.txt</span> or bare ID <span className="font-mono">28054</span>
            </p>
          </div>

          {/* Scope */}
          <div>
            <label className="block text-xs text-[#8B7D6B] mb-1">Scope</label>
            <select
              value={maxChars}
              onChange={(e) => {
                const val = Number(e.target.value);
                setMaxChars(val);
                if (val !== 0) setShowFullBookConfirm(false);
              }}
              className="bg-[#0F0B08] border border-[#2C1810] rounded px-3 py-2 text-[#F5F0E8] text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A84C] focus:border-[#C9A84C] transition-colors"
            >
              {CHAR_PRESETS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-xs text-[#8B7D6B]">Limit AI characters to control API cost. Use a small scope for testing.</p>
            {maxChars === 0 && !showFullBookConfirm && (
              <div className="mt-2 flex items-center gap-3 bg-yellow-500/10 border border-yellow-500/20 rounded px-3 py-2">
                <span className="text-xs text-yellow-400">⚠ Full book processing is slow and expensive. Are you sure?</span>
                <button
                  type="button"
                  onClick={() => setShowFullBookConfirm(true)}
                  className="text-xs font-semibold text-yellow-400 underline hover:text-yellow-300 whitespace-nowrap"
                >
                  Yes, proceed
                </button>
              </div>
            )}
          </div>

          {/* LLM Provider */}
          <div>
            <label className="block text-xs text-[#8B7D6B] mb-1">LLM Provider</label>
            <select
              value={llmProvider}
              onChange={(e) => setLlmProvider(e.target.value)}
              disabled={llmProvidersLoading}
              className="bg-[#0F0B08] border border-[#2C1810] rounded px-3 py-2 text-[#F5F0E8] text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A84C] focus:border-[#C9A84C] transition-colors disabled:opacity-50"
            >
              {llmProviders.length > 0
                ? llmProviders.map((p) => (
                    <option key={p.value} value={p.value} disabled={!p.available}>
                      {p.label}{p.available ? "" : " (no API key)"}
                    </option>
                  ))
                : <option value="anthropic">Anthropic (Claude)</option>
              }
            </select>
            {llmProviders.length > 0 && (
              <p className="mt-1.5 text-xs text-[#8B7D6B]">
                {llmProviders.find((p) => p.value === llmProvider)?.description ?? "Select the AI model provider for segmentation and commentary."}
              </p>
            )}
          </div>

          {/* Voice picker */}
          <div>
            <label className="block text-xs text-[#8B7D6B] mb-1">Narrator Voice</label>
            <div className="relative">
              <input
                type="text"
                value={voiceSearch}
                onChange={(e) => { setVoiceSearch(e.target.value); setVoiceId(""); }}
                onFocus={() => setVoiceFocused(true)}
                onBlur={() => setTimeout(() => setVoiceFocused(false), 150)}
                placeholder={voicesLoading ? "Loading voices…" : "Search by name, gender, or accent…"}
                disabled={voicesLoading}
                className="w-full bg-[#0F0B08] border border-[#2C1810] rounded px-3 py-2 text-[#F5F0E8] placeholder-[#8B7D6B] text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A84C] focus:border-[#C9A84C] transition-colors disabled:opacity-50"
              />
              {voiceFocused && voices.length > 0 && (
                <div className="absolute z-10 left-0 right-0 top-full mt-1 max-h-52 overflow-y-auto border border-[#2C1810] rounded bg-[#0F0B08] shadow-xl divide-y divide-[#2C1810]">
                  {voices
                    .filter((v) => {
                      if (!voiceSearch.trim()) return true;
                      const q = voiceSearch.toLowerCase();
                      return (
                        v.name.toLowerCase().includes(q) ||
                        (v.gender?.toLowerCase().includes(q) ?? false) ||
                        (v.accent?.toLowerCase().includes(q) ?? false) ||
                        v.category.toLowerCase().includes(q)
                      );
                    })
                    .slice(0, 20)
                    .map((v) => (
                      <div
                        key={v.voiceId}
                        className={`flex items-center gap-2 px-3 py-2 text-xs cursor-pointer transition-colors hover:bg-[#1A1410] ${voiceId === v.voiceId ? "bg-[#C9A84C]/10" : ""}`}
                      >
                        <button
                          type="button"
                          className="flex-1 flex items-center justify-between text-left"
                          onMouseDown={(e) => {
                            e.preventDefault(); // prevent blur before click registers
                            setVoiceId(v.voiceId);
                            setVoiceSearch(v.name);
                            setVoiceFocused(false);
                          }}
                        >
                          <span className={`font-medium ${voiceId === v.voiceId ? "text-[#C9A84C]" : "text-[#F5F0E8]"}`}>{v.name}</span>
                          <span className="text-[#8B7D6B] shrink-0 ml-4">
                            {[v.category, v.gender, v.accent].filter(Boolean).join(" · ")}
                          </span>
                        </button>
                        {v.previewUrl && (
                          <button
                            type="button"
                            onMouseDown={(e) => { e.preventDefault(); handlePreview(v.previewUrl, v.voiceId); }}
                            className="shrink-0 w-6 h-6 flex items-center justify-center rounded-full border border-[#2C1810] hover:border-[#C9A84C] text-[#8B7D6B] hover:text-[#C9A84C] transition-colors"
                            title="Preview voice"
                          >
                            {playingVoiceId === v.voiceId ? "■" : "▶"}
                          </button>
                        )}
                      </div>
                    ))}
                </div>
              )}
            </div>
            {voiceId ? (
              <p className="mt-1.5 text-xs text-[#8B7D6B]">
                Voice: <span className="text-[#C9A84C]">{voiceSearch}</span>
                {" · "}
                <button
                  type="button"
                  onClick={() => { setVoiceId(""); setVoiceSearch(""); }}
                  className="underline hover:text-[#F5F0E8]"
                >
                  clear
                </button>
              </p>
            ) : (
              <p className="mt-1.5 text-xs text-[#8B7D6B]">Leave blank to use the default narrator voice.</p>
            )}
          </div>

          {/* Submit */}
          <button
            type="submit"
            disabled={submitting || !url.trim() || (maxChars === 0 && !showFullBookConfirm)}
            className="w-full bg-[#C9A84C] text-[#0F0B08] font-semibold px-6 py-3 rounded hover:bg-[#A88B3A] transition-colors disabled:opacity-50 disabled:cursor-not-allowed text-sm"
          >
            {submitting ? "Starting…" : "Run Pipeline"}
          </button>
        </form>

        {triggerResult && (
          <div
            className={`mt-4 text-sm px-4 py-3 rounded ${
              triggerResult.success
                ? "bg-green-500/10 border border-green-500/20 text-green-400"
                : "bg-red-500/10 border border-red-500/20 text-red-400"
            }`}
          >
            {triggerResult.success
              ? triggerResult.message || `Pipeline started — Book ID ${triggerResult.bookId}, Job ID ${triggerResult.jobId}`
              : triggerResult.error}
          </div>
        )}
      </div>

      {/* Active jobs */}
      {activeJobs.length > 0 && (
        <div className="bg-[#1A1410] border border-blue-500/20 rounded-lg p-6 mb-6">
          <h2 className="text-sm font-medium uppercase tracking-widest text-blue-400 mb-4">
            Active Jobs ({activeJobs.length})
          </h2>
          <div className="space-y-4">
            {activeJobs.map((job) => (
              <div key={job.jobId}>
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-medium text-[#F5F0E8] text-sm">
                      {job.bookTitle}
                    </span>
                    <span className="text-[#8B7D6B] text-xs ml-2">
                      by {job.bookAuthor}
                    </span>
                  </div>
                  <StatusBadge status={job.jobStatus} />
                </div>
                <p className="text-xs text-[#8B7D6B] mt-1">
                  {formatStep(job.currentStep)}
                </p>
                <ProgressBar done={job.episodesDone} total={job.totalEpisodes} />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* All jobs */}
      <div className="bg-[#1A1410] border border-[#2C1810] rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-[#2C1810] flex items-center justify-between">
          <h2 className="text-sm font-medium uppercase tracking-widest text-[#8B7D6B]">
            All Jobs
          </h2>
          <span className="text-xs text-[#8B7D6B]">{jobs.length} total</span>
        </div>

        {jobs.length === 0 ? (
          <div className="px-6 py-12 text-center text-[#8B7D6B] text-sm">
            No pipeline jobs yet. Paste a Gutenberg URL above to get started.
          </div>
        ) : (
          <div className="divide-y divide-[#2C1810]">
            {jobs.map((job) => (
              <div key={job.jobId}>
                <button
                  className="w-full text-left px-6 py-4 hover:bg-[#2C1810]/30 transition-colors"
                  onClick={() =>
                    setExpandedJob(
                      expandedJob === job.bookId ? null : job.bookId
                    )
                  }
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span className="text-[#F5F0E8] text-sm font-medium">
                        {job.bookTitle}
                      </span>
                      <span className="text-[#8B7D6B] text-xs">
                        by {job.bookAuthor}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <StatusBadge status={job.jobStatus} />
                      <span className="text-[#8B7D6B] text-xs">
                        {expandedJob === job.bookId ? "▲" : "▼"}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 mt-1">
                    <span className="text-xs text-[#8B7D6B]">
                      {job.totalEpisodes} episodes
                    </span>
                    {job.currentStep && (
                      <span className="text-xs text-[#8B7D6B]">
                        {formatStep(job.currentStep)}
                      </span>
                    )}
                    <span className="text-xs text-[#8B7D6B]">
                      {new Date(job.createdAt).toLocaleString()}
                    </span>
                  </div>
                  {job.jobStatus === "running" && (
                    <ProgressBar
                      done={job.episodesDone}
                      total={job.totalEpisodes}
                    />
                  )}
                  {job.errorMessage && (
                    <p className="text-xs text-red-400 mt-1">
                      {job.errorMessage}
                    </p>
                  )}
                </button>

                {/* Retry button for error jobs */}
                {job.jobStatus === "error" && (
                  <div className="px-6 py-2 border-t border-[#2C1810] flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => handleRetry(job.bookId)}
                      disabled={retrying === job.bookId}
                      className="text-xs font-semibold text-[#C9A84C] hover:text-[#A88B3A] disabled:opacity-50 transition-colors"
                    >
                      {retrying === job.bookId ? "Requeueing…" : "↻ Retry pipeline"}
                    </button>
                    <span className="text-xs text-[#8B7D6B]">Resets incomplete episodes and re-runs from the start.</span>
                  </div>
                )}

                {expandedJob === job.bookId && jobDetail && (
                  <div className="px-6 pb-6 border-t border-[#2C1810]">
                    {/* Full error message */}
                    {job.errorMessage && (
                      <div className="mt-4 bg-red-500/10 border border-red-500/20 rounded p-3">
                        <p className="text-xs font-semibold text-red-400 mb-1">Error</p>
                        <p className="text-xs text-red-300 font-mono whitespace-pre-wrap break-all">{job.errorMessage}</p>
                      </div>
                    )}

                    {/* Episodes table */}
                    {jobDetail.episodes.length > 0 && (
                      <div className="mt-4">
                        <h3 className="text-xs font-medium uppercase tracking-widest text-[#8B7D6B] mb-3">
                          Episodes ({jobDetail.episodes.length})
                        </h3>
                        <div className="overflow-x-auto">
                          <table className="w-full text-xs">
                            <thead>
                              <tr className="text-[#8B7D6B] border-b border-[#2C1810]">
                                <th className="text-left pb-2 pr-4">#</th>
                                <th className="text-left pb-2 pr-4">Title</th>
                                <th className="text-left pb-2 pr-4">Mood</th>
                                <th className="text-left pb-2 pr-4">Status</th>
                                <th className="text-left pb-2 pr-4">Duration</th>
                                <th className="text-left pb-2">Audio</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#2C1810]">
                              {jobDetail.episodes.map((ep) => (
                                <tr key={ep.id} className="text-[#F5F0E8]">
                                  <td className="py-2 pr-4 text-[#8B7D6B]">
                                    {ep.episodeNumber}
                                  </td>
                                  <td className="py-2 pr-4 max-w-xs truncate">
                                    {ep.mustRead && (
                                      <span className="text-[#C9A84C] mr-1">★</span>
                                    )}
                                    {ep.title}
                                  </td>
                                  <td className="py-2 pr-4 text-[#8B7D6B]">
                                    {ep.sceneMood || "—"}
                                  </td>
                                  <td className="py-2 pr-4">
                                    <StatusBadge status={ep.status} />
                                  </td>
                                  <td className="py-2 pr-4 text-[#8B7D6B]">
                                    {ep.durationSeconds
                                      ? `${Math.floor(ep.durationSeconds / 60)}m ${ep.durationSeconds % 60}s`
                                      : "—"}
                                  </td>
                                  <td className="py-2">
                                    {ep.hasAudio ? (
                                      <span className="text-green-400">✓</span>
                                    ) : (
                                      <span className="text-[#8B7D6B]">—</span>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    {/* Steps log */}
                    {jobDetail.stepsLog && jobDetail.stepsLog.length > 0 && (
                      <div className="mt-6">
                        <h3 className="text-xs font-medium uppercase tracking-widest text-[#8B7D6B] mb-3">
                          Step Log
                        </h3>
                        <div className="bg-[#0F0B08] rounded p-4 space-y-1 max-h-64 overflow-y-auto">
                          {jobDetail.stepsLog.map((entry, i) => (
                            <div
                              key={i}
                              className={`text-xs flex items-start gap-2 ${
                                entry.status === "error"
                                  ? "text-red-400"
                                  : entry.status === "skip"
                                  ? "text-yellow-400"
                                  : "text-green-400"
                              }`}
                            >
                              <span className="shrink-0">
                                {entry.status === "ok"
                                  ? "✓"
                                  : entry.status === "error"
                                  ? "✗"
                                  : "↷"}
                              </span>
                              <span className="text-[#8B7D6B] shrink-0">
                                {new Date(entry.ts).toLocaleTimeString()}
                              </span>
                              <span className="font-mono">{entry.step}</span>
                              {entry.message && (
                                <span className="text-[#8B7D6B] truncate">
                                  — {entry.message}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
