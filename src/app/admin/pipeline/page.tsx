"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { useSearchParams } from "next/navigation";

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
  jobStatus: "pending" | "running" | "paused" | "done" | "error";
  currentStep: string | null;
  totalEpisodes: number;
  episodesDone: number;
  errorMessage: string | null;
  llmProvider: string | null;
  llmModel: string | null;
  customInstructions: string | null;
  commentaryPrompt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  updatedAt: string | null;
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
  updatedAt: string | null;
  errorMessage: string | null;
  commentary: string | null;
  transcript: string | null;
}

function StatusBadge({ status }: { status: string }) {
  const config: Record<string, { bg: string; icon: string }> = {
    pending: { bg: "bg-amber-500/15 text-amber-300", icon: "○" },
    running: { bg: "bg-violet-500/15 text-violet-300 animate-pulse", icon: "⟳" },
    paused: { bg: "bg-sky-500/15 text-sky-300", icon: "⏸" },
    done: { bg: "bg-blue-500/15 text-blue-300", icon: "✓" },
    error: { bg: "bg-red-500/15 text-red-300", icon: "✗" },
    ready: { bg: "bg-blue-500/15 text-blue-300", icon: "✓" },
    text_ready: { bg: "bg-blue-500/15 text-blue-300", icon: "✓" },
    processing: { bg: "bg-violet-500/15 text-violet-300", icon: "⟳" },
    queued: { bg: "bg-amber-500/15 text-amber-300", icon: "○" },
    commentary_done: { bg: "bg-blue-500/15 text-blue-300", icon: "✓" },
    audio_error: { bg: "bg-red-500/15 text-red-300", icon: "✗" },
  };
  const c = config[status] || { bg: "bg-gray-700 text-gray-400", icon: "?" };
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-sm font-medium ${c.bg}`}
    >
      <span aria-hidden="true">{c.icon}</span>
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
      <div className="flex justify-between text-sm text-gray-400 mb-1">
        <span>
          {done} / {total} episodes
        </span>
        <span>{pct}%</span>
      </div>
      <div className="h-2 bg-gray-700 rounded-full overflow-hidden">
        <div
          className="h-full bg-blue-500 rounded-full transition-all duration-500"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

const DIRECTORIES = [
  {
    name: "Podcast Index",
    url: "https://podcastindex.org/podcast/new",
    note: "Open, free — indexes within minutes. Anchors V4V + Podcast 2.0 support.",
  },
  {
    name: "Apple Podcasts Connect",
    url: "https://podcastsconnect.apple.com/my-podcasts/new-feed",
    note: "Largest directory. Requires Apple ID. Review takes 1–2 business days.",
  },
  {
    name: "Spotify for Podcasters",
    url: "https://podcasters.spotify.com/submit",
    note: "Second largest. Review takes a few hours.",
  },
  {
    name: "Overcast",
    url: "https://overcast.fm/podcasterinfo",
    note: "Popular iOS app. Ingests directly from RSS.",
  },
  {
    name: "Player.fm",
    url: "https://player.fm/importer/feed",
    note: "Paste your RSS URL to claim the feed.",
  },
];

function DistributionPanel({ bookId }: { bookId: number }) {
  const [copied, setCopied] = useState(false);
  const feedUrl = `${typeof window !== "undefined" ? window.location.origin : ""}/api/podcast/feed/${bookId}`;

  function handleCopy() {
    void navigator.clipboard.writeText(feedUrl).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  return (
    <div className="mt-6">
      <h3 className="text-base font-medium uppercase tracking-widest text-gray-400 mb-3">
        Distribution
      </h3>

      {/* RSS URL */}
      <div className="mb-4">
        <p className="text-sm text-gray-400 mb-1.5">RSS feed URL — paste into any podcast app or directory</p>
        <div className="flex items-center gap-2">
          <code className="flex-1 text-sm font-mono text-blue-400 bg-gray-900 border border-gray-700 rounded px-3 py-2 truncate">
            {feedUrl}
          </code>
          <button
            type="button"
            onClick={handleCopy}
            className="shrink-0 text-sm px-3 py-2 rounded border border-gray-700 text-gray-400 hover:text-gray-100 hover:border-blue-400 transition-colors"
          >
            {copied ? "Copied!" : "Copy"}
          </button>
          <a
            href={feedUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 text-sm px-3 py-2 rounded border border-gray-700 text-gray-400 hover:text-gray-100 hover:border-blue-400 transition-colors"
          >
            Preview ↗
          </a>
        </div>
      </div>

      {/* Directory links */}
      <div className="space-y-2">
        {DIRECTORIES.map((dir) => (
          <div key={dir.name} className="flex items-start gap-3 text-sm">
            <a
              href={dir.url}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 w-44 text-blue-400 hover:underline font-medium"
            >
              {dir.name} ↗
            </a>
            <span className="text-gray-400">{dir.note}</span>
          </div>
        ))}
      </div>

      <p className="mt-3 text-sm text-gray-400 italic">
        Copy the RSS feed URL above and paste it into each directory&apos;s submission form.
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Character Voices Panel
// ---------------------------------------------------------------------------

interface CharacterVoice {
  id: number;
  characterName: string;
  voiceId: string | null;
  isNarrator: boolean;
}

function CharacterVoicesPanel({ bookId }: { bookId: number }) {
  const [characters, setCharacters] = useState<CharacterVoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<number | null>(null);

  useEffect(() => {
    fetch(`/api/admin/character-voices?bookId=${bookId}`)
      .then((r) => r.json())
      .then((data) => {
        setCharacters(Array.isArray(data) ? data : []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [bookId]);

  async function handleVoiceChange(cv: CharacterVoice, newVoiceId: string) {
    setSaving(cv.id);
    try {
      await fetch("/api/admin/character-voices", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: cv.id, voiceId: newVoiceId || null }),
      });
      setCharacters((prev) =>
        prev.map((c) => (c.id === cv.id ? { ...c, voiceId: newVoiceId || null } : c)),
      );
    } finally {
      setSaving(null);
    }
  }

  if (loading) return <p className="text-sm text-gray-400 mt-4">Loading characters…</p>;
  if (characters.length === 0) return null;

  const narrator = characters.find((c) => c.isNarrator);
  const others = characters.filter((c) => !c.isNarrator);

  return (
    <div className="mt-6">
      <h3 className="text-base font-medium uppercase tracking-widest text-gray-400 mb-3">
        Character Voices
      </h3>
      <p className="text-sm text-gray-400 mb-3">
        Assign ElevenLabs voice IDs to each character for multi-voice export. Leave empty to use the narrator voice.
      </p>
      <div className="space-y-2">
        {narrator && (
          <div className="flex items-center gap-3">
            <span className="w-36 text-sm font-medium text-blue-300 truncate">
              Narrator ★
            </span>
            <input
              type="text"
              value={narrator.voiceId || ""}
              onChange={(e) => handleVoiceChange(narrator, e.target.value)}
              placeholder="voice_id (default narrator)"
              className="flex-1 px-3 py-1.5 text-sm rounded bg-gray-900 border border-gray-700 text-gray-100 focus:border-blue-400 focus:outline-none"
              disabled={saving === narrator.id}
            />
          </div>
        )}
        {others.map((cv) => (
          <div key={cv.id} className="flex items-center gap-3">
            <span className="w-36 text-sm text-gray-300 truncate" title={cv.characterName}>
              {cv.characterName}
            </span>
            <input
              type="text"
              value={cv.voiceId || ""}
              onChange={(e) => handleVoiceChange(cv, e.target.value)}
              placeholder="voice_id (falls back to narrator)"
              className="flex-1 px-3 py-1.5 text-sm rounded bg-gray-900 border border-gray-700 text-gray-100 focus:border-blue-400 focus:outline-none"
              disabled={saving === cv.id}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// ElevenLabs Export Panel
// ---------------------------------------------------------------------------

function ExportPanel({ bookId, bookTitle }: { bookId: number; bookTitle: string }) {
  const [exporting, setExporting] = useState(false);
  const [includeCommentary, setIncludeCommentary] = useState(true);
  const [exportError, setExportError] = useState<string | null>(null);

  async function handleExport() {
    setExporting(true);
    setExportError(null);
    try {
      const res = await fetch(
        `/api/admin/books/${bookId}/export/elevenlabs?includeCommentary=${includeCommentary}`,
      );
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || `Export failed (${res.status})`);
      }
      const data = await res.json();
      // Download as JSON file
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${bookTitle.replace(/[^a-zA-Z0-9]+/g, "-").toLowerCase()}-elevenlabs-export.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : "Export failed");
    } finally {
      setExporting(false);
    }
  }

  async function handleCopyJson() {
    setExporting(true);
    setExportError(null);
    try {
      const res = await fetch(
        `/api/admin/books/${bookId}/export/elevenlabs?includeCommentary=${includeCommentary}`,
      );
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || `Export failed (${res.status})`);
      }
      const data = await res.json();
      // Copy just the from_content_json value for pasting into the API
      await navigator.clipboard.writeText(JSON.stringify(data.from_content_json));
      setExportError(null);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : "Copy failed");
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="mt-6">
      <h3 className="text-base font-medium uppercase tracking-widest text-gray-400 mb-3">
        ElevenLabs Studio Export
      </h3>
      <p className="text-sm text-gray-400 mb-3">
        Export episodes with multi-voice speaker annotations in ElevenLabs Studio format.
        Upload the JSON to <a href="https://elevenlabs.io/app/studio" target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline">Studio</a> or
        use the <code className="text-sm">from_content_json</code> value with
        the <a href="https://elevenlabs.io/docs/api-reference/studio/create-project" target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline">Projects API</a>.
      </p>

      <div className="flex items-center gap-3 mb-3">
        <button
          type="button"
          role="switch"
          aria-checked={includeCommentary}
          onClick={() => setIncludeCommentary((v) => !v)}
          className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${includeCommentary ? "bg-blue-500" : "bg-gray-600"}`}
        >
          <span className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${includeCommentary ? "translate-x-5" : "translate-x-1"}`} />
        </button>
        <span className="text-sm text-gray-300">Include commentary sections</span>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handleExport}
          disabled={exporting}
          className="px-4 py-2 text-sm rounded bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-50 transition-colors"
        >
          {exporting ? "Exporting…" : "Download JSON"}
        </button>
        <button
          type="button"
          onClick={handleCopyJson}
          disabled={exporting}
          className="px-4 py-2 text-sm rounded border border-gray-600 hover:border-blue-400 text-gray-300 hover:text-gray-100 disabled:opacity-50 transition-colors"
        >
          Copy from_content_json
        </button>
      </div>

      {exportError && <p className="mt-2 text-sm text-red-400">{exportError}</p>}
    </div>
  );
}

const CHAR_PRESETS = [
  { label: "~2 chapters (50K chars) — quick test", value: 50000 },
  { label: "~5 chapters (120K chars)", value: 120000 },
  { label: "~10 chapters (250K chars)", value: 250000 },
  { label: "Full book (slow / expensive)", value: 0 },
];

// LLM cost estimation: input $/1M tokens, output $/1M tokens
// ~4 chars ≈ 1 token. Pipeline sends input text + prompt overhead, gets structured output.
const LLM_PRICING: Record<string, { label: string; inputPer1M: number; outputPer1M: number; free?: boolean }> = {
  anthropic: { label: "Claude", inputPer1M: 3.0, outputPer1M: 15.0 },
  gemini: { label: "Gemini", inputPer1M: 0, outputPer1M: 0, free: true },
  groq: { label: "Groq", inputPer1M: 0, outputPer1M: 0, free: true },
  openrouter: { label: "OpenRouter", inputPer1M: 0, outputPer1M: 0, free: true },
};


const DEFAULT_COMMENTARY_PROMPT = `You are a literary scholar writing guided audio commentary for a classic novel episode.

Voice & Tone: Warm, conversational, personally invested — like a brilliant friend who can't stop talking about this book. Use "you" and "we" freely. Short paragraphs, no jargon.

Perspective: Approach from a thoughtful, humanistic lens — exploring what these themes mean for readers today.

Structure your commentary in these sections (target 700–1,200 words total, 5–10 minutes spoken):

1. Welcome (~75 words) — Open warmly. Briefly set the scene for this episode and hint at the big question it explores.

2. Affirmation (~200–350 words) — The heart of the commentary. Take one key theme, character moment, or passage and unpack it with personal warmth. Why does this matter? How does the author use craft (imagery, metaphor, structure) to deliver it? Make the listener feel the weight of what they just heard.

3. Deepening (~300–500 words) — Go further. Connect this episode to the novel's larger arc. What patterns are forming? How are characters changing? What would a careful reader notice on a second read? Use specific passages as evidence.

4. Application (~150–250 words) — Bridge to the listener's life. What can we carry from this episode into how we think, relate, or see the world? Be specific but not preachy.

5. Closing (~75–150 words) — Wrap warmly. Leave the listener with one resonant thought and a teaser for what's coming next.

6. Outro (~75 words) — Thank the listener. Invite engagement (rate, share, discuss). Sign off.

Guidelines:
- Short paragraphs (2–3 sentences max)
- No academic jargon — explain any literary terms naturally
- Sound human, not AI-generated — use contractions, rhetorical questions, occasional humor
- Write for audio — use rhythm, pauses, and emphasis cues

Write ONLY the commentary text. No labels, no markdown, no section headers.`;


function estimateLlmCost(maxChars: number, provider: string, skipCommentary: boolean): { tokens: number; cost: number; free: boolean } {
  const pricing = LLM_PRICING[provider] || LLM_PRICING.anthropic;
  // Input: text chars + ~2K prompt overhead per call
  // Segmentation: full text sent in 25K chunks → each chunk = ~6,250 input tokens + ~500 output
  // Commentary: ~3K chars per episode → ~750 input tokens + ~250 output tokens
  // Abridgments: full episode text → ~tokens as input + ~tokens as output
  const inputTokens = Math.round(maxChars / 4); // text as tokens
  const promptOverhead = Math.round(maxChars / 25000) * 600; // prompt tokens per chunk
  const numEpisodes = Math.max(1, Math.round(maxChars / 4000)); // rough estimate
  const commentaryTokens = skipCommentary ? 0 : numEpisodes * 1000; // in + out per episode
  const abridgmentTokens = numEpisodes * (inputTokens / numEpisodes + 1000); // in + out per episode
  const totalInput = inputTokens + promptOverhead + commentaryTokens + Math.round(abridgmentTokens * 0.7);
  const totalOutput = Math.round(maxChars / 25000) * 500 + commentaryTokens + Math.round(abridgmentTokens * 0.3);
  const cost = (totalInput / 1_000_000) * pricing.inputPer1M + (totalOutput / 1_000_000) * pricing.outputPer1M;
  return { tokens: totalInput + totalOutput, cost, free: !!pricing.free };
}

export default function PipelinePage() {
  const searchParams = useSearchParams();
  const [url, setUrl] = useState(() => searchParams?.get("gutenbergUrl") ?? "");
  const [bookSearch, setBookSearch] = useState("");
  const [bookTopic, setBookTopic] = useState("");
  const [bookResults, setBookResults] = useState<{ id: number; title: string; author: string; subjects: string[]; bookshelves: string[]; coverUrl: string | null; downloadCount: number; gutenbergUrl: string }[]>([]);
  const [bookSearchLoading, setBookSearchLoading] = useState(false);
  const [bookSearchOpen, setBookSearchOpen] = useState(false);
  const bookSearchRef = useRef<HTMLDivElement>(null);
  const bookSearchTimer = useRef<NodeJS.Timeout | null>(null);
  const [maxChars, setMaxChars] = useState(50000);
  const [voiceId, setVoiceId] = useState("");
  const [commentaryVoiceId, setCommentaryVoiceId] = useState("");
  const [hostId, setHostId] = useState<number | null>(null);
  const [pipelineHosts, setPipelineHosts] = useState<{ id: number; name: string; description: string | null }[]>([]);
  const [voiceSearch, setVoiceSearch] = useState("");
  const [voiceDropdownOpen, setVoiceDropdownOpen] = useState(false);
  const [previewAudio, setPreviewAudio] = useState<HTMLAudioElement | null>(null);
  const [playingVoiceId, setPlayingVoiceId] = useState<string | null>(null);
  const [ttsPreviewLoading, setTtsPreviewLoading] = useState<string | null>(null);
  const [showFullBookConfirm, setShowFullBookConfirm] = useState(false);
  const [bookCharCount, setBookCharCount] = useState<number | null>(null);
  const [bookCharCountLoading, setBookCharCountLoading] = useState(false);
  const bookCharFetchRef = useRef<AbortController | null>(null);
  const voiceDropdownRef = useRef<HTMLDivElement>(null);
  const [voices, setVoices] = useState<{ voiceId: string; name: string; category: string; gender: string | null; accent: string | null; previewUrl: string | null; description: string | null; own: boolean }[]>([]);
  const [voicesLoading, setVoicesLoading] = useState(false);
  const [voicesError, setVoicesError] = useState<string | null>(null);
  const [ttsQuota, setTtsQuota] = useState<{ tier: string; characterCount: number; characterLimit: number; nextResetUnix: number | null } | null>(null);
  const [llmProvider, setLlmProvider] = useState("anthropic");
  const [llmModel, setLlmModel] = useState("");
  const [llmModels, setLlmModels] = useState<{ id: string; name: string; description?: string }[]>([]);
  const [llmModelsLoading, setLlmModelsLoading] = useState(false);
  const [llmModelsError, setLlmModelsError] = useState<string | null>(null);
  const [llmProviders, setLlmProviders] = useState<{ value: string; label: string; description: string; available: boolean }[]>([]);
  const [llmProvidersLoading, setLlmProvidersLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [textOnly, setTextOnly] = useState(false);
  const [skipCommentary, setSkipCommentary] = useState(false);
  const [skipAtmosphere, setSkipAtmosphere] = useState(false);
  const [atmosphereStyle, setAtmosphereStyle] = useState("");
  const [multiVoice, setMultiVoice] = useState(false);
  const [episodeLength, setEpisodeLength] = useState("long");
  const [customInstructions, setCustomInstructions] = useState("");
  const [commentaryPrompt, setCommentaryPrompt] = useState("");
  const [audiobookMode, setAudiobookMode] = useState(false);
  const [audiobookIntroText, setAudiobookIntroText] = useState("");
  const [retrying, setRetrying] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<number | null>(null);
  const [cancelling, setCancelling] = useState<number | null>(null);
  const [pausing, setPausing] = useState<number | null>(null);
  const [resuming, setResuming] = useState<number | null>(null);
  const [editingJob, setEditingJob] = useState<number | null>(null);
  const [editSaving, setEditSaving] = useState<number | null>(null);
  const [editForm, setEditForm] = useState<{ llmProvider: string; llmModel: string; customInstructions: string; commentaryPrompt: string }>(
    { llmProvider: "anthropic", llmModel: "", customInstructions: "", commentaryPrompt: "" }
  );
  const [editLlmModels, setEditLlmModels] = useState<{ id: string; name: string; description?: string }[]>([]);
  const [editLlmModelsLoading, setEditLlmModelsLoading] = useState(false);
  const [retryingEpisode, setRetryingEpisode] = useState<number | null>(null);
  const [episodeRetryError, setEpisodeRetryError] = useState<string | null>(null);
  const [regenCommentaryEpisode, setRegenCommentaryEpisode] = useState<number | null>(null);
  const [regenCommentaryError, setRegenCommentaryError] = useState<string | null>(null);
  const [expandedEpisode, setExpandedEpisode] = useState<number | null>(null);
  const [editingEpisodeField, setEditingEpisodeField] = useState<{ id: number; field: "transcript" | "commentary" } | null>(null);
  const [episodeEditValue, setEpisodeEditValue] = useState("");
  const [savingEpisodeText, setSavingEpisodeText] = useState(false);
  // Bulk + extend actions
  const [bulkAudioing, setBulkAudioing] = useState<number | null>(null);
  const [bulkCommentarying, setBulkCommentarying] = useState<number | null>(null);
  const [bulkActionError, setBulkActionError] = useState<string | null>(null);
  const [extending, setExtending] = useState<number | null>(null);
  const [extendError, setExtendError] = useState<string | null>(null);
  const [showExtendPanel, setShowExtendPanel] = useState<number | null>(null);
  const [extendMaxCharsInput, setExtendMaxCharsInput] = useState("");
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
    failedAudioCount?: number;
    rawTextLength?: number | null;
    currentMaxChars?: number | null;
  } | null>(null);
  const pollingRef = useRef<NodeJS.Timeout | null>(null);

  const fetchVoices = useCallback(async () => {
    setVoicesLoading(true);
    setVoicesError(null);
    try {
      const res = await fetch("/api/admin/voices");
      if (res.ok) {
        const data = await res.json();
        setVoices(data.voices ?? []);
      } else {
        const data = await res.json().catch(() => ({}));
        setVoicesError(
          res.status === 503
            ? "ElevenLabs API key not configured — set it in Settings."
            : data.error || `Failed to load voices (${res.status})`
        );
      }
    } catch {
      setVoicesError("Failed to connect to voices API.");
    } finally {
      setVoicesLoading(false);
    }
  }, []);

  const fetchPipelineHosts = useCallback(async () => {
    try {
      const res = await fetch("/api/hosts");
      if (res.ok) {
        const data = await res.json();
        setPipelineHosts(Array.isArray(data) ? data : []);
      }
    } catch {
      // non-critical
    }
  }, []);

  const fetchQuota = useCallback(async () => {
    setTtsQuota(null);
    try {
      const res = await fetch("/api/admin/voices/quota");
      if (res.ok) {
        const data = await res.json();
        if (data.available && typeof data.characterCount === "number") setTtsQuota(data);
      }
    } catch {
      // non-critical — just won't show quota
    }
  }, []);

  const searchBooks = useCallback(async (q: string, topic: string) => {
    if (!q.trim() && !topic.trim()) {
      setBookResults([]);
      return;
    }
    setBookSearchLoading(true);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      if (topic.trim()) params.set("topic", topic.trim());
      const res = await fetch(`/api/admin/books/search?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setBookResults(data.books ?? []);
        setBookSearchOpen(true);
      }
    } catch {
      // ignore
    } finally {
      setBookSearchLoading(false);
    }
  }, []);

  // Debounced book search
  useEffect(() => {
    if (bookSearchTimer.current) clearTimeout(bookSearchTimer.current);
    if (!bookSearch.trim() && !bookTopic.trim()) {
      setBookResults([]);
      setBookSearchOpen(false);
      return;
    }
    bookSearchTimer.current = setTimeout(() => {
      searchBooks(bookSearch, bookTopic);
    }, 400);
    return () => {
      if (bookSearchTimer.current) clearTimeout(bookSearchTimer.current);
    };
  }, [bookSearch, bookTopic, searchBooks]);

  // Click outside to close book search
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (bookSearchRef.current && !bookSearchRef.current.contains(e.target as Node)) {
        setBookSearchOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const fetchLlmModels = useCallback(async (provider: string) => {
    setLlmModelsLoading(true);
    setLlmModels([]);
    setLlmModelsError(null);
    try {
      const res = await fetch(`/api/admin/llm-models?provider=${provider}`);
      if (res.ok) {
        const data = await res.json();
        setLlmModels(data.models ?? []);
      } else {
        const data = await res.json().catch(() => ({}));
        setLlmModelsError(data.error || `Failed to load models (${res.status})`);
      }
    } catch {
      setLlmModelsError("Failed to connect to model-listing API.");
    } finally {
      setLlmModelsLoading(false);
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
        let selected = "anthropic";
        if (available.length > 0 && !available.some((p: { value: string }) => p.value === "anthropic")) {
          selected = available[0].value;
          setLlmProvider(selected);
        }
        // Fetch models for the selected provider
        if (available.some((p: { value: string }) => p.value === selected)) {
          fetchLlmModels(selected);
        }
      }
    } catch {
      // ignore
    } finally {
      setLlmProvidersLoading(false);
    }
  }, [fetchLlmModels]);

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
          failedAudioCount: data.failedAudioCount ?? 0,
          rawTextLength: data.book?.rawTextLength ?? null,
          currentMaxChars: data.job?.maxChars ?? null,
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
    fetchQuota();
    fetchLlmProviders();
    fetchPipelineHosts();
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
  }, [fetchJobs, fetchVoices, fetchQuota, fetchLlmProviders, fetchPipelineHosts]);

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

  // Auto-fetch book char count when "Full book" scope is selected and URL is set
  useEffect(() => {
    if (maxChars !== 0 || !url.trim()) {
      setBookCharCount(null);
      setBookCharCountLoading(false);
      if (bookCharFetchRef.current) { bookCharFetchRef.current.abort(); bookCharFetchRef.current = null; }
      return;
    }
    const ctrl = new AbortController();
    bookCharFetchRef.current = ctrl;
    setBookCharCount(null);
    setBookCharCountLoading(true);
    fetch(`/api/pipeline/book-chars?gutenbergUrl=${encodeURIComponent(url.trim())}`, { signal: ctrl.signal })
      .then((r) => r.json())
      .then((data) => { if (typeof data.charCount === "number") setBookCharCount(data.charCount); })
      .catch(() => { /* aborted or network error — silently ignore */ })
      .finally(() => { setBookCharCountLoading(false); bookCharFetchRef.current = null; });
    return () => { ctrl.abort(); };
  }, [maxChars, url]);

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
          commentaryVoiceId: commentaryVoiceId || undefined,
          hostId: hostId ?? undefined,
          llmProvider,
          llmModel: llmModel || undefined,
          textOnly,
          skipCommentary: audiobookMode ? true : skipCommentary,
          skipAtmosphere: audiobookMode ? true : skipAtmosphere,
          atmosphereStyle: audiobookMode ? undefined : atmosphereStyle.trim() || undefined,
          multiVoice: audiobookMode ? false : multiVoice,
          episodeLength,
          customInstructions: customInstructions.trim() || undefined,
          commentaryPrompt: audiobookMode ? undefined : commentaryPrompt.trim() || undefined,
          audiobookMode: audiobookMode || undefined,
          audiobookIntroText: audiobookMode && audiobookIntroText.trim() ? audiobookIntroText.trim() : undefined,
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

  function handlePreview(audioUrl: string | null, vid: string) {
    if (!audioUrl) return;
    if (previewAudio) {
      previewAudio.pause();
      previewAudio.src = "";
    }
    if (playingVoiceId === vid) {
      setPlayingVoiceId(null);
      setPreviewAudio(null);
      return;
    }
    const audio = new Audio(audioUrl);
    audio.onended = () => { setPlayingVoiceId(null); setPreviewAudio(null); };
    audio.play();
    setPreviewAudio(audio);
    setPlayingVoiceId(vid);
  }

  async function handleTtsPreview(vid: string, sampleText?: string) {
    if (previewAudio) {
      previewAudio.pause();
      previewAudio.src = "";
    }
    if (playingVoiceId === vid && !ttsPreviewLoading) {
      setPlayingVoiceId(null);
      setPreviewAudio(null);
      return;
    }
    setTtsPreviewLoading(vid);
    setPlayingVoiceId(null);
    try {
      const res = await fetch("/api/admin/voices/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ voiceId: vid, text: sampleText || "" }),
      });
      if (!res.ok) {
        setTtsPreviewLoading(null);
        return;
      }
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const audio = new Audio(blobUrl);
      audio.onended = () => { setPlayingVoiceId(null); setPreviewAudio(null); URL.revokeObjectURL(blobUrl); };
      audio.play();
      setPreviewAudio(audio);
      setPlayingVoiceId(vid);
    } catch {
      // ignore
    } finally {
      setTtsPreviewLoading(null);
    }
  }

  // Close voice dropdown on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (voiceDropdownRef.current && !voiceDropdownRef.current.contains(e.target as Node)) {
        setVoiceDropdownOpen(false);
      }
    }
    if (voiceDropdownOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      return () => document.removeEventListener("mousedown", handleClickOutside);
    }
  }, [voiceDropdownOpen]);

  async function handleRetry(bookId: number, isProcessing = false) {
    if (isProcessing) {
      if (!confirm("This book is still marked as processing. Only restart if the pipeline is stuck (not actively running). Restart will delete incomplete episodes. Continue?")) return;
    }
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

  async function handleCancel(bookId: number) {
    if (!confirm("Cancel this running job? The pipeline will stop and the job will be marked as error.")) return;
    setCancelling(bookId);
    try {
      const res = await fetch(`/api/pipeline/jobs/${bookId}/cancel`, { method: "POST" });
      if (res.ok) fetchJobs();
    } catch {
      // ignore
    } finally {
      setCancelling(null);
    }
  }

  async function handlePause(bookId: number) {
    setPausing(bookId);
    try {
      const res = await fetch(`/api/pipeline/jobs/${bookId}/pause`, { method: "POST" });
      if (res.ok) fetchJobs();
    } catch {
      // ignore
    } finally {
      setPausing(null);
    }
  }

  async function handleResume(bookId: number) {
    setResuming(bookId);
    try {
      const res = await fetch(`/api/pipeline/jobs/${bookId}/resume`, { method: "POST" });
      if (res.ok) fetchJobs();
    } catch {
      // ignore
    } finally {
      setResuming(null);
    }
  }

  const fetchEditLlmModels = useCallback(async (provider: string) => {
    setEditLlmModelsLoading(true);
    setEditLlmModels([]);
    try {
      const res = await fetch(`/api/admin/llm-models?provider=${provider}`);
      if (res.ok) {
        const data = await res.json();
        setEditLlmModels(data.models ?? []);
      }
    } catch {
      // ignore — user can still type a model ID if dropdown fails
    } finally {
      setEditLlmModelsLoading(false);
    }
  }, []);

  function openEditPanel(job: Job) {
    const provider = job.llmProvider ?? "anthropic";
    setEditForm({
      llmProvider: provider,
      llmModel: job.llmModel ?? "",
      customInstructions: job.customInstructions ?? "",
      commentaryPrompt: job.commentaryPrompt ?? "",
    });
    const isOpening = editingJob !== job.bookId;
    setEditingJob(isOpening ? job.bookId : null);
    if (isOpening) fetchEditLlmModels(provider);
  }

  async function handleEpisodeRetry(episodeId: number) {
    setRetryingEpisode(episodeId);
    setEpisodeRetryError(null);
    try {
      const res = await fetch(`/api/pipeline/episodes/${episodeId}/retry`, { method: "POST" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setEpisodeRetryError(data.error ?? `Retry failed (${res.status})`);
      }
    } catch {
      setEpisodeRetryError("Could not reach server — retry request lost.");
    } finally {
      setRetryingEpisode(null);
      // Always refresh so status reflects pending/error from the server
      if (expandedJob != null) fetchJobDetail(expandedJob);
    }
  }

  async function handleSaveEpisodeText(episodeId: number, field: "transcript" | "commentary", value: string) {
    setSavingEpisodeText(true);
    try {
      const res = await fetch(`/api/pipeline/episodes/${episodeId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [field]: value }),
      });
      if (res.ok) {
        // Update local state immediately
        setJobDetail((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            episodes: prev.episodes.map((ep) =>
              ep.id === episodeId ? { ...ep, [field]: value } : ep
            ),
          };
        });
        setEditingEpisodeField(null);
      }
    } catch {
      // ignore — user can retry
    } finally {
      setSavingEpisodeText(false);
    }
  }

  async function handleEpisodeRegenerateCommentary(episodeId: number) {
    setRegenCommentaryEpisode(episodeId);
    setRegenCommentaryError(null);
    try {
      const res = await fetch(`/api/pipeline/episodes/${episodeId}/regenerate-commentary`, { method: "POST" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setRegenCommentaryError(data.error ?? `Request failed (${res.status})`);
      }
    } catch {
      setRegenCommentaryError("Could not reach server.");
    } finally {
      setRegenCommentaryEpisode(null);
      if (expandedJob != null) fetchJobDetail(expandedJob);
    }
  }

  async function handleBulkAudio(bookId: number) {
    setBulkAudioing(bookId);
    setBulkActionError(null);
    try {
      const res = await fetch(`/api/pipeline/jobs/${bookId}/bulk-audio`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBulkActionError(data.error ?? `Bulk audio failed (${res.status})`);
      }
    } catch {
      setBulkActionError("Could not reach server.");
    } finally {
      setBulkAudioing(null);
      if (expandedJob != null) fetchJobDetail(expandedJob);
    }
  }

  async function handleBulkCommentary(bookId: number) {
    setBulkCommentarying(bookId);
    setBulkActionError(null);
    try {
      const res = await fetch(`/api/pipeline/jobs/${bookId}/bulk-commentary`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBulkActionError(data.error ?? `Bulk commentary failed (${res.status})`);
      }
    } catch {
      setBulkActionError("Could not reach server.");
    } finally {
      setBulkCommentarying(null);
    }
  }

  async function handleExtend(bookId: number, newMaxCharsStr: string) {
    const newMaxChars = parseInt(newMaxCharsStr, 10);
    if (isNaN(newMaxChars) || newMaxChars <= 0) {
      setExtendError("Enter a valid character count.");
      return;
    }
    setExtending(bookId);
    setExtendError(null);
    try {
      const res = await fetch(`/api/pipeline/jobs/${bookId}/extend`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newMaxChars }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setExtendError(data.error ?? `Extend failed (${res.status})`);
      } else {
        setShowExtendPanel(null);
        setExtendMaxCharsInput("");
        fetchJobs();
        setExpandedJob(bookId);
      }
    } catch {
      setExtendError("Could not reach server.");
    } finally {
      setExtending(null);
    }
  }

  async function handleEditSave(bookId: number) {
    setEditSaving(bookId);
    try {
      const res = await fetch(`/api/pipeline/jobs/${bookId}/edit`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          llmProvider: editForm.llmProvider || undefined,
          llmModel: editForm.llmModel.trim() || null,
          customInstructions: editForm.customInstructions.trim() || null,
          commentaryPrompt: editForm.commentaryPrompt.trim() || null,
        }),
      });
      if (res.ok) {
        setEditingJob(null);
        fetchJobs();
      }
    } catch {
      // ignore
    } finally {
      setEditSaving(null);
    }
  }

  async function handleDelete(bookId: number, bookTitle: string) {
    if (!confirm(`Delete "${bookTitle}" and all its episodes/data? This cannot be undone.`)) return;
    setDeleting(bookId);
    try {
      const res = await fetch(`/api/pipeline/jobs/${bookId}/delete`, { method: "DELETE" });
      if (res.ok) {
        fetchJobs();
        setExpandedJob(null);
      }
    } catch {
      // ignore
    } finally {
      setDeleting(null);
    }
  }

  function formatStep(step: string | null): string {
    if (!step) return "—";
    // Sub-step: audio:2/3:narration  audio:2/3:atmosphere  audio:2/3:mix
    const subMatch = step.match(/^audio:(\d+)\/(\d+):(.+)$/);
    if (subMatch) {
      const subLabel: Record<string, string> = {
        narration: "synthesising narration",
        atmosphere: "generating atmosphere",
        mix: "mixing audio",
      };
      return `Rendering audio — Episode ${subMatch[1]} of ${subMatch[2]} (${subLabel[subMatch[3]] ?? subMatch[3]})`;
    }
    const match = step.match(/^(commentary|audio|image):(\d+)\/(\d+)$/);
    if (match) {
      const label =
        match[1] === "commentary" ? "Generating commentary" :
        match[1] === "image" ? "Generating artwork" :
        "Rendering audio";
      return `${label} — Episode ${match[2]} of ${match[3]}`;
    }
    const labels: Record<string, string> = {
      queued: "Queued",
      ingest: "Fetching from Gutenberg",
      segmentation: "Segmenting chapters",
      "insert-episodes": "Saving episodes",
      commentary: "Generating commentary",
      image_generation: "Generating artwork",
      audio_generation: "Audio generation",
      complete: "Complete",
      enqueue_failed: "Failed to enqueue",
      cancelled: "Cancelled",
      "paused:pre-commentary": "Paused — before commentary",
      "paused:pre-audio": "Paused — before audio",
    };
    return labels[step] ?? step;
  }

  function timeAgo(iso: string): string {
    const secs = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
    if (secs < 60) return "just now";
    const mins = Math.floor(secs / 60);
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ${mins % 60}m ago`;
    const days = Math.floor(hrs / 24);
    return `${days}d ago`;
  }

  function formatElapsed(startIso: string, endIso: string): string {
    const secs = Math.max(0, Math.floor((new Date(endIso).getTime() - new Date(startIso).getTime()) / 1000));
    if (secs < 60) return `${secs}s`;
    const mins = Math.floor(secs / 60);
    const remSecs = secs % 60;
    if (mins < 60) return `${mins}m ${remSecs}s`;
    const hrs = Math.floor(mins / 60);
    return `${hrs}h ${mins % 60}m`;
  }

  function jobTimestamp(job: Job): string {
    if (job.jobStatus === "done" && job.startedAt && job.completedAt) {
      return `Completed ${timeAgo(job.completedAt)} · took ${formatElapsed(job.startedAt, job.completedAt)}`;
    }
    if (job.jobStatus === "running" && job.startedAt) {
      return `Started ${timeAgo(job.startedAt)}`;
    }
    if (job.jobStatus === "error" && job.completedAt) {
      return `Failed ${timeAgo(job.completedAt)}`;
    }
    return `Queued ${timeAgo(job.createdAt)}`;
  }

  const activeJobs = jobs.filter(
    (j) => j.jobStatus === "running" || j.jobStatus === "pending" || j.jobStatus === "paused"
  );

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-3xl font-serif font-bold text-gray-100">
          Content Pipeline
        </h1>
        <p className="text-gray-400 mt-2 text-base">
          Paste a Project Gutenberg URL to kick off the full processing pipeline.
        </p>
      </div>

      {/* Trigger form */}
      <div className="bg-gray-800 border border-gray-700 rounded-lg p-6 mb-8">
        <h2 className="text-base font-medium uppercase tracking-widest text-gray-400 mb-4">
          Add New Book
        </h2>
        <form onSubmit={handleTrigger} className="space-y-5">
          {/* Book search + URL */}
          <div ref={bookSearchRef}>
            <label className="block text-sm font-medium text-gray-300 mb-1">Search Gutenberg or paste a URL</label>
            <div className="flex gap-2 mb-2">
              <input
                type="text"
                value={bookSearch}
                onChange={(e) => setBookSearch(e.target.value)}
                onFocus={() => { if (bookResults.length > 0) setBookSearchOpen(true); }}
                placeholder="Search by title or author…"
                className="flex-1 bg-gray-900 border border-gray-700 rounded px-4 py-3 text-gray-100 placeholder-gray-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus:border-blue-400 text-base transition-colors"
              />
              <select
                value={bookTopic}
                onChange={(e) => setBookTopic(e.target.value)}
                className="bg-gray-900 border border-gray-700 rounded px-3 py-2 text-gray-100 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus:border-blue-400 transition-colors shrink-0"
              >
                <option value="">All categories</option>
                <option value="adventure">Adventure</option>
                <option value="children">Children{"'"}s Literature</option>
                <option value="classics">Classics</option>
                <option value="crime">Crime &amp; Mystery</option>
                <option value="fantasy">Fantasy &amp; Sci-fi</option>
                <option value="fiction">Fiction</option>
                <option value="gothic">Gothic Fiction</option>
                <option value="historical">Historical Fiction</option>
                <option value="horror">Horror</option>
                <option value="humor">Humor</option>
                <option value="philosophy">Philosophy</option>
                <option value="poetry">Poetry</option>
                <option value="romance">Romance</option>
                <option value="science">Science</option>
              </select>
            </div>

            {/* Search results dropdown */}
            {bookSearchOpen && bookResults.length > 0 && (
              <div className="relative z-30 mb-2">
                <div className="absolute left-0 right-0 top-0 border border-gray-700 rounded-lg bg-gray-900 shadow-2xl max-h-80 overflow-y-auto">
                  {bookSearchLoading && (
                    <div className="px-4 py-2 text-sm text-gray-400 animate-pulse">Searching…</div>
                  )}
                  {bookResults.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => {
                        setUrl(b.gutenbergUrl);
                        setBookSearchOpen(false);
                      }}
                      className="w-full flex items-start gap-3 px-4 py-3 text-left border-b border-gray-800 hover:bg-gray-800 transition-colors"
                    >
                      {b.coverUrl && (
                        <img
                          src={b.coverUrl}
                          alt=""
                          className="w-10 h-14 object-cover rounded shrink-0 bg-gray-700"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-gray-100 truncate">{b.title}</div>
                        <div className="text-sm text-gray-400">{b.author}</div>
                        <div className="text-xs text-gray-500 mt-0.5 truncate">
                          {b.bookshelves.slice(0, 3).join(" · ") || b.subjects.slice(0, 2).join(" · ")}
                        </div>
                      </div>
                      <span className="text-xs text-gray-500 shrink-0 mt-0.5">{b.downloadCount.toLocaleString()} DLs</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {bookSearchLoading && !bookSearchOpen && (
              <p className="text-sm text-gray-400 animate-pulse mb-2">Searching Gutenberg…</p>
            )}

            {/* Direct URL input */}
            <input
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://www.gutenberg.org/ebooks/28054"
              className="w-full bg-gray-900 border border-gray-700 rounded px-4 py-3 text-gray-100 placeholder-gray-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus:border-blue-400 text-base transition-colors"
            />
            <p className="mt-1.5 text-sm text-gray-400">
              Search above or paste a Gutenberg URL / ID directly.
            </p>
          </div>

          {/* Scope */}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1">Scope</label>
            <select
              value={maxChars}
              onChange={(e) => {
                const val = Number(e.target.value);
                setMaxChars(val);
                if (val !== 0) setShowFullBookConfirm(false);
              }}
              className="bg-gray-900 border border-gray-700 rounded px-3 py-2 text-gray-100 text-base focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus:border-blue-400 transition-colors"
            >
              {CHAR_PRESETS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-sm text-gray-400">Limit AI characters to control API cost. Use a small scope for testing.</p>
            {maxChars === 0 && !showFullBookConfirm && (
              <div className="mt-2 flex items-center gap-3 bg-amber-500/10 border border-amber-500/30 rounded px-3 py-2">
                <span className="text-sm text-amber-300">⚠ Full book processing is slow and expensive. Are you sure?</span>
                <button
                  type="button"
                  onClick={() => setShowFullBookConfirm(true)}
                  className="text-sm font-semibold text-amber-300 underline hover:text-amber-200 whitespace-nowrap"
                >
                  Yes, proceed
                </button>
              </div>
            )}
          </div>

          {/* Episode Length */}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1">Episode Length</label>
            <select
              value={episodeLength}
              onChange={(e) => setEpisodeLength(e.target.value)}
              className="bg-gray-900 border border-gray-700 rounded px-3 py-2 text-gray-100 text-base focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus:border-blue-400 transition-colors"
            >
              <option value="short">Short (~3–7 min per episode)</option>
              <option value="medium">Medium (~10–18 min per episode)</option>
              <option value="long">Long (~20–30 min per episode)</option>
            </select>
            <p className="mt-1.5 text-sm text-gray-400">
              {episodeLength === "short" && "Bite-sized episodes. Breaks at scene or chapter boundaries."}
              {episodeLength === "medium" && "Combines short chapters; splits long ones at natural scene breaks."}
              {episodeLength === "long" && "Full chapter-length episodes. Only splits chapters exceeding ~35 min."}
            </p>
          </div>

          {/* LLM Provider */}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1">LLM Provider</label>
            <select
              value={llmProvider}
              onChange={(e) => { setLlmProvider(e.target.value); setLlmModel(""); fetchLlmModels(e.target.value); }}
              disabled={llmProvidersLoading}
              className="bg-gray-900 border border-gray-700 rounded px-3 py-2 text-gray-100 text-base focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus:border-blue-400 transition-colors disabled:opacity-50"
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
              <p className="mt-1.5 text-sm text-gray-400">
                {llmProviders.find((p) => p.value === llmProvider)?.description ?? "Select the AI model provider for segmentation and commentary."}
              </p>
            )}
          </div>

          {/* LLM Model */}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1">Model</label>
            <select
              value={llmModel}
              onChange={(e) => setLlmModel(e.target.value)}
              disabled={llmModelsLoading}
              className="bg-gray-900 border border-gray-700 rounded px-3 py-2 text-gray-100 text-base focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus:border-blue-400 transition-colors disabled:opacity-50"
            >
              <option value="">{llmModelsLoading ? "Loading models…" : "Default (auto)"}</option>
              {llmModels.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}{m.description ? ` — ${m.description}` : ""}
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-sm text-gray-400">
              {llmModelsLoading
                ? "Fetching available models from the provider API…"
                : llmModelsError
                  ? llmModelsError
                : llmModels.length > 0
                  ? `${llmModels.length} models available. Leave as "Default" to let the pipeline pick the best model per step.`
                  : "No API key configured — set it in Settings to see available models."}
            </p>
          </div>

          {/* Voice picker */}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1">Narrator Voice</label>
            <div className="relative" ref={voiceDropdownRef}>
              {/* Dropdown trigger */}
              <button
                type="button"
                onClick={() => setVoiceDropdownOpen((v) => !v)}
                disabled={voicesLoading}
                className="w-full flex items-center justify-between bg-gray-900 border border-gray-700 rounded px-3 py-2.5 text-base text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus:border-blue-400 transition-colors disabled:opacity-50"
              >
                {voiceId ? (
                  <span className="text-gray-100">
                    {voices.find((v) => v.voiceId === voiceId)?.name ?? voiceId}
                    <span className="text-gray-400 ml-2">
                      {(() => {
                        const v = voices.find((v) => v.voiceId === voiceId);
                        return v ? [v.category, v.gender, v.accent].filter(Boolean).join(" · ") : "";
                      })()}
                    </span>
                  </span>
                ) : (
                  <span className="text-gray-500">
                    {voicesLoading ? "Loading voices…" : "Select a narrator voice…"}
                  </span>
                )}
                <span className="text-gray-400 ml-2 shrink-0">{voiceDropdownOpen ? "▲" : "▼"}</span>
              </button>

              {/* Dropdown panel */}
              {voiceDropdownOpen && (
                <div className="absolute z-20 left-0 right-0 top-full mt-1 border border-gray-700 rounded-lg bg-gray-900 shadow-2xl overflow-hidden">
                  {/* Search */}
                  <div className="p-2 border-b border-gray-700">
                    <input
                      type="text"
                      value={voiceSearch}
                      onChange={(e) => setVoiceSearch(e.target.value)}
                      placeholder="Filter by name, gender, or accent…"
                      className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:border-blue-400 transition-colors"
                      autoFocus
                    />
                  </div>

                  {/* Voice list */}
                  <div className="max-h-72 overflow-y-auto">
                    {/* Error / empty state */}
                    {voicesError && (
                      <div className="px-4 py-3 text-sm text-amber-300 bg-amber-500/10 border-b border-gray-800">
                        ⚠ {voicesError}
                      </div>
                    )}
                    {!voicesError && !voicesLoading && voices.length === 0 && (
                      <div className="px-4 py-3 text-sm text-gray-400 border-b border-gray-800">
                        No voices available. Check your ElevenLabs API key in Settings.
                      </div>
                    )}

                    {/* Default option */}
                    <button
                      type="button"
                      onClick={() => {
                        setVoiceId("");
                        setVoiceSearch("");
                        setVoiceDropdownOpen(false);
                      }}
                      className={`w-full text-left px-4 py-3 text-sm transition-colors hover:bg-gray-800 border-b border-gray-800 ${!voiceId ? "bg-blue-500/10" : ""}`}
                    >
                      <span className={`font-medium ${!voiceId ? "text-blue-400" : "text-gray-300"}`}>Default narrator voice</span>
                      <span className="block text-sm text-gray-500 mt-0.5">Uses the voice configured in settings (Adam)</span>
                    </button>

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
                      .map((v) => (
                        <div
                          key={v.voiceId}
                          className={`flex items-center gap-3 px-4 py-3 border-b border-gray-800 transition-colors hover:bg-gray-800 ${voiceId === v.voiceId ? "bg-blue-500/10" : ""}`}
                        >
                          {/* Voice info — clickable to select */}
                          <button
                            type="button"
                            className="flex-1 text-left min-w-0"
                            onClick={() => {
                              setVoiceId(v.voiceId);
                              setVoiceSearch("");
                              setVoiceDropdownOpen(false);
                            }}
                          >
                            <span className={`font-medium text-sm ${voiceId === v.voiceId ? "text-blue-400" : "text-gray-100"}`}>
                              {v.name}
                            </span>
                            <span className="block text-sm text-gray-400 mt-0.5">
                              {v.own && <span className="inline-block text-blue-400 bg-blue-500/15 px-1.5 py-0 rounded text-xs mr-1.5">Your voice</span>}
                              {[v.gender, v.accent, v.category].filter(Boolean).join(" · ")}
                            </span>
                            {v.description && (
                              <span className="block text-sm text-gray-500 mt-0.5 truncate">{v.description}</span>
                            )}
                          </button>

                          {/* Stock sample button */}
                          {v.previewUrl && (
                            <button
                              type="button"
                              onClick={() => handlePreview(v.previewUrl, v.voiceId)}
                              className={`shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 rounded text-sm border transition-colors ${
                                playingVoiceId === v.voiceId && !ttsPreviewLoading
                                  ? "border-blue-400 text-blue-400 bg-blue-500/10"
                                  : "border-gray-700 text-gray-400 hover:text-gray-100 hover:border-blue-400"
                              }`}
                              title="Play stock sample"
                            >
                              {playingVoiceId === v.voiceId && !ttsPreviewLoading ? "■ Stop" : "▶ Sample"}
                            </button>
                          )}

                          {/* TTS preview with custom text */}
                          <button
                            type="button"
                            onClick={() => handleTtsPreview(v.voiceId)}
                            disabled={ttsPreviewLoading === v.voiceId}
                            className={`shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 rounded text-sm border transition-colors disabled:opacity-60 ${
                              playingVoiceId === v.voiceId && ttsPreviewLoading === null
                                ? "border-violet-400 text-violet-300 bg-violet-500/10"
                                : "border-gray-700 text-gray-400 hover:text-gray-100 hover:border-violet-400"
                            }`}
                            title="Generate a TTS preview with sample text"
                          >
                            {ttsPreviewLoading === v.voiceId
                              ? "⟳ Generating…"
                              : "🔊 Preview TTS"}
                          </button>
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </div>
            {voiceId ? (
              <div className="mt-2 flex items-center gap-3">
                <p className="text-sm text-gray-400">
                  Selected: <span className="text-blue-400 font-medium">{voices.find((v) => v.voiceId === voiceId)?.name ?? voiceId}</span>
                </p>
                <button
                  type="button"
                  onClick={() => { setVoiceId(""); setVoiceSearch(""); }}
                  className="text-sm text-gray-400 underline hover:text-gray-100"
                >
                  clear
                </button>
                {/* Quick TTS preview for selected voice */}
                <button
                  type="button"
                  onClick={() => handleTtsPreview(voiceId)}
                  disabled={!!ttsPreviewLoading}
                  className="text-sm text-violet-400 hover:text-violet-300 disabled:opacity-60 transition-colors"
                >
                  {ttsPreviewLoading === voiceId ? "⟳ Generating…" : playingVoiceId === voiceId ? "■ Stop" : "🔊 Preview"}
                </button>
              </div>
            ) : (
              <p className="mt-1.5 text-sm text-gray-400">Leave blank to use the default narrator voice.</p>
            )}
          </div>

          {/* Host selector */}
          {pipelineHosts.length > 0 && (
            <div>
              <label htmlFor="hostSelect" className="block text-sm font-medium text-gray-300 mb-1">
                Host <span className="text-gray-500 font-normal">(optional)</span>
              </label>
              <select
                id="hostSelect"
                value={hostId ?? ""}
                onChange={(e) => setHostId(e.target.value ? Number(e.target.value) : null)}
                className="w-full bg-gray-900 border border-gray-700 rounded px-3 py-2.5 text-gray-100 text-base focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus:border-blue-400 transition-colors"
              >
                <option value="">No host — use commentary voice setting</option>
                {pipelineHosts.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}{h.description ? ` — ${h.description}` : ""}
                  </option>
                ))}
              </select>
              <p className="mt-1.5 text-sm text-gray-400">
                Selects a saved host profile (voice + settings) for intros and commentary. Overrides the commentary voice field above.{" "}
                <a href="/admin/hosts" className="text-blue-400 hover:underline">Manage hosts ↗</a>
              </p>
            </div>
          )}

          {/* Commentary / host voice picker */}
          <div>
            <label htmlFor="commentaryVoice" className="block text-sm font-medium text-gray-300 mb-1">
              Commentary &amp; intro voice <span className="text-gray-500 font-normal">(optional)</span>
            </label>
            <select
              id="commentaryVoice"
              value={commentaryVoiceId}
              onChange={(e) => setCommentaryVoiceId(e.target.value)}
              className="w-full bg-gray-900 border border-gray-700 rounded px-3 py-2.5 text-gray-100 text-base focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus:border-blue-400 transition-colors"
            >
              <option value="">Same voice, conversational tone (default)</option>
              {voices.map((v) => (
                <option key={v.voiceId} value={v.voiceId}>
                  {v.name}{[v.gender, v.accent].filter(Boolean).length ? ` — ${[v.gender, v.accent].filter(Boolean).join(", ")}` : ""}
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-sm text-gray-400">
              Used for the episode intro and literary commentary. When left blank, the narrator voice is used but with expressive/conversational settings to distinguish it from the reading.
            </p>
          </div>

          {/* TTS usage estimate */}
          {!textOnly && ttsQuota && typeof ttsQuota.characterCount === "number" && (
            <div className="bg-gray-900 border border-gray-700 rounded-lg px-4 py-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-gray-300">ElevenLabs quota</span>
                <span className="text-sm text-gray-400 capitalize">{ttsQuota.tier} plan</span>
              </div>
              {/* Usage bar */}
              <div>
                <div className="flex items-center justify-between text-sm mb-1">
                  <span className="text-gray-400">
                    {ttsQuota.characterCount.toLocaleString()} / {ttsQuota.characterLimit.toLocaleString()} chars used
                  </span>
                  <span className="text-gray-400">
                    {ttsQuota.characterLimit > 0
                      ? `${Math.round((ttsQuota.characterCount / ttsQuota.characterLimit) * 100)}%`
                      : "—"}
                  </span>
                </div>
                <div className="w-full bg-gray-800 rounded-full h-2">
                  <div
                    className={`h-2 rounded-full transition-all ${
                      ttsQuota.characterLimit > 0 && ttsQuota.characterCount / ttsQuota.characterLimit > 0.9
                        ? "bg-red-500"
                        : ttsQuota.characterLimit > 0 && ttsQuota.characterCount / ttsQuota.characterLimit > 0.7
                          ? "bg-amber-500"
                          : "bg-blue-500"
                    }`}
                    style={{
                      width: `${ttsQuota.characterLimit > 0 ? Math.min(100, (ttsQuota.characterCount / ttsQuota.characterLimit) * 100) : 0}%`,
                    }}
                  />
                </div>
              </div>
              {/* Estimated cost for this job */}
              {maxChars > 0 && (
                <div className="text-sm text-gray-400">
                  <span className="text-gray-300 font-medium">
                    Est. ~{Math.round(maxChars * (skipCommentary ? 1.0 : 1.15)).toLocaleString()} chars
                  </span>{" "}
                  for this job ({skipCommentary ? "transcript only" : "transcript + commentary"}).{" "}
                  {ttsQuota.characterLimit > 0 && (
                    <span>
                      {ttsQuota.characterCount + Math.round(maxChars * (skipCommentary ? 1.0 : 1.15)) > ttsQuota.characterLimit ? (
                        <span className="text-red-400 font-medium">
                          Exceeds remaining quota by ~{(ttsQuota.characterCount + Math.round(maxChars * (skipCommentary ? 1.0 : 1.15)) - ttsQuota.characterLimit).toLocaleString()} chars.
                        </span>
                      ) : (
                        <span className="text-gray-500">
                          {(ttsQuota.characterLimit - ttsQuota.characterCount).toLocaleString()} chars remaining after.
                        </span>
                      )}
                    </span>
                  )}
                </div>
              )}
              {maxChars === 0 && (
                <div className="text-sm text-gray-400">
                  {bookCharCountLoading ? (
                    <span className="text-gray-500 animate-pulse">Fetching book size…</span>
                  ) : bookCharCount !== null ? (
                    <>
                      <span className="text-gray-300 font-medium">
                        Est. ~{Math.round(bookCharCount * (skipCommentary ? 1.0 : 1.15)).toLocaleString()} chars
                      </span>{" "}
                      for this job ({skipCommentary ? "transcript only" : "transcript + commentary"}) — full book ({bookCharCount.toLocaleString()} chars).{" "}
                      {ttsQuota.characterLimit > 0 && (
                        <span>
                          {ttsQuota.characterCount + Math.round(bookCharCount * (skipCommentary ? 1.0 : 1.15)) > ttsQuota.characterLimit ? (
                            <span className="text-red-400 font-medium">
                              Exceeds remaining quota by ~{(ttsQuota.characterCount + Math.round(bookCharCount * (skipCommentary ? 1.0 : 1.15)) - ttsQuota.characterLimit).toLocaleString()} chars.
                            </span>
                          ) : (
                            <span className="text-gray-500">
                              {(ttsQuota.characterLimit - ttsQuota.characterCount).toLocaleString()} chars remaining after.
                            </span>
                          )}
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="text-amber-300">Enter a Gutenberg URL above to estimate quota usage for the full book.</span>
                  )}
                </div>
              )}
              {ttsQuota.nextResetUnix && (
                <p className="text-sm text-gray-500">
                  Quota resets {new Date(ttsQuota.nextResetUnix * 1000).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
                </p>
              )}
            </div>
          )}

          {/* LLM cost estimate */}
          {(maxChars > 0 || (maxChars === 0 && bookCharCount !== null)) && (
            <div className="bg-gray-900 border border-gray-700 rounded-lg px-4 py-3 space-y-1">
              <span className="text-sm font-medium text-gray-300">LLM parsing estimate</span>
              {(() => {
                const chars = maxChars > 0 ? maxChars : (bookCharCount ?? 0);
                const est = estimateLlmCost(chars, llmProvider, skipCommentary);
                return (
                  <div className="text-sm text-gray-400">
                    <span className="text-gray-300 font-medium">
                      ~{(est.tokens / 1000).toFixed(0)}K tokens
                    </span>
                    {" "}across segmentation{skipCommentary ? "" : " + commentary"} + abridgment.{" "}
                    {est.free ? (
                      <span className="text-green-400 font-medium">Free tier — no LLM cost.</span>
                    ) : (
                      <span className="text-amber-300 font-medium">
                        Est. ~${est.cost < 0.01 ? "<0.01" : est.cost.toFixed(2)} ({LLM_PRICING[llmProvider]?.label ?? llmProvider})
                      </span>
                    )}
                  </div>
                );
              })()}
            </div>
          )}
          {maxChars === 0 && bookCharCountLoading && (
            <div className="bg-gray-900 border border-gray-700 rounded-lg px-4 py-3">
              <span className="text-sm font-medium text-gray-300">LLM parsing estimate</span>
              <p className="text-sm text-gray-500 animate-pulse">Fetching book size…</p>
            </div>
          )}
          {maxChars === 0 && !bookCharCountLoading && bookCharCount === null && (
            <div className="bg-gray-900 border border-gray-700 rounded-lg px-4 py-3">
              <span className="text-sm font-medium text-gray-300">LLM parsing estimate</span>
              <p className="text-sm text-amber-300">Enter a Gutenberg URL above to see the full-book estimate.</p>
            </div>
          )}

          {/* ElevenLabs API setup guide */}
          <details className="bg-gray-900 border border-gray-700 rounded-lg">
            <summary className="px-4 py-3 text-sm font-medium text-gray-300 cursor-pointer hover:text-gray-100 transition-colors select-none">
              ElevenLabs API setup guide
            </summary>
            <div className="px-4 pb-4 space-y-3 text-sm text-gray-400 border-t border-gray-700 pt-3">
              <p className="text-gray-300 font-medium">What you need enabled on your ElevenLabs account:</p>
              <ol className="list-decimal list-inside space-y-2">
                <li>
                  <span className="text-gray-200 font-medium">API key</span> — Generate one in{" "}
                  <a href="https://elevenlabs.io/app/settings/api-keys" target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline">
                    Settings → API Keys
                  </a>. Paste it into the Admin Settings page.
                </li>
                <li>
                  <span className="text-gray-200 font-medium">Sufficient character quota</span> — A full book can use 50K–500K+ characters. Check your{" "}
                  <a href="https://elevenlabs.io/app/subscription" target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline">
                    subscription tier
                  </a>{" "}
                  for monthly limits. The Starter plan (30K chars/mo) is enough for testing; Scale or higher is recommended for full books.
                </li>
                <li>
                  <span className="text-gray-200 font-medium">Text-to-Speech API access</span> — Enabled by default on all paid plans. The pipeline uses the{" "}
                  <code className="text-sm bg-gray-800 px-1 rounded">v1/text-to-speech</code> endpoint.
                </li>
                <li>
                  <span className="text-gray-200 font-medium">Sound effects API</span> <span className="text-gray-500">(optional)</span> — Used for ambient atmosphere tracks. Requires a plan that includes the{" "}
                  <code className="text-sm bg-gray-800 px-1 rounded">v1/sound-generation</code> endpoint (Starter+).
                </li>
                {multiVoice && (
                  <li>
                    <span className="text-gray-200 font-medium">Projects / Studio API</span> <span className="text-gray-500">(for multi-voice export)</span> — If you plan to export to ElevenLabs Studio for multi-character rendering,
                    ensure your plan includes <a href="https://elevenlabs.io/docs/api-reference/studio" target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline">Projects API</a> access (Scale plan or higher).
                  </li>
                )}
              </ol>
              <div className="bg-gray-800 rounded px-3 py-2 mt-2">
                <p className="text-gray-300 font-medium mb-1">Recommended plans by use case:</p>
                <ul className="space-y-1">
                  <li><span className="text-amber-300">Testing:</span> Starter ($5/mo) — 30K chars, basic TTS + sound effects</li>
                  <li><span className="text-blue-300">Single books:</span> Creator ($22/mo) — 100K chars, all voices</li>
                  <li><span className="text-violet-300">Production:</span> Scale ($99/mo) — 500K chars, Projects/Studio API, commercial license</li>
                </ul>
              </div>
            </div>
          </details>

          {/* Text-only toggle */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              role="switch"
              aria-checked={textOnly}
              onClick={() => setTextOnly((v) => !v)}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${textOnly ? "bg-blue-500" : "bg-gray-600"}`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${textOnly ? "translate-x-5" : "translate-x-1"}`}
              />
            </button>
            <div>
              <span className="text-sm font-medium text-gray-100">Text only</span>
              <p className="text-sm text-gray-400">
                Skip audio generation — generates commentary and transcripts only. Faster and cheaper; audio can be added later.
              </p>
            </div>
          </div>

          {/* Audiobook mode toggle */}
          <div className="rounded-lg border border-amber-700/50 bg-amber-950/30 p-4 space-y-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                role="switch"
                aria-checked={audiobookMode}
                onClick={() => setAudiobookMode((v) => !v)}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${audiobookMode ? "bg-amber-500" : "bg-gray-600"}`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${audiobookMode ? "translate-x-5" : "translate-x-1"}`}
                />
              </button>
              <div>
                <span className="text-sm font-semibold text-amber-200">Audiobook mode</span>
                <p className="text-sm text-amber-300/70">
                  Narrate the full book as a straight audiobook — no episode commentary, no AI intros. The AI will strip Gutenberg boilerplate and split by chapter headings. A brand announcement plays at the start.
                </p>
              </div>
            </div>

            {audiobookMode && (
              <div>
                <label htmlFor="audiobookIntroText" className="block text-sm font-medium text-amber-200 mb-1">
                  Brand announcement <span className="text-amber-300/60 font-normal">(optional — leave blank to use the setting default)</span>
                </label>
                <input
                  id="audiobookIntroText"
                  type="text"
                  value={audiobookIntroText}
                  onChange={(e) => setAudiobookIntroText(e.target.value)}
                  placeholder="You're listening to {title} by {author}. A Strata Audiobook."
                  className="w-full bg-gray-900 border border-amber-700/50 rounded px-4 py-3 text-gray-100 placeholder-gray-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 focus:border-amber-400 text-sm transition-colors"
                />
                <p className="mt-1.5 text-sm text-amber-300/60">
                  Use <code className="bg-amber-950 px-1 rounded">{"{title}"}</code> and <code className="bg-amber-950 px-1 rounded">{"{author}"}</code> as placeholders.
                </p>
              </div>
            )}
          </div>

          {/* Skip commentary toggle */}
          <div className={`flex items-center gap-3 transition-opacity ${audiobookMode ? "opacity-30 pointer-events-none" : ""}`}>
            <button
              type="button"
              role="switch"
              aria-checked={skipCommentary}
              onClick={() => setSkipCommentary((v) => !v)}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${skipCommentary ? "bg-blue-500" : "bg-gray-600"}`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${skipCommentary ? "translate-x-5" : "translate-x-1"}`}
              />
            </button>
            <div>
              <span className="text-sm font-medium text-gray-100">Skip commentary</span>
              <p className="text-sm text-gray-400">
                Omit AI-generated literary commentary after each episode. Best for books where commentary doesn{"'"}t add value.
              </p>
            </div>
          </div>

          {/* Skip atmosphere toggle */}
          <div className={`flex items-center gap-3 transition-opacity ${audiobookMode ? "opacity-30 pointer-events-none" : ""}`}>
            <button
              type="button"
              role="switch"
              aria-checked={skipAtmosphere}
              onClick={() => setSkipAtmosphere((v) => !v)}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${skipAtmosphere ? "bg-blue-500" : "bg-gray-600"}`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${skipAtmosphere ? "translate-x-5" : "translate-x-1"}`}
              />
            </button>
            <div>
              <span className="text-sm font-medium text-gray-100">Skip atmosphere</span>
              <p className="text-sm text-gray-400">
                Disable ambient background audio entirely. Narration becomes the full track.
              </p>
            </div>
          </div>

          {/* Atmosphere style */}
          {!skipAtmosphere && (
            <div>
              <label htmlFor="atmosphereStyle" className="block text-sm font-medium text-gray-300 mb-1">
                Atmosphere style <span className="text-gray-500 font-normal">(optional)</span>
              </label>
              <input
                id="atmosphereStyle"
                type="text"
                value={atmosphereStyle}
                onChange={(e) => setAtmosphereStyle(e.target.value)}
                placeholder="e.g. soft piano only, nature sounds, no percussion…"
                className="w-full bg-gray-900 border border-gray-700 rounded px-4 py-3 text-gray-100 placeholder-gray-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus:border-blue-400 text-sm transition-colors"
              />
              <p className="mt-1.5 text-sm text-gray-400">
                Guide the style of ambient sounds generated for each episode. Applied to every atmosphere prompt.
              </p>
            </div>
          )}

          {/* Multi-voice toggle */}
          <div className={`flex items-center gap-3 transition-opacity ${audiobookMode ? "opacity-30 pointer-events-none" : ""}`}>
            <button
              type="button"
              role="switch"
              aria-checked={multiVoice}
              onClick={() => setMultiVoice((v) => !v)}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${multiVoice ? "bg-blue-500" : "bg-gray-600"}`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${multiVoice ? "translate-x-5" : "translate-x-1"}`}
              />
            </button>
            <div>
              <span className="text-sm font-medium text-gray-100">Multi-character voices</span>
              <p className="text-sm text-gray-400">
                Detect characters and annotate speaker tags for multi-voice export. When off, uses a single narrator voice for the entire book. Adds an extra LLM pass per episode.
              </p>
            </div>
          </div>

          {/* Custom AI instructions */}
          <div>
            <label htmlFor="customInstructions" className="block text-sm font-medium text-gray-300 mb-1">
              Custom AI instructions <span className="text-gray-500 font-normal">(optional)</span>
            </label>
            <textarea
              id="customInstructions"
              value={customInstructions}
              onChange={(e) => setCustomInstructions(e.target.value)}
              rows={3}
              placeholder="e.g. Focus on the philosophical themes. Treat this as a children's book. Emphasize the humor and satire…"
              className="w-full bg-gray-900 border border-gray-700 rounded px-4 py-3 text-gray-100 placeholder-gray-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus:border-blue-400 text-sm transition-colors resize-y"
            />
            <p className="mt-1.5 text-sm text-gray-400">
              Steer how the AI segments, summarizes, and comments on the book. Applied to all LLM steps.
            </p>
          </div>

          {/* Commentary prompt */}
          {!skipCommentary && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="commentaryPrompt" className="block text-sm font-medium text-gray-300">
                  Commentary prompt <span className="text-gray-500 font-normal">(optional)</span>
                </label>
                <button
                  type="button"
                  onClick={() => setCommentaryPrompt(commentaryPrompt ? "" : DEFAULT_COMMENTARY_PROMPT)}
                  className="text-sm text-blue-400 hover:text-blue-300 transition-colors"
                >
                  {commentaryPrompt ? "Clear" : "Load baseline prompt"}
                </button>
              </div>
              <textarea
                id="commentaryPrompt"
                value={commentaryPrompt}
                onChange={(e) => setCommentaryPrompt(e.target.value)}
                rows={8}
                placeholder="Leave blank to use the default built-in prompt, or click 'Load baseline prompt' to customize…"
                className="w-full bg-gray-900 border border-gray-700 rounded px-4 py-3 text-gray-100 placeholder-gray-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus:border-blue-400 text-sm transition-colors resize-y font-mono"
              />
              <p className="mt-1.5 text-sm text-gray-400">
                Override the system prompt used to generate literary commentary for each episode. Leave blank for the default scholarly commentary style.
              </p>
            </div>
          )}

          {/* Submit */}
          <button
            type="submit"
            disabled={submitting || !url.trim() || (maxChars === 0 && !showFullBookConfirm)}
            className="w-full bg-blue-500 text-white font-semibold px-6 py-3 rounded hover:bg-blue-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed text-base"
          >
            {submitting ? "Starting…" : "Run Pipeline"}
          </button>
        </form>

        {triggerResult && (
          <div
            className={`mt-4 text-sm px-4 py-3 rounded ${
              triggerResult.success
                ? "bg-blue-500/10 border border-blue-500/20 text-blue-300"
                : "bg-red-500/10 border border-red-500/20 text-red-300"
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
        <div className="bg-gray-800 border border-violet-500/20 rounded-lg p-6 mb-6">
          <h2 className="text-base font-medium uppercase tracking-widest text-violet-300 mb-4">
            Active Jobs ({activeJobs.length})
          </h2>
          <div className="space-y-4">
            {activeJobs.map((job) => (
              <div key={job.jobId}>
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-medium text-gray-100 text-sm">{job.bookTitle}</span>
                    <span className="text-gray-400 text-sm ml-2">by {job.bookAuthor}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <StatusBadge status={job.jobStatus} />
                    {job.jobStatus === "paused" ? (
                      <button type="button" onClick={() => handleResume(job.bookId)} disabled={resuming === job.bookId}
                        className="text-sm font-semibold text-sky-400 hover:text-sky-300 disabled:opacity-50 transition-colors">
                        {resuming === job.bookId ? "Resuming…" : "▶ Resume"}
                      </button>
                    ) : (
                      <button type="button" onClick={() => handlePause(job.bookId)} disabled={pausing === job.bookId}
                        className="text-sm font-semibold text-amber-400 hover:text-amber-300 disabled:opacity-50 transition-colors">
                        {pausing === job.bookId ? "Pausing…" : "⏸ Pause"}
                      </button>
                    )}
                    <button type="button" onClick={() => openEditPanel(job)}
                      className="text-sm font-semibold text-gray-300 hover:text-gray-100 transition-colors">
                      ✎ Edit
                    </button>
                    <button type="button" onClick={() => handleCancel(job.bookId)} disabled={cancelling === job.bookId}
                      className="text-sm font-semibold text-red-400 hover:text-red-300 disabled:opacity-50 transition-colors">
                      {cancelling === job.bookId ? "Cancelling…" : "✗ Cancel"}
                    </button>
                  </div>
                </div>
                <p className="text-sm text-gray-400 mt-1">
                  {formatStep(job.currentStep)}
                  {job.updatedAt && job.jobStatus === "running" && (
                    <span className="text-gray-500 ml-2">· step updated {timeAgo(job.updatedAt)}</span>
                  )}
                  {job.startedAt && (
                    <span className="text-gray-500 ml-2">· started {timeAgo(job.startedAt)}</span>
                  )}
                </p>
                <ProgressBar done={job.episodesDone} total={job.totalEpisodes} />
                {editingJob === job.bookId && (
                  <div className="mt-3 bg-gray-900 border border-gray-700 rounded-lg p-4 space-y-3">
                    <p className="text-xs font-medium uppercase tracking-widest text-gray-400">Edit job parameters</p>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-gray-400 mb-1">Provider</label>
                        <select value={editForm.llmProvider}
                          onChange={(e) => { setEditForm((f) => ({ ...f, llmProvider: e.target.value, llmModel: "" })); fetchEditLlmModels(e.target.value); }}
                          className="w-full bg-gray-800 border border-gray-600 rounded px-2 py-1.5 text-gray-100 text-sm focus:outline-none focus-visible:ring-1 focus-visible:ring-blue-400">
                          <option value="anthropic">Anthropic (Claude)</option>
                          <option value="gemini">Google Gemini</option>
                          <option value="groq">Groq</option>
                          <option value="openrouter">OpenRouter</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs text-gray-400 mb-1">Model</label>
                        <select value={editForm.llmModel}
                          onChange={(e) => setEditForm((f) => ({ ...f, llmModel: e.target.value }))}
                          disabled={editLlmModelsLoading}
                          className="w-full bg-gray-800 border border-gray-600 rounded px-2 py-1.5 text-gray-100 text-sm focus:outline-none focus-visible:ring-1 focus-visible:ring-blue-400 disabled:opacity-60">
                          <option value="">{editLlmModelsLoading ? "Loading…" : "Default (auto)"}</option>
                          {editLlmModels.map((m) => (
                            <option key={m.id} value={m.id}>{m.name}{m.description ? ` — ${m.description}` : ""}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs text-gray-400 mb-1">Custom instructions (style, tone, focus — leave blank to clear)</label>
                      <textarea value={editForm.customInstructions} rows={2}
                        onChange={(e) => setEditForm((f) => ({ ...f, customInstructions: e.target.value }))}
                        placeholder="e.g. Focus on the social themes. Keep commentary under 3 sentences."
                        className="w-full bg-gray-800 border border-gray-600 rounded px-2 py-1.5 text-gray-100 text-sm placeholder-gray-500 focus:outline-none focus-visible:ring-1 focus-visible:ring-blue-400 resize-none" />
                    </div>
                    <div>
                      <label className="block text-xs text-gray-400 mb-1">Commentary prompt override (leave blank to reset to default)</label>
                      <textarea value={editForm.commentaryPrompt} rows={3}
                        onChange={(e) => setEditForm((f) => ({ ...f, commentaryPrompt: e.target.value }))}
                        className="w-full bg-gray-800 border border-gray-600 rounded px-2 py-1.5 text-gray-100 text-sm placeholder-gray-500 focus:outline-none focus-visible:ring-1 focus-visible:ring-blue-400 resize-none" />
                    </div>
                    <div className="flex items-center gap-3">
                      <button type="button" onClick={() => handleEditSave(job.bookId)} disabled={editSaving === job.bookId}
                        className="text-sm font-semibold text-blue-400 hover:text-blue-300 disabled:opacity-50 transition-colors">
                        {editSaving === job.bookId ? "Saving…" : "✓ Save changes"}
                      </button>
                      <button type="button" onClick={() => setEditingJob(null)}
                        className="text-sm text-gray-400 hover:text-gray-200 transition-colors">Discard</button>
                      {job.jobStatus === "paused" && (
                        <span className="text-xs text-gray-500">Changes take effect when you Resume.</span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* All jobs */}
      <div className="bg-gray-800 border border-gray-700 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-700 flex items-center justify-between">
          <h2 className="text-base font-medium uppercase tracking-widest text-gray-400">
            All Jobs
          </h2>
          <span className="text-sm text-gray-400">{jobs.length} total</span>
        </div>

        {jobs.length === 0 ? (
          <div className="px-6 py-12 text-center text-gray-400 text-base">
            No pipeline jobs yet. Paste a Gutenberg URL above to get started.
          </div>
        ) : (
          <div className="divide-y divide-gray-700">
            {jobs.map((job) => (
              <div key={job.jobId}>
                <div className="flex items-center gap-0">
                  {/* Expand/collapse toggle — takes up most of the row */}
                  <button
                    className="flex-1 text-left px-6 py-4 hover:bg-gray-700/30 transition-colors"
                    onClick={() =>
                      setExpandedJob(
                        expandedJob === job.bookId ? null : job.bookId
                      )
                    }
                  >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span className="text-gray-100 text-sm font-medium">
                        {job.bookTitle}
                      </span>
                      <span className="text-gray-400 text-sm">
                        by {job.bookAuthor}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <StatusBadge status={job.jobStatus} />
                      <span className="text-gray-400 text-sm">
                        {expandedJob === job.bookId ? "▲" : "▼"}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 mt-1">
                    <span className="text-sm text-gray-400">
                      {job.totalEpisodes} episodes
                    </span>
                    {job.currentStep && (
                      <span className="text-sm text-gray-400">
                        {formatStep(job.currentStep)}
                      </span>
                    )}
                    <span className="text-sm text-gray-400" title={new Date(job.createdAt).toLocaleString()}>
                      {jobTimestamp(job)}
                    </span>
                  </div>
                  {job.jobStatus === "running" && (
                    <ProgressBar
                      done={job.episodesDone}
                      total={job.totalEpisodes}
                    />
                  )}
                  {job.errorMessage && (
                    <p className="text-sm text-red-300 mt-1">
                      ✗ {job.errorMessage}
                    </p>
                  )}
                  </button>
                  {/* Direct link to book detail page */}
                  <a
                    href={`/admin/books/${job.bookId}`}
                    className="flex-shrink-0 px-4 py-4 text-sm text-blue-400 hover:text-blue-300 hover:bg-gray-700/30 transition-colors border-l border-gray-700 h-full flex items-center"
                    title="Open book detail"
                    onClick={(e) => e.stopPropagation()}
                  >
                    Open →
                  </a>
                </div>

                {/* Actions for active jobs (running / pending / paused) */}
                {(job.jobStatus === "running" || job.jobStatus === "pending" || job.jobStatus === "paused") && (
                  <>
                    <div className="px-6 py-2 border-t border-gray-700 flex items-center gap-4 flex-wrap">
                      {job.jobStatus === "paused" ? (
                        <button type="button" onClick={() => handleResume(job.bookId)} disabled={resuming === job.bookId}
                          className="text-sm font-semibold text-sky-400 hover:text-sky-300 disabled:opacity-50 transition-colors">
                          {resuming === job.bookId ? "Resuming…" : "▶ Resume"}
                        </button>
                      ) : (
                        <button type="button" onClick={() => handlePause(job.bookId)} disabled={pausing === job.bookId}
                          className="text-sm font-semibold text-amber-400 hover:text-amber-300 disabled:opacity-50 transition-colors">
                          {pausing === job.bookId ? "Pausing…" : "⏸ Pause"}
                        </button>
                      )}
                      <button type="button" onClick={() => openEditPanel(job)}
                        className="text-sm font-semibold text-gray-300 hover:text-gray-100 transition-colors">
                        ✎ Edit
                      </button>
                      <button type="button" onClick={() => handleCancel(job.bookId)} disabled={cancelling === job.bookId}
                        className="text-sm font-semibold text-red-400 hover:text-red-300 disabled:opacity-50 transition-colors">
                        {cancelling === job.bookId ? "Cancelling…" : "✗ Cancel job"}
                      </button>
                      <span className="text-sm text-gray-500">
                        {job.jobStatus === "paused" ? "Job is paused at a phase boundary." : "Job is active."}
                      </span>
                    </div>
                    {editingJob === job.bookId && (
                      <div className="px-6 py-4 border-t border-gray-700 bg-gray-900 space-y-3">
                        <p className="text-xs font-medium uppercase tracking-widest text-gray-400">Edit job parameters</p>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs text-gray-400 mb-1">Provider</label>
                            <select value={editForm.llmProvider}
                              onChange={(e) => { setEditForm((f) => ({ ...f, llmProvider: e.target.value, llmModel: "" })); fetchEditLlmModels(e.target.value); }}
                              className="w-full bg-gray-800 border border-gray-600 rounded px-2 py-1.5 text-gray-100 text-sm focus:outline-none focus-visible:ring-1 focus-visible:ring-blue-400">
                              <option value="anthropic">Anthropic (Claude)</option>
                              <option value="gemini">Google Gemini</option>
                              <option value="groq">Groq</option>
                              <option value="openrouter">OpenRouter</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-xs text-gray-400 mb-1">Model</label>
                            <select value={editForm.llmModel}
                              onChange={(e) => setEditForm((f) => ({ ...f, llmModel: e.target.value }))}
                              disabled={editLlmModelsLoading}
                              className="w-full bg-gray-800 border border-gray-600 rounded px-2 py-1.5 text-gray-100 text-sm focus:outline-none focus-visible:ring-1 focus-visible:ring-blue-400 disabled:opacity-60">
                              <option value="">{editLlmModelsLoading ? "Loading…" : "Default (auto)"}</option>
                              {editLlmModels.map((m) => (
                                <option key={m.id} value={m.id}>{m.name}{m.description ? ` — ${m.description}` : ""}</option>
                              ))}
                            </select>
                          </div>
                        </div>
                        <div>
                          <label className="block text-xs text-gray-400 mb-1">Custom instructions (style, tone, focus — leave blank to clear)</label>
                          <textarea value={editForm.customInstructions} rows={2}
                            onChange={(e) => setEditForm((f) => ({ ...f, customInstructions: e.target.value }))}
                            placeholder="e.g. Focus on the social themes. Keep commentary under 3 sentences."
                            className="w-full bg-gray-800 border border-gray-600 rounded px-2 py-1.5 text-gray-100 text-sm placeholder-gray-500 focus:outline-none focus-visible:ring-1 focus-visible:ring-blue-400 resize-none" />
                        </div>
                        <div>
                          <label className="block text-xs text-gray-400 mb-1">Commentary prompt override (leave blank to reset to default)</label>
                          <textarea value={editForm.commentaryPrompt} rows={3}
                            onChange={(e) => setEditForm((f) => ({ ...f, commentaryPrompt: e.target.value }))}
                            className="w-full bg-gray-800 border border-gray-600 rounded px-2 py-1.5 text-gray-100 text-sm placeholder-gray-500 focus:outline-none focus-visible:ring-1 focus-visible:ring-blue-400 resize-none" />
                        </div>
                        <div className="flex items-center gap-3">
                          <button type="button" onClick={() => handleEditSave(job.bookId)} disabled={editSaving === job.bookId}
                            className="text-sm font-semibold text-blue-400 hover:text-blue-300 disabled:opacity-50 transition-colors">
                            {editSaving === job.bookId ? "Saving…" : "✓ Save changes"}
                          </button>
                          <button type="button" onClick={() => setEditingJob(null)}
                            className="text-sm text-gray-400 hover:text-gray-200 transition-colors">Discard</button>
                          {job.jobStatus === "paused" && (
                            <span className="text-xs text-gray-500">Changes take effect when you Resume.</span>
                          )}
                        </div>
                      </div>
                    )}
                  </>
                )}

                {/* Retry button for error jobs and stuck processing books */}
                {(job.jobStatus === "error" || (job.bookStatus === "processing" && job.jobStatus !== "running" && job.jobStatus !== "pending" && job.jobStatus !== "paused")) && job.bookStatus !== "ready" && job.bookStatus !== "text_ready" && (
                  <div className="px-6 py-2 border-t border-gray-700 flex items-center gap-3 flex-wrap">
                    <button
                      type="button"
                      onClick={() => handleRetry(job.bookId, job.bookStatus === "processing")}
                      disabled={retrying === job.bookId}
                      className="text-sm font-semibold text-blue-400 hover:text-blue-300 disabled:opacity-50 transition-colors"
                    >
                      {retrying === job.bookId ? "Requeueing…" : "↻ Restart pipeline"}
                    </button>
                    <span className="text-sm text-gray-400">Deletes incomplete episodes and re-runs the full pipeline. Episodes with ✓ audio are preserved.</span>
                  </div>
                )}

                {/* Reprocess button for completed books */}
                {(job.bookStatus === "ready" || job.bookStatus === "text_ready") && (
                  <div className="px-6 py-2 border-t border-gray-700 flex items-center gap-3 flex-wrap">
                    <button
                      type="button"
                      onClick={() => handleRetry(job.bookId)}
                      disabled={retrying === job.bookId}
                      className="text-sm font-semibold text-blue-400 hover:text-blue-300 disabled:opacity-50 transition-colors"
                    >
                      {retrying === job.bookId ? "Requeueing…" : "↻ Restart from beginning"}
                    </button>
                    <span className="text-sm text-gray-400">Re-runs the full pipeline. Keeps episodes with ✓ audio; re-generates everything else.</span>
                  </div>
                )}

                {/* Delete button for any non-processing job */}
                {job.jobStatus !== "running" && job.jobStatus !== "pending" && job.jobStatus !== "paused" && (
                  <div className="px-6 py-2 border-t border-gray-700 flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => handleDelete(job.bookId, job.bookTitle)}
                      disabled={deleting === job.bookId}
                      className="text-sm font-semibold text-red-400 hover:text-red-300 disabled:opacity-50 transition-colors"
                    >
                      {deleting === job.bookId ? "Deleting…" : "✗ Delete book"}
                    </button>
                    <span className="text-sm text-gray-400">Permanently removes book and all data. Allows re-triggering.</span>
                  </div>
                )}

                {expandedJob === job.bookId && jobDetail && (
                  <div className="px-6 pb-6 border-t border-gray-700">
                    {/* Full error message */}
                    {job.errorMessage && (
                      <div className="mt-4 bg-red-500/10 border border-red-500/20 rounded p-3">
                        <p className="text-sm font-semibold text-red-300 mb-1">✗ Error</p>
                        <p className="text-sm text-red-300 font-mono whitespace-pre-wrap break-all">{job.errorMessage}</p>
                      </div>
                    )}

                    {/* Episodes table */}
                    {jobDetail.episodes.length > 0 && (
                      <div className="mt-4">
                        <h3 className="text-sm font-medium uppercase tracking-widest text-gray-400 mb-3">
                          Episodes ({jobDetail.episodes.length})
                          {(jobDetail.failedAudioCount ?? 0) > 0 && (
                            <span className="ml-2 text-xs font-normal text-red-400">({jobDetail.failedAudioCount} need audio)</span>
                          )}
                        </h3>

                        {/* Bulk actions bar */}
                        <div className="flex items-center gap-3 flex-wrap mb-3 pb-3 border-b border-gray-700">
                          {(jobDetail.failedAudioCount ?? 0) > 0 && (
                            <button
                              type="button"
                              onClick={() => handleBulkAudio(job.bookId)}
                              disabled={bulkAudioing === job.bookId}
                              className="text-xs font-semibold text-amber-400 hover:text-amber-300 disabled:opacity-50 transition-colors"
                            >
                              {bulkAudioing === job.bookId ? "Queueing…" : `↻ Retry all audio (${jobDetail.failedAudioCount})`}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleBulkCommentary(job.bookId)}
                            disabled={bulkCommentarying === job.bookId}
                            className="text-xs font-semibold text-purple-400 hover:text-purple-300 disabled:opacity-50 transition-colors"
                          >
                            {bulkCommentarying === job.bookId ? "Queueing…" : "↻ Redo all commentary"}
                          </button>
                          <button
                            type="button"
                            onClick={() => { setShowExtendPanel(showExtendPanel === job.bookId ? null : job.bookId); setExtendError(null); setExtendMaxCharsInput(""); }}
                            className="text-xs font-semibold text-green-400 hover:text-green-300 transition-colors"
                          >
                            ➕ Add more chapters…
                          </button>
                          {bulkActionError && (
                            <span className="text-xs text-red-400">{bulkActionError}</span>
                          )}
                        </div>

                        {/* Extend panel */}
                        {showExtendPanel === job.bookId && (() => {
                          const currentEnd = jobDetail.currentMaxChars ?? jobDetail.rawTextLength ?? null;
                          const totalLength = jobDetail.rawTextLength ?? null;
                          const hasMore = totalLength != null && currentEnd != null && currentEnd < totalLength;
                          return (
                          <div className="mb-4 p-3 bg-gray-800/60 border border-gray-700 rounded space-y-2">
                            <p className="text-xs text-gray-300">
                              Process additional text beyond what was already done. Enter the total character limit for the new slice.
                              {currentEnd != null && (
                                <span className="text-gray-400"> Currently processed up to <span className="text-gray-200 font-mono">{currentEnd.toLocaleString()}</span> chars
                                {totalLength != null && <span> of <span className="text-gray-200 font-mono">{totalLength.toLocaleString()}</span> total</span>}.
                                </span>
                              )}
                            </p>
                            <div className="flex items-center gap-2 flex-wrap">
                              <input
                                type="number"
                                min={1}
                                value={extendMaxCharsInput}
                                onChange={(e) => setExtendMaxCharsInput(e.target.value)}
                                placeholder="e.g. 200000"
                                className="w-36 bg-gray-700 border border-gray-600 rounded px-2 py-1 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus-visible:ring-1 focus-visible:ring-green-400"
                              />
                              <button
                                type="button"
                                onClick={() => handleExtend(job.bookId, extendMaxCharsInput)}
                                disabled={extending === job.bookId || !extendMaxCharsInput}
                                className="text-sm font-semibold text-green-400 hover:text-green-300 disabled:opacity-50 transition-colors"
                              >
                                {extending === job.bookId ? "Queuing…" : "▶ Extend"}
                              </button>
                              {hasMore && (
                                <button
                                  type="button"
                                  onClick={() => handleExtend(job.bookId, String(totalLength))}
                                  disabled={extending === job.bookId}
                                  className="text-sm font-semibold text-green-300 hover:text-green-200 disabled:opacity-50 transition-colors"
                                >
                                  ▶▶ Process all remaining
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => { setShowExtendPanel(null); setExtendError(null); }}
                                className="text-xs text-gray-400 hover:text-gray-200 transition-colors"
                              >
                                Cancel
                              </button>
                            </div>
                            {extendError && <p className="text-xs text-red-400">{extendError}</p>}
                          </div>
                          );
                        })()}

                        {episodeRetryError && (
                          <p className="mb-2 text-xs text-red-400">{episodeRetryError}</p>
                        )}
                        <div className="overflow-x-auto">
                          <table className="w-full text-sm">
                            <thead>
                              <tr className="text-gray-400 border-b border-gray-700">
                                <th className="text-left pb-2 pr-4">#</th>
                                <th className="text-left pb-2 pr-4">Title</th>
                                <th className="text-left pb-2 pr-4">Status</th>
                                <th className="text-left pb-2 pr-4">Audio</th>
                                <th className="text-left pb-2 pr-4">Updated</th>
                                <th className="text-left pb-2"><span className="sr-only">Actions</span></th>
                              </tr>
                            </thead>
                            <tbody>
                              {jobDetail.episodes.map((ep) => {
                                const needsAudioRetry = ep.status === "audio_error" || ep.status === "commentary_done" || (ep.status === "text_ready" && !ep.hasAudio);
                                const isExpanded = expandedEpisode === ep.id;
                                const isEditingTranscript = editingEpisodeField?.id === ep.id && editingEpisodeField.field === "transcript";
                                const isEditingCommentary = editingEpisodeField?.id === ep.id && editingEpisodeField.field === "commentary";
                                return (
                                  <React.Fragment key={ep.id}>
                                    <tr
                                      className={`text-gray-100 border-t border-gray-700 cursor-pointer hover:bg-gray-700/20 transition-colors ${isExpanded ? "bg-gray-700/20" : ""}`}
                                      onClick={() => setExpandedEpisode(isExpanded ? null : ep.id)}
                                    >
                                      <td className="py-2 pr-4 text-gray-400">
                                        {ep.episodeNumber}
                                      </td>
                                      <td className="py-2 pr-4 max-w-xs">
                                        <span className="flex items-center gap-1.5">
                                          {ep.mustRead && <span className="text-blue-400">★</span>}
                                          <span className="truncate">{ep.title}</span>
                                          <span className="text-gray-500 text-xs shrink-0">{isExpanded ? "▲" : "▼"}</span>
                                        </span>
                                        {ep.errorMessage && !isExpanded && (
                                          <p className="text-xs text-red-400 mt-0.5 truncate" title={ep.errorMessage}>✗ {ep.errorMessage}</p>
                                        )}
                                      </td>
                                      <td className="py-2 pr-4">
                                        <StatusBadge status={ep.status} />
                                      </td>
                                      <td className="py-2 pr-4 text-gray-400">
                                        {ep.hasAudio ? (
                                          <span className="text-blue-300">✓</span>
                                        ) : ep.durationSeconds ? (
                                          `${Math.floor(ep.durationSeconds / 60)}m ${ep.durationSeconds % 60}s`
                                        ) : (
                                          <span className="text-gray-500">—</span>
                                        )}
                                      </td>
                                      <td className="py-2 pr-4 text-gray-400 text-xs">
                                        {ep.updatedAt ? timeAgo(ep.updatedAt) : "—"}
                                      </td>
                                      <td className="py-2" onClick={(e) => e.stopPropagation()}>
                                        {needsAudioRetry && (
                                          <button
                                            type="button"
                                            onClick={() => handleEpisodeRetry(ep.id)}
                                            disabled={retryingEpisode === ep.id}
                                            aria-label={`Retry audio for episode ${ep.episodeNumber}`}
                                            className="text-xs font-semibold text-amber-400 hover:text-amber-300 disabled:opacity-50 transition-colors whitespace-nowrap"
                                          >
                                            {retryingEpisode === ep.id ? "Retrying…" : "↻ Retry audio"}
                                          </button>
                                        )}
                                      </td>
                                    </tr>
                                    {isExpanded && (
                                      <tr className="bg-gray-900/60">
                                        <td colSpan={6} className="pb-4 pt-2 px-2">
                                          <div className="space-y-3">
                                            {/* Error message */}
                                            {ep.errorMessage && (
                                              <div className="bg-red-500/10 border border-red-500/20 rounded p-2">
                                                <p className="text-xs font-semibold text-red-300 mb-0.5">✗ Failure reason</p>
                                                <p className="text-xs text-red-300 font-mono whitespace-pre-wrap break-all">{ep.errorMessage}</p>
                                              </div>
                                            )}

                                            {/* Transcript */}
                                            <div>
                                              <div className="flex items-center justify-between mb-1">
                                                <span className="text-xs font-medium text-gray-400 uppercase tracking-widest">Transcript</span>
                                                {!isEditingTranscript ? (
                                                  <button type="button"
                                                    onClick={() => { setEditingEpisodeField({ id: ep.id, field: "transcript" }); setEpisodeEditValue(ep.transcript ?? ""); }}
                                                    className="text-xs text-blue-400 hover:text-blue-300 transition-colors">
                                                    ✎ Edit
                                                  </button>
                                                ) : (
                                                  <div className="flex gap-2">
                                                    <button type="button" disabled={savingEpisodeText}
                                                      onClick={() => handleSaveEpisodeText(ep.id, "transcript", episodeEditValue)}
                                                      className="text-xs font-semibold text-blue-400 hover:text-blue-300 disabled:opacity-50 transition-colors">
                                                      {savingEpisodeText ? "Saving…" : "✓ Save"}
                                                    </button>
                                                    <button type="button" onClick={() => setEditingEpisodeField(null)}
                                                      className="text-xs text-gray-400 hover:text-gray-200 transition-colors">Discard</button>
                                                  </div>
                                                )}
                                              </div>
                                              {isEditingTranscript ? (
                                                <textarea
                                                  value={episodeEditValue}
                                                  onChange={(e) => setEpisodeEditValue(e.target.value)}
                                                  rows={8}
                                                  className="w-full bg-gray-800 border border-gray-600 rounded px-2 py-1.5 text-gray-100 text-xs font-mono focus:outline-none focus-visible:ring-1 focus-visible:ring-blue-400 resize-y"
                                                />
                                              ) : ep.transcript ? (
                                                <p className="text-xs text-gray-300 whitespace-pre-wrap max-h-40 overflow-y-auto bg-gray-800/50 rounded p-2 font-mono leading-relaxed">{ep.transcript}</p>
                                              ) : (
                                                <p className="text-xs text-gray-500 italic">No transcript generated yet.</p>
                                              )}
                                            </div>

                                            {/* Commentary */}
                                            <div>
                                              <div className="flex items-center justify-between mb-1">
                                                <span className="text-xs font-medium text-gray-400 uppercase tracking-widest">Commentary</span>
                                                {!isEditingCommentary ? (
                                                  <button type="button"
                                                    onClick={() => { setEditingEpisodeField({ id: ep.id, field: "commentary" }); setEpisodeEditValue(ep.commentary ?? ""); }}
                                                    className="text-xs text-blue-400 hover:text-blue-300 transition-colors">
                                                    ✎ Edit
                                                  </button>
                                                ) : (
                                                  <div className="flex gap-2">
                                                    <button type="button" disabled={savingEpisodeText}
                                                      onClick={() => handleSaveEpisodeText(ep.id, "commentary", episodeEditValue)}
                                                      className="text-xs font-semibold text-blue-400 hover:text-blue-300 disabled:opacity-50 transition-colors">
                                                      {savingEpisodeText ? "Saving…" : "✓ Save"}
                                                    </button>
                                                    <button type="button" onClick={() => setEditingEpisodeField(null)}
                                                      className="text-xs text-gray-400 hover:text-gray-200 transition-colors">Discard</button>
                                                  </div>
                                                )}
                                              </div>
                                              {isEditingCommentary ? (
                                                <textarea
                                                  value={episodeEditValue}
                                                  onChange={(e) => setEpisodeEditValue(e.target.value)}
                                                  rows={8}
                                                  className="w-full bg-gray-800 border border-gray-600 rounded px-2 py-1.5 text-gray-100 text-xs font-mono focus:outline-none focus-visible:ring-1 focus-visible:ring-blue-400 resize-y"
                                                />
                                              ) : ep.commentary ? (
                                                <p className="text-xs text-gray-300 whitespace-pre-wrap max-h-40 overflow-y-auto bg-gray-800/50 rounded p-2 leading-relaxed">{ep.commentary}</p>
                                              ) : (
                                                <p className="text-xs text-gray-500 italic">No commentary generated yet.</p>
                                              )}
                                            </div>

                                            {/* Action buttons inside detail panel */}
                                            <div className="flex flex-wrap items-center gap-3 pt-1 border-t border-gray-700">
                                              {ep.transcript && (
                                                <button
                                                  type="button"
                                                  onClick={() => handleEpisodeRegenerateCommentary(ep.id)}
                                                  disabled={regenCommentaryEpisode === ep.id}
                                                  className="text-sm font-semibold text-purple-400 hover:text-purple-300 disabled:opacity-50 transition-colors"
                                                >
                                                  {regenCommentaryEpisode === ep.id ? "Queueing…" : "↻ Regenerate commentary"}
                                                </button>
                                              )}
                                              {needsAudioRetry && (
                                                <button
                                                  type="button"
                                                  onClick={() => handleEpisodeRetry(ep.id)}
                                                  disabled={retryingEpisode === ep.id}
                                                  className="text-sm font-semibold text-amber-400 hover:text-amber-300 disabled:opacity-50 transition-colors"
                                                >
                                                  {retryingEpisode === ep.id ? "Queuing retry…" : "↻ Retry audio generation"}
                                                </button>
                                              )}
                                              {regenCommentaryError && regenCommentaryEpisode === null && (
                                                <span className="text-xs text-red-400">{regenCommentaryError}</span>
                                              )}
                                            </div>
                                          </div>
                                        </td>
                                      </tr>
                                    )}
                                  </React.Fragment>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    {/* Steps log */}
                    {jobDetail.stepsLog && jobDetail.stepsLog.length > 0 && (
                      <div className="mt-6">
                        <h3 className="text-sm font-medium uppercase tracking-widest text-gray-400 mb-3">
                          Step Log
                        </h3>
                        <div className="bg-gray-900 rounded p-4 space-y-1 max-h-64 overflow-y-auto">
                          {jobDetail.stepsLog.map((entry, i) => (
                            <div
                              key={i}
                              className={`text-sm flex items-start gap-2 ${
                                entry.status === "error"
                                  ? "text-red-300"
                                  : entry.status === "skip"
                                  ? "text-amber-300"
                                  : "text-blue-300"
                              }`}
                            >
                              <span className="shrink-0">
                                {entry.status === "ok"
                                  ? "✓"
                                  : entry.status === "error"
                                  ? "✗"
                                  : "↷"}
                              </span>
                              <span className="text-gray-400 shrink-0" title={new Date(entry.ts).toLocaleString()}>
                                {timeAgo(entry.ts)}
                              </span>
                              <span className="font-mono">{entry.step}</span>
                              {entry.message && (
                                <span className="text-gray-400 truncate">
                                  — {entry.message}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Distribution */}
                    {job.jobStatus === "done" && (
                      <DistributionPanel bookId={job.bookId} />
                    )}

                    {/* Character voices + ElevenLabs export */}
                    {job.jobStatus === "done" && (
                      <>
                        <CharacterVoicesPanel bookId={job.bookId} />
                        <ExportPanel bookId={job.bookId} bookTitle={job.bookTitle} />
                      </>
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
