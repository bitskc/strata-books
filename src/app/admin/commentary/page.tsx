"use client";

import { useCallback, useEffect, useState } from "react";

interface Verification {
  grounded?: boolean;
  issues?: string[];
  confidence?: number;
  model?: string;
  checkedAt?: string;
}

interface QueueItem {
  id: number;
  bookId: number;
  bookTitle: string;
  bookAuthor: string;
  episodeNumber: number;
  title: string;
  commentary: string;
  commentaryStatus: string;
  commentaryVerification: Verification | null;
  transcript: string | null;
  flagged: boolean;
}

const STATUSES = ["pending_review", "approved", "rejected"] as const;

export default function CommentaryReviewPage() {
  const [status, setStatus] = useState<(typeof STATUSES)[number]>("pending_review");
  const [items, setItems] = useState<QueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [edits, setEdits] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState<Record<number, boolean>>({});

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch(`/api/admin/commentary/queue?status=${status}`);
    const data = await res.json();
    setItems(data.queue ?? []);
    setEdits({});
    setLoading(false);
  }, [status]);

  useEffect(() => {
    load();
  }, [load]);

  async function review(item: QueueItem, action: "approve" | "reject") {
    setBusy((b) => ({ ...b, [item.id]: true }));
    const commentary = edits[item.id] ?? item.commentary;
    await fetch(`/api/admin/commentary/${item.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, commentary }),
    });
    setBusy((b) => ({ ...b, [item.id]: false }));
    setItems((prev) => prev.filter((i) => i.id !== item.id));
  }

  return (
    <div>
      <h1 className="text-2xl font-serif font-bold mb-1">Commentary Review</h1>
      <p className="text-gray-400 text-sm mb-6">
        Only <span className="text-gray-200">approved</span> commentary is shown to listeners.
        Ungrounded-flagged items are listed first.
      </p>

      <div className="flex gap-2 mb-6">
        {STATUSES.map((s) => (
          <button
            key={s}
            onClick={() => setStatus(s)}
            className={`px-3 py-1.5 rounded text-sm capitalize transition-colors ${
              status === s ? "bg-blue-600 text-white" : "bg-gray-800 text-gray-300 hover:bg-gray-700"
            }`}
          >
            {s.replace("_", " ")}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="text-gray-400 animate-pulse">Loading…</div>
      ) : items.length === 0 ? (
        <div className="text-gray-400">Nothing in this queue.</div>
      ) : (
        <ul className="space-y-6">
          {items.map((item) => {
            const v = item.commentaryVerification;
            return (
              <li key={item.id} className="border border-gray-700 rounded-lg p-5 bg-gray-800/40">
                <div className="flex items-start justify-between gap-4 mb-3">
                  <div>
                    <div className="text-sm text-gray-400">
                      {item.bookTitle} — {item.bookAuthor}
                    </div>
                    <div className="font-medium">
                      Ep {item.episodeNumber}: {item.title}
                    </div>
                  </div>
                  <span
                    className={`text-xs px-2 py-1 rounded whitespace-nowrap ${
                      item.flagged
                        ? "bg-red-900/60 text-red-200"
                        : "bg-green-900/50 text-green-200"
                    }`}
                  >
                    {v
                      ? v.grounded
                        ? `grounded (${Math.round((v.confidence ?? 0) * 100)}%)`
                        : "⚠ ungrounded"
                      : "no verdict"}
                  </span>
                </div>

                {v && v.issues && v.issues.length > 0 && (
                  <div className="mb-3 text-sm text-red-300">
                    <div className="font-medium mb-1">Flagged claims:</div>
                    <ul className="list-disc pl-5 space-y-0.5">
                      {v.issues.map((issue, idx) => (
                        <li key={idx}>{issue}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <textarea
                  value={edits[item.id] ?? item.commentary}
                  onChange={(e) =>
                    setEdits((prev) => ({ ...prev, [item.id]: e.target.value }))
                  }
                  rows={5}
                  className="w-full bg-gray-900 border border-gray-700 rounded p-3 text-sm text-gray-100 mb-3"
                />

                <div className="flex gap-2">
                  <button
                    disabled={busy[item.id]}
                    onClick={() => review(item, "approve")}
                    className="px-4 py-1.5 rounded bg-green-700 hover:bg-green-600 text-white text-sm disabled:opacity-50"
                  >
                    Approve
                  </button>
                  <button
                    disabled={busy[item.id]}
                    onClick={() => review(item, "reject")}
                    className="px-4 py-1.5 rounded bg-red-800 hover:bg-red-700 text-white text-sm disabled:opacity-50"
                  >
                    Reject
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
