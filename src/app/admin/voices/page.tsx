"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  PAID_PROVIDERS,
  VOICE_CATALOGUE,
  filterVoices,
  type CatalogVoice,
  type VoiceFilter,
  type VoiceGender,
  type VoiceProvider,
  type VoiceRole,
} from "@/lib/voice-catalogue";

interface Prefs {
  favorites: string[];
  hidden: string[];
  notes: Record<string, string>;
}

const input =
  "bg-gray-900 border border-gray-700 rounded px-3 py-2 text-sm text-gray-100 focus:outline-none focus:border-blue-400";

export default function AdminVoicesPage() {
  const [prefs, setPrefs] = useState<Prefs>({ favorites: [], hidden: [], notes: {} });
  const [filter, setFilter] = useState<VoiceFilter>({ shortlistOnly: true });
  const [showHidden, setShowHidden] = useState(false);
  const [favOnly, setFavOnly] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    fetch("/api/admin/voice-prefs")
      .then((r) => (r.ok ? r.json() : null))
      .then((p) => p && setPrefs(p))
      .catch(() => setMessage("Could not load your voice picks"));
  }, []);

  async function savePrefs(next: Prefs) {
    setPrefs(next);
    const res = await fetch("/api/admin/voice-prefs", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(next),
    });
    if (res.ok) setPrefs(await res.json());
    else setMessage("Could not save");
  }

  const toggle = (list: "favorites" | "hidden", ref: string) => {
    const has = prefs[list].includes(ref);
    const next = has ? prefs[list].filter((r) => r !== ref) : [...prefs[list], ref];
    // The server enforces "hidden beats favorite"; mirror it locally.
    const other = list === "favorites" ? "hidden" : "favorites";
    void savePrefs({ ...prefs, [list]: next, [other]: has ? prefs[other] : prefs[other].filter((r) => r !== ref) });
  };

  const voices = useMemo(() => {
    const list = filterVoices(VOICE_CATALOGUE, filter).filter(
      (v) => (showHidden || !prefs.hidden.includes(v.ref)) && (!favOnly || prefs.favorites.includes(v.ref))
    );
    // Favorites first, then catalogue order.
    return [...list].sort((a, b) => Number(prefs.favorites.includes(b.ref)) - Number(prefs.favorites.includes(a.ref)));
  }, [filter, prefs, showHidden, favOnly]);

  async function play(v: CatalogVoice) {
    setMessage("");
    setBusy(v.ref);
    try {
      const q = `ref=${encodeURIComponent(v.ref)}`;
      let res = await fetch(`/api/admin/voice-sample?${q}`);
      if (res.status === 404) {
        const paid = PAID_PROVIDERS.includes(v.provider);
        if (paid && !window.confirm(`Generate a ${v.provider} sample for ${v.name}? This uses quota/credit once, then it is cached.`)) return;
        res = await fetch(`/api/admin/voice-sample?${q}${paid ? "&confirm=1" : ""}`, { method: "POST" });
      }
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setMessage(err.error ?? "Sample failed");
        return;
      }
      const url = URL.createObjectURL(await res.blob());
      audioRef.current?.pause();
      const a = new Audio(url);
      audioRef.current = a;
      a.onended = () => URL.revokeObjectURL(url);
      await a.play();
    } finally {
      setBusy(null);
    }
  }

  const set = (patch: Partial<VoiceFilter>) => setFilter((f) => ({ ...f, ...patch }));

  return (
    <div className="max-w-6xl mx-auto px-4 md:px-6 py-6">
      <h1 className="text-2xl font-serif font-semibold mb-1">Voices</h1>
      <p className="text-gray-400 text-sm mb-5">
        {VOICE_CATALOGUE.length} voices across Gemini, Kokoro, ElevenLabs and Edge. Start with the shortlist; the same
        line is used for every sample. Use a voice by pasting its id (e.g. <code>gemini:Charon</code>) as a book&apos;s
        narrator voice.
      </p>

      <div className="flex flex-wrap gap-2 mb-5 items-center">
        <input className={`${input} w-56`} placeholder="Search name, tone, best for…" value={filter.query ?? ""} onChange={(e) => set({ query: e.target.value })} />
        <select className={input} value={filter.provider ?? ""} onChange={(e) => set({ provider: (e.target.value || undefined) as VoiceProvider | undefined })}>
          <option value="">All providers</option>
          <option value="gemini">Gemini</option>
          <option value="kokoro">Kokoro</option>
          <option value="elevenlabs">ElevenLabs</option>
          <option value="edge">Edge</option>
        </select>
        <select className={input} value={filter.gender ?? ""} onChange={(e) => set({ gender: (e.target.value || undefined) as VoiceGender | undefined })}>
          <option value="">Any gender</option>
          <option value="F">Female</option>
          <option value="M">Male</option>
          <option value="N">Neutral</option>
        </select>
        <select className={input} value={filter.accent ?? ""} onChange={(e) => set({ accent: e.target.value || undefined })}>
          <option value="">Any accent</option>
          <option value="US">US</option>
          <option value="UK">UK</option>
          <option value="AU">AU</option>
        </select>
        <select className={input} value={filter.role ?? ""} onChange={(e) => set({ role: (e.target.value || undefined) as VoiceRole | undefined })}>
          <option value="">Any role</option>
          <option value="narrator">Narrator</option>
          <option value="guide">Guide</option>
          <option value="character">Character</option>
        </select>
        <label className="text-sm text-gray-300 flex items-center gap-1">
          <input type="checkbox" checked={!!filter.shortlistOnly} onChange={(e) => set({ shortlistOnly: e.target.checked })} /> Shortlist only
        </label>
        <label className="text-sm text-gray-300 flex items-center gap-1">
          <input type="checkbox" checked={favOnly} onChange={(e) => setFavOnly(e.target.checked)} /> Favorites
        </label>
        <label className="text-sm text-gray-300 flex items-center gap-1">
          <input type="checkbox" checked={showHidden} onChange={(e) => setShowHidden(e.target.checked)} /> Show hidden
        </label>
      </div>

      {message && <p className="text-amber-300 text-sm mb-3" role="status">{message}</p>}
      <p className="text-gray-500 text-xs mb-3">{voices.length} shown</p>

      <div className="grid gap-3 md:grid-cols-2">
        {voices.map((v) => {
          const fav = prefs.favorites.includes(v.ref);
          const hidden = prefs.hidden.includes(v.ref);
          return (
            <div key={v.ref} className={`border rounded-lg p-4 bg-gray-800 ${fav ? "border-blue-400" : "border-gray-700"} ${hidden ? "opacity-50" : ""}`}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-medium text-gray-100">
                    {v.name} <span className="text-gray-500 text-xs font-normal">{v.ref}</span>
                  </h2>
                  <p className="text-xs text-gray-400 mt-0.5">
                    {[v.provider, v.gender === "F" ? "female" : v.gender === "M" ? "male" : "neutral", v.age, v.accent, `${v.pitch} pitch`, `${v.pace} pace`, `energy ${v.energy}/10`, v.grade ? `grade ${v.grade}` : ""]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                {v.shortlist && <span className="text-xs bg-blue-400/10 text-blue-300 border border-blue-400/30 rounded px-2 py-0.5">{v.shortlist}</span>}
              </div>
              <div className="flex flex-wrap gap-1 mt-2">
                {v.tone.map((t) => (
                  <span key={t} className="text-xs bg-gray-700 text-gray-200 rounded px-2 py-0.5">{t}</span>
                ))}
              </div>
              {v.bestFor.length > 0 && <p className="text-xs text-gray-300 mt-2"><span className="text-gray-500">Best for:</span> {v.bestFor.join(", ")}</p>}
              {v.avoidFor.length > 0 && <p className="text-xs text-gray-300"><span className="text-gray-500">Avoid for:</span> {v.avoidFor.join(", ")}</p>}
              <div className="flex flex-wrap gap-3 mt-3 text-sm">
                <button onClick={() => play(v)} disabled={busy === v.ref} className="text-blue-300 hover:underline disabled:opacity-50">
                  {busy === v.ref ? "Loading…" : "Play sample"}
                </button>
                <button onClick={() => toggle("favorites", v.ref)} className="text-gray-300 hover:text-white">{fav ? "Unfavorite" : "Favorite"}</button>
                <button onClick={() => toggle("hidden", v.ref)} className="text-gray-300 hover:text-white">{hidden ? "Unhide" : "Hide"}</button>
                <button onClick={() => navigator.clipboard.writeText(v.ref)} className="text-gray-300 hover:text-white">Copy id</button>
              </div>
              <textarea
                key={`${v.ref}:${prefs.notes[v.ref] ?? ""}`}
                defaultValue={prefs.notes[v.ref] ?? ""}
                onBlur={(e) => {
                  const note = e.target.value.trim();
                  if (note !== (prefs.notes[v.ref] ?? "")) void savePrefs({ ...prefs, notes: { ...prefs.notes, [v.ref]: note } });
                }}
                placeholder="Your note (heard it? pronunciations, drift…)"
                rows={1}
                className={`${input} w-full mt-3 text-xs`}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
