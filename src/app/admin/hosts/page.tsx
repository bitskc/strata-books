"use client";

import React, { useState, useEffect, useCallback } from "react";

interface Host {
  id: number;
  name: string;
  description: string | null;
  voiceId: string;
  stability: number;
  similarityBoost: number;
  style: number;
  useSpeakerBoost: boolean;
  samplePreviewUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

interface Voice {
  voiceId: string;
  name: string;
  category: string;
  gender: string | null;
  accent: string | null;
  previewUrl: string | null;
}

const DEFAULT_SETTINGS = {
  stability: 0.3,
  similarityBoost: 0.75,
  style: 0.6,
  useSpeakerBoost: true,
};

function SliderField({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <label className="text-sm font-medium text-gray-300">{label}</label>
        <span className="text-sm font-mono text-blue-400 w-10 text-right">{value.toFixed(2)}</span>
      </div>
      <input
        type="range"
        min={0}
        max={1}
        step={0.01}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-blue-400"
      />
      <p className="text-xs text-gray-500 mt-0.5">{hint}</p>
    </div>
  );
}

function HostEditPanel({
  host,
  voices,
  voicesLoading,
  onSave,
  onDelete,
  onCancel,
}: {
  host: Partial<Host> & { isNew?: boolean };
  voices: Voice[];
  voicesLoading: boolean;
  onSave: (data: Partial<Host>) => Promise<void>;
  onDelete?: () => Promise<void>;
  onCancel: () => void;
}) {
  const [name, setName] = useState(host.name ?? "");
  const [description, setDescription] = useState(host.description ?? "");
  const [voiceId, setVoiceId] = useState(host.voiceId ?? "");
  const [stability, setStability] = useState(host.stability ?? DEFAULT_SETTINGS.stability);
  const [similarityBoost, setSimilarityBoost] = useState(host.similarityBoost ?? DEFAULT_SETTINGS.similarityBoost);
  const [style, setStyle] = useState(host.style ?? DEFAULT_SETTINGS.style);
  const [useSpeakerBoost, setUseSpeakerBoost] = useState(host.useSpeakerBoost ?? DEFAULT_SETTINGS.useSpeakerBoost);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [previewText, setPreviewText] = useState("Welcome to today's episode. I'll be your guide through the story.");
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(host.samplePreviewUrl ?? null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [playingPreview, setPlayingPreview] = useState(false);
  const audioRef = React.useRef<HTMLAudioElement | null>(null);

  async function handleSave() {
    if (!name.trim() || !voiceId.trim()) return;
    setSaving(true);
    setActionError(null);
    try {
      await onSave({ name, description: description || null, voiceId, stability, similarityBoost, style, useSpeakerBoost });
    } catch {
      setActionError("Failed to save host. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!onDelete) return;
    if (!confirm(`Delete host "${name}"? Books using this host will fall back to their commentary voice setting.`)) return;
    setDeleting(true);
    setActionError(null);
    try {
      await onDelete();
    } catch {
      setActionError("Failed to delete host. Please try again.");
    } finally {
      setDeleting(false);
    }
  }

  async function handlePreview() {
    if (!host.id) return;
    setPreviewLoading(true);
    setPreviewError(null);
    try {
      const res = await fetch(`/api/hosts/${host.id}/preview`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: previewText, voiceId, stability, similarityBoost, style, useSpeakerBoost }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPreviewError(data.error ?? "Preview generation failed");
      } else {
        setPreviewUrl(data.previewUrl);
      }
    } catch {
      setPreviewError("Network error generating preview");
    } finally {
      setPreviewLoading(false);
    }
  }

  async function handlePlay() {
    if (!previewUrl) return;
    if (playingPreview && audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      setPlayingPreview(false);
      return;
    }
    if (audioRef.current) {
      setPreviewError(null);
      audioRef.current.src = previewUrl;
      audioRef.current.onended = () => setPlayingPreview(false);
      audioRef.current.onerror = () => setPlayingPreview(false);
      try {
        await audioRef.current.play();
        setPlayingPreview(true);
      } catch {
        setPlayingPreview(false);
        setPreviewError("Unable to play preview audio");
      }
    }
  }

  const selectedVoice = voices.find((v) => v.voiceId === voiceId);

  return (
    <div className="bg-gray-800/60 border border-gray-700 rounded-xl p-5 space-y-5">
      <audio ref={audioRef} className="hidden" />

      {/* Name + Description */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-300 mb-1">
            Host name <span className="text-red-400">*</span>
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. The Storyteller, Dr. Miles, etc."
            className="w-full px-3 py-2 text-sm rounded bg-gray-900 border border-gray-700 text-gray-100 focus:border-blue-400 focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-300 mb-1">Description</label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="e.g. Warm, scholarly narrator for classic literature"
            className="w-full px-3 py-2 text-sm rounded bg-gray-900 border border-gray-700 text-gray-100 focus:border-blue-400 focus:outline-none"
          />
        </div>
      </div>

      {/* Voice picker */}
      <div>
        <label className="block text-sm font-medium text-gray-300 mb-1">
          ElevenLabs voice <span className="text-red-400">*</span>
        </label>
        {voicesLoading ? (
          <p className="text-sm text-gray-400">Loading voices…</p>
        ) : (
          <select
            value={voiceId}
            onChange={(e) => setVoiceId(e.target.value)}
            className="w-full bg-gray-900 border border-gray-700 rounded px-3 py-2.5 text-gray-100 text-sm focus:outline-none focus:border-blue-400"
          >
            <option value="">— select a voice —</option>
            {voices.map((v) => (
              <option key={v.voiceId} value={v.voiceId}>
                {v.name}{[v.gender, v.accent].filter(Boolean).length ? ` — ${[v.gender, v.accent].filter(Boolean).join(", ")}` : ""}
              </option>
            ))}
          </select>
        )}
        {selectedVoice?.previewUrl && (
          <button
            type="button"
            onClick={() => {
              const a = new Audio(selectedVoice.previewUrl!);
              a.play().catch(() => {
                setPreviewError("Unable to play voice sample");
              });
            }}
            className="mt-1.5 text-xs text-blue-400 hover:underline"
          >
            ▶ Listen to voice sample
          </button>
        )}
      </div>

      {/* Voice settings sliders */}
      <div className="space-y-4">
        <h3 className="text-sm font-medium uppercase tracking-widest text-gray-400">Voice settings</h3>
        <SliderField
          label="Stability"
          hint="Lower = more expressive/varied. Higher = more consistent/monotone. 0.3 works well for hosts."
          value={stability}
          onChange={setStability}
        />
        <SliderField
          label="Similarity boost"
          hint="Higher = closer to original voice. 0.75 is a good default."
          value={similarityBoost}
          onChange={setSimilarityBoost}
        />
        <SliderField
          label="Style"
          hint="Style exaggeration. Higher = more dramatic/stylized. Keep ≤ 0.7 to avoid over-acting."
          value={style}
          onChange={setStyle}
        />
        <div className="flex items-center gap-3">
          <input
            id="useSpeakerBoost"
            type="checkbox"
            checked={useSpeakerBoost}
            onChange={(e) => setUseSpeakerBoost(e.target.checked)}
            className="w-4 h-4 accent-blue-400"
          />
          <label htmlFor="useSpeakerBoost" className="text-sm text-gray-300">
            Use speaker boost{" "}
            <span className="text-gray-500 font-normal">— boosts similarity to original voice; recommended</span>
          </label>
        </div>
      </div>

      {/* Preview panel — only available after host is saved */}
      {host.id ? (
        <div className="border-t border-gray-700 pt-4 space-y-3">
          <h3 className="text-sm font-medium uppercase tracking-widest text-gray-400">Test preview</h3>
          <p className="text-xs text-gray-500">
            Generate audio with the <em>current slider values</em> (before saving) to hear changes live.
          </p>
          <textarea
            value={previewText}
            onChange={(e) => setPreviewText(e.target.value)}
            rows={2}
            className="w-full px-3 py-2 text-sm rounded bg-gray-900 border border-gray-700 text-gray-100 focus:border-blue-400 focus:outline-none resize-none"
            placeholder="Enter sample text for this host to read…"
          />
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handlePreview}
              disabled={previewLoading || !voiceId}
              className="px-4 py-2 text-sm rounded bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {previewLoading ? "Generating…" : "Generate preview"}
            </button>
            {previewUrl && (
              <button
                type="button"
                onClick={handlePlay}
                className="px-4 py-2 text-sm rounded border border-gray-600 text-gray-300 hover:border-blue-400 hover:text-blue-300 transition-colors"
              >
                {playingPreview ? "⏹ Stop" : "▶ Play"}
              </button>
            )}
          </div>
          {previewError && <p className="text-sm text-red-400">{previewError}</p>}
          {previewUrl && !previewLoading && (
            <p className="text-xs text-gray-500">
              Preview saved. Click Play to hear or Generate again with new settings.
            </p>
          )}
        </div>
      ) : (
        <p className="text-xs text-gray-500 italic border-t border-gray-700 pt-3">
          Save this host first, then use the Test Preview panel to fine-tune the voice.
        </p>
      )}

      {/* Actions */}
      <div className="flex items-center gap-3 border-t border-gray-700 pt-4">
        <button
          type="button"
          onClick={handleSave}
          disabled={saving || !name.trim() || !voiceId.trim()}
          className="px-5 py-2 text-sm rounded bg-blue-600 hover:bg-blue-500 text-white font-medium disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {saving ? "Saving…" : host.isNew ? "Create host" : "Save changes"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 text-sm rounded border border-gray-700 text-gray-400 hover:text-gray-100 hover:border-gray-500 transition-colors"
        >
          Cancel
        </button>
        {!host.isNew && onDelete && (
          <button
            type="button"
            onClick={handleDelete}
            disabled={deleting}
            className="ml-auto px-4 py-2 text-sm rounded border border-red-800 text-red-400 hover:bg-red-500/10 hover:border-red-500 transition-colors disabled:opacity-50"
          >
            {deleting ? "Deleting…" : "Delete host"}
          </button>
        )}
      </div>
      {actionError && <p className="text-sm text-red-400">{actionError}</p>}
    </div>
  );
}

function HostCard({
  host,
  voices,
  voicesLoading,
  onUpdate,
  onDelete,
}: {
  host: Host;
  voices: Voice[];
  voicesLoading: boolean;
  onUpdate: (updated: Host) => void;
  onDelete: (id: number) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [playingPreview, setPlayingPreview] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const audioRef = React.useRef<HTMLAudioElement | null>(null);

  const voiceName = voices.find((v) => v.voiceId === host.voiceId)?.name ?? host.voiceId;

  async function handleSave(data: Partial<Host>) {
    const res = await fetch(`/api/hosts/${host.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (res.ok) {
      const updated = await res.json();
      onUpdate(updated);
      setEditing(false);
      return;
    }
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? "Failed to update host");
  }

  async function handleDelete() {
    const res = await fetch(`/api/hosts/${host.id}`, { method: "DELETE" });
    if (res.ok) {
      onDelete(host.id);
      return;
    }
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? "Failed to delete host");
  }

  async function handlePlayPreview() {
    if (!host.samplePreviewUrl) return;
    if (playingPreview && audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      setPlayingPreview(false);
      return;
    }
    setPlaybackError(null);
    if (!audioRef.current) audioRef.current = new Audio();
    audioRef.current.src = host.samplePreviewUrl;
    audioRef.current.onended = () => setPlayingPreview(false);
    audioRef.current.onerror = () => setPlayingPreview(false);
    try {
      await audioRef.current.play();
      setPlayingPreview(true);
    } catch {
      setPlayingPreview(false);
      setPlaybackError("Unable to play preview audio");
    }
  }

  if (editing) {
    return (
      <HostEditPanel
        host={host}
        voices={voices}
        voicesLoading={voicesLoading}
        onSave={handleSave}
        onDelete={handleDelete}
        onCancel={() => setEditing(false)}
      />
    );
  }

  return (
    <div className="bg-gray-800/60 border border-gray-700 rounded-xl p-5 flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-base font-semibold text-gray-100 truncate">{host.name}</h3>
          {host.description && (
            <p className="text-sm text-gray-400 mt-0.5 truncate">{host.description}</p>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {host.samplePreviewUrl && (
            <button
              type="button"
              onClick={handlePlayPreview}
              title="Play latest preview"
              className="p-1.5 rounded border border-gray-700 text-gray-400 hover:text-blue-300 hover:border-blue-400 transition-colors text-sm"
            >
              {playingPreview ? "⏹" : "▶"}
            </button>
          )}
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="px-3 py-1.5 text-sm rounded border border-gray-700 text-gray-300 hover:border-blue-400 hover:text-blue-300 transition-colors"
          >
            Edit
          </button>
        </div>
      </div>
      {playbackError && <p className="text-sm text-red-400">{playbackError}</p>}

      {/* Settings summary */}
      <div className="flex flex-wrap gap-2 text-xs">
        <span className="bg-gray-900 border border-gray-700 rounded px-2 py-0.5 text-gray-400">
          Voice: <span className="text-gray-200">{voiceName}</span>
        </span>
        <span className="bg-gray-900 border border-gray-700 rounded px-2 py-0.5 text-gray-400">
          Stability <span className="text-gray-200">{host.stability?.toFixed(2)}</span>
        </span>
        <span className="bg-gray-900 border border-gray-700 rounded px-2 py-0.5 text-gray-400">
          Style <span className="text-gray-200">{host.style?.toFixed(2)}</span>
        </span>
        <span className="bg-gray-900 border border-gray-700 rounded px-2 py-0.5 text-gray-400">
          Sim <span className="text-gray-200">{host.similarityBoost?.toFixed(2)}</span>
        </span>
        {host.useSpeakerBoost && (
          <span className="bg-gray-900 border border-gray-700 rounded px-2 py-0.5 text-blue-400">
            Speaker boost
          </span>
        )}
      </div>
    </div>
  );
}

export default function HostsPage() {
  const [hosts, setHosts] = useState<Host[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [voices, setVoices] = useState<Voice[]>([]);
  const [voicesLoading, setVoicesLoading] = useState(false);
  const [showNewForm, setShowNewForm] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const fetchHosts = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch("/api/hosts");
      if (res.ok) {
        const data = await res.json();
        setHosts(Array.isArray(data) ? data : []);
      } else {
        setError("Failed to load hosts");
      }
    } catch {
      setError("Network error loading hosts");
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchVoices = useCallback(async () => {
    setVoicesLoading(true);
    try {
      const res = await fetch("/api/admin/voices");
      if (res.ok) {
        const data = await res.json();
        setVoices(data.voices ?? []);
      }
    } catch {
      // non-critical
    } finally {
      setVoicesLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHosts();
    fetchVoices();
  }, [fetchHosts, fetchVoices]);

  async function handleCreate(data: Partial<Host>) {
    setCreateError(null);
    const res = await fetch("/api/hosts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (res.ok) {
      const created = await res.json();
      setHosts((prev) => [...prev, created]);
      setShowNewForm(false);
      return;
    }
    const body = await res.json().catch(() => ({}));
    const message = body.error ?? "Failed to create host";
    setCreateError(message);
    throw new Error(message);
  }

  function handleUpdate(updated: Host) {
    setHosts((prev) => prev.map((h) => (h.id === updated.id ? updated : h)));
  }

  function handleDelete(id: number) {
    setHosts((prev) => prev.filter((h) => h.id !== id));
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-100">Hosts</h1>
          <p className="text-gray-400 mt-1">
            Create reusable voice profiles for episode intros and commentary.
            Fine-tune settings, generate a preview, then assign a host to any book.
          </p>
        </div>
        <button
          type="button"
          onClick={() => { setShowNewForm(true); setCreateError(null); }}
          disabled={showNewForm}
          className="px-4 py-2 rounded bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium disabled:opacity-50 transition-colors"
        >
          + New host
        </button>
      </div>

      {/* New host form */}
      {showNewForm && (
        <div>
          <h2 className="text-base font-medium text-gray-300 mb-3">Create new host</h2>
          {createError && (
            <p className="text-sm text-red-400 mb-3">{createError}</p>
          )}
          <HostEditPanel
            host={{ isNew: true }}
            voices={voices}
            voicesLoading={voicesLoading}
            onSave={handleCreate}
            onCancel={() => setShowNewForm(false)}
          />
        </div>
      )}

      {/* Hosts list */}
      {loading ? (
        <p className="text-gray-400">Loading hosts…</p>
      ) : error ? (
        <p className="text-red-400">{error}</p>
      ) : hosts.length === 0 && !showNewForm ? (
        <div className="bg-gray-800/40 border border-gray-700 rounded-xl p-10 text-center">
          <p className="text-gray-400 mb-1">No hosts yet.</p>
          <p className="text-sm text-gray-500">
            Create a host to define a reusable voice profile for intros and commentary.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {hosts.map((host) => (
            <HostCard
              key={host.id}
              host={host}
              voices={voices}
              voicesLoading={voicesLoading}
              onUpdate={handleUpdate}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}

      {/* Usage hint */}
      {hosts.length > 0 && (
        <div className="bg-gray-900 border border-gray-700 rounded-lg px-4 py-3">
          <p className="text-sm text-gray-400">
            <strong className="text-gray-300">Assigning a host to a book:</strong> When triggering a pipeline run, select a host from the{" "}
            <span className="text-blue-400">Pipeline</span> page. The host&apos;s voice and settings will be used for all intros and commentary in that book.
          </p>
        </div>
      )}
    </div>
  );
}
