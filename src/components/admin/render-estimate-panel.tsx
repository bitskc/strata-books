"use client";

import { useEffect, useState } from "react";

interface Estimate {
  provider: string;
  requests: number;
  audioHours: number;
  days: number;
  computeHours: number | null;
  costUsd: number;
  note: string;
}

/** Pre-flight: what rendering this book's narration costs on each provider. */
export function RenderEstimatePanel({ bookId }: { bookId: string | number }) {
  const [data, setData] = useState<{ chars: number; source: string; geminiRpd: number; estimates: Estimate[] } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`/api/admin/books/${bookId}/render-estimate`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("failed"))))
      .then(setData)
      .catch(() => setError("Could not load the estimate"));
  }, [bookId]);

  if (error) return <p className="text-sm text-amber-300 mb-4">{error}</p>;
  if (!data) return null;

  return (
    <div className="mb-6 border border-gray-700 rounded-lg p-4 bg-gray-800">
      <h2 className="text-sm font-medium text-gray-200 mb-1">Render estimate</h2>
      <p className="text-xs text-gray-400 mb-3">
        {data.chars.toLocaleString()} characters ({data.source}) — about {data.estimates[0]?.audioHours ?? 0} h of audio.
        Estimates from published prices and limits, not quotes. Set Gemini requests/day in Settings (now {data.geminiRpd}).
      </p>
      <table className="w-full text-sm">
        <thead className="text-left text-gray-400">
          <tr>
            <th className="py-1 pr-3">Provider</th>
            <th className="pr-3">Requests</th>
            <th className="pr-3">Days</th>
            <th className="pr-3">Cost</th>
            <th>Notes</th>
          </tr>
        </thead>
        <tbody>
          {data.estimates.map((e) => (
            <tr key={e.provider} className="border-t border-gray-700 align-top">
              <td className="py-1 pr-3 text-gray-100">{e.provider}</td>
              <td className="pr-3 text-gray-300">{e.requests}</td>
              <td className="pr-3 text-gray-300">{e.days > 0 ? e.days : e.computeHours ? `${e.computeHours} h compute` : "—"}</td>
              <td className="pr-3 text-gray-300">{e.costUsd === 0 ? "$0" : `$${e.costUsd.toFixed(2)}`}</td>
              <td className="text-xs text-gray-400">{e.note}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
