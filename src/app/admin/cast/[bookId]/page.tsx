"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { PAID_PROVIDERS, VOICE_CATALOGUE, findVoice } from "@/lib/voice-catalogue";
import { RenderEstimatePanel } from "@/components/admin/render-estimate-panel";

interface Member {
  id: number;
  name: string;
  role: "narrator" | "guide" | "character";
  gender: "F" | "M" | "N" | null;
  ageBand: "child" | "young" | "adult" | "senior" | null;
  traits: string | null;
  linesCount: number;
  voiceRef: string | null;
  locked: boolean;
}

const field =
  "bg-gray-900 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-100 focus:outline-none focus:border-blue-400";

export default function CastPage() {
  const { bookId } = useParams<{ bookId: string }>();
  const [cast, setCast] = useState<Member[]>([]);
  const [providers, setProviders] = useState<string[]>(["gemini", "kokoro"]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const base = `/api/admin/books/${bookId}/cast`;

  const load = useCallback(async () => {
    const res = await fetch(base);
    if (!res.ok) return setMessage("Could not load the cast");
    setCast((await res.json()).cast);
  }, [base]);

  useEffect(() => {
    void load();
  }, [load]);

  async function update(m: Member, patch: Partial<Member>) {
    const res = await fetch(base, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: m.id, ...patch }),
    });
    if (res.ok) setCast((await res.json()).cast);
    else setMessage((await res.json().catch(() => ({}))).error ?? "Could not save");
  }

  async function autoCast() {
    setBusy(true);
    setMessage("");
    const res = await fetch(base, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "autocast", providers }),
    });
    setBusy(false);
    if (res.ok) setCast((await res.json()).cast);
    else setMessage((await res.json().catch(() => ({}))).error ?? "Auto-cast failed");
  }

  async function sample(ref: string) {
    const voice = findVoice(ref);
    if (!voice) return setMessage("Samples are only available for catalogue voices");
    const q = `ref=${encodeURIComponent(ref)}`;
    let res = await fetch(`/api/admin/voice-sample?${q}`);
    if (res.status === 404) {
      const paid = PAID_PROVIDERS.includes(voice.provider);
      if (paid && !window.confirm(`Generate a ${voice.provider} sample for ${voice.name}? It uses quota/credit once, then is cached.`)) return;
      res = await fetch(`/api/admin/voice-sample?${q}${paid ? "&confirm=1" : ""}`, { method: "POST" });
    }
    if (!res.ok) return setMessage((await res.json().catch(() => ({}))).error ?? "Sample failed");
    const url = URL.createObjectURL(await res.blob());
    const a = new Audio(url);
    a.onended = () => URL.revokeObjectURL(url);
    await a.play();
  }

  const toggleProvider = (p: string) => setProviders((cur) => (cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p]));

  return (
    <div className="max-w-6xl mx-auto px-4 md:px-6 py-6">
      <h1 className="text-2xl font-serif font-semibold mb-1">Cast</h1>
      <p className="text-gray-400 text-sm mb-4">
        Narrator, guide (commentary) and characters for book {bookId}. Set gender and age, then auto-cast; lock anyone
        you&apos;re happy with. Characters need a multi-voice run (speaker annotation) to speak with their own voice;
        anyone left without a voice is read by the narrator.
      </p>

      <RenderEstimatePanel bookId={bookId} />

      <div className="flex flex-wrap items-center gap-4 mb-4 text-sm text-gray-300">
        {["gemini", "kokoro", "edge"].map((p) => (
          <label key={p} className="flex items-center gap-1">
            <input type="checkbox" checked={providers.includes(p)} onChange={() => toggleProvider(p)} /> {p}
          </label>
        ))}
        <button onClick={autoCast} disabled={busy || providers.length === 0} className="bg-blue-500 hover:bg-blue-400 text-white rounded px-3 py-1.5 disabled:opacity-50">
          {busy ? "Casting…" : "Auto-cast unlocked"}
        </button>
        {message && <span className="text-amber-300" role="status">{message}</span>}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-gray-400">
            <tr>
              <th className="py-2 pr-3">Name</th>
              <th className="pr-3">Lines</th>
              <th className="pr-3">Gender</th>
              <th className="pr-3">Age</th>
              <th className="pr-3">Traits</th>
              <th className="pr-3">Voice</th>
              <th>Lock</th>
            </tr>
          </thead>
          <tbody>
            {cast.map((m) => (
              <tr key={m.id} className="border-t border-gray-800 align-top">
                <td className="py-2 pr-3">
                  <div className="text-gray-100">{m.name}</div>
                  <div className="text-xs text-gray-500">{m.role}</div>
                </td>
                <td className="pr-3 text-gray-300">{m.linesCount}</td>
                <td className="pr-3">
                  <select className={field} value={m.gender ?? ""} onChange={(e) => update(m, { gender: (e.target.value || null) as Member["gender"] })}>
                    <option value="">?</option>
                    <option value="F">F</option>
                    <option value="M">M</option>
                    <option value="N">N</option>
                  </select>
                </td>
                <td className="pr-3">
                  <select className={field} value={m.ageBand ?? ""} onChange={(e) => update(m, { ageBand: (e.target.value || null) as Member["ageBand"] })}>
                    <option value="">?</option>
                    <option value="child">child</option>
                    <option value="young">young</option>
                    <option value="adult">adult</option>
                    <option value="senior">senior</option>
                  </select>
                </td>
                <td className="pr-3">
                  <input
                    className={`${field} w-40`}
                    defaultValue={m.traits ?? ""}
                    placeholder="stern, gravelly"
                    onBlur={(e) => e.target.value.trim() !== (m.traits ?? "") && update(m, { traits: e.target.value })}
                  />
                </td>
                <td className="pr-3">
                  <div className="flex items-center gap-2">
                    <select className={`${field} max-w-[14rem]`} value={m.voiceRef ?? ""} onChange={(e) => update(m, { voiceRef: e.target.value || null })}>
                      <option value="">(narrator reads)</option>
                      {m.voiceRef && !findVoice(m.voiceRef) && <option value={m.voiceRef}>{m.voiceRef}</option>}
                      {["gemini", "kokoro", "edge", "elevenlabs"].map((p) => (
                        <optgroup key={p} label={p}>
                          {VOICE_CATALOGUE.filter((v) => v.provider === p && (v.shortlist || v.ref === m.voiceRef)).map((v) => (
                            <option key={v.ref} value={v.ref}>
                              {v.name} — {v.tone.slice(0, 2).join(", ")}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                    {m.voiceRef && (
                      <button className="text-blue-300 hover:underline" onClick={() => sample(m.voiceRef as string)}>
                        Sample
                      </button>
                    )}
                  </div>
                </td>
                <td>
                  <input type="checkbox" checked={m.locked} onChange={(e) => update(m, { locked: e.target.checked })} aria-label={`Lock ${m.name}`} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
