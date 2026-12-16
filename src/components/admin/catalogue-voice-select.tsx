"use client";

import { useEffect, useState } from "react";
import { VOICE_CATALOGUE } from "@/lib/voice-catalogue";

/**
 * Pick a Gemini / Kokoro / Edge voice from the catalogue (shortlist and your
 * favorites first, hidden voices removed). Sets the narrator voice to the
 * voice's `provider:id` ref, which pins that provider when rendering.
 */
export function CatalogueVoiceSelect({ value, onChange }: { value: string; onChange: (ref: string) => void }) {
  const [prefs, setPrefs] = useState<{ favorites: string[]; hidden: string[] }>({ favorites: [], hidden: [] });

  useEffect(() => {
    fetch("/api/admin/voice-prefs")
      .then((r) => (r.ok ? r.json() : null))
      .then((p) => p && setPrefs(p))
      .catch(() => {});
  }, []);

  const options = VOICE_CATALOGUE.filter(
    (v) => v.provider !== "elevenlabs" && !prefs.hidden.includes(v.ref) && (v.shortlist || prefs.favorites.includes(v.ref) || v.ref === value)
  );
  const groups = (["gemini", "kokoro", "edge"] as const).map((p) => ({ p, voices: options.filter((v) => v.provider === p) }));

  return (
    <div className="mt-2">
      <label className="block text-xs text-gray-400 mb-1">Or a catalogue voice (Gemini / Kokoro / Edge)</label>
      <select
        value={value.includes(":") ? value : ""}
        onChange={(e) => onChange(e.target.value)}
        className="w-full bg-gray-900 border border-gray-700 rounded px-3 py-2 text-sm text-gray-100 focus:outline-none focus:border-blue-400"
      >
        <option value="">—</option>
        {groups.map(({ p, voices }) => (
          <optgroup key={p} label={p}>
            {voices.map((v) => (
              <option key={v.ref} value={v.ref}>
                {v.name} — {v.tone.slice(0, 2).join(", ")}
                {v.shortlist ? ` (${v.shortlist})` : ""}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      <p className="text-xs text-gray-500 mt-1">
        Browse and hear all voices on the <a className="text-blue-300 hover:underline" href="/admin/voices">Voices</a> page.
      </p>
    </div>
  );
}
