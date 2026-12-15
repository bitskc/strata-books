"use client";

import { useState } from "react";

/**
 * Pro: a private, revocable podcast feed for this book. Paste the URL into any
 * podcast app (bassed, Apple Podcasts, Overcast, Pocket Casts…). Treat it like
 * a password; resetting it breaks every app already subscribed with the old one.
 */
export function PodcastFeedCard({ bookId }: { bookId: number | string }) {
  const [feedUrl, setFeedUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  async function load(rotate: boolean) {
    if (rotate && !window.confirm("Reset the link? Podcast apps using the old link will stop updating.")) {
      return;
    }
    setBusy(true);
    setError("");
    setCopied(false);
    try {
      const res = await fetch(`/api/account/feed-token?bookId=${bookId}`, {
        method: rotate ? "POST" : "GET",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not create feed link");
      setFeedUrl(data.feedUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create feed link");
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!feedUrl) return;
    await navigator.clipboard.writeText(feedUrl);
    setCopied(true);
  }

  return (
    <div className="mt-6 rounded-lg border border-graphite bg-obsidian-surface p-4">
      <p className="text-sm font-medium text-stone">Listen in your podcast app</p>
      <p className="mt-1 text-sm text-stone-mid">
        A private feed with every episode of this book. Keep it to yourself.
      </p>

      {feedUrl ? (
        <div className="mt-3 space-y-2">
          <input
            readOnly
            value={feedUrl}
            aria-label="Private podcast feed URL"
            onFocus={(e) => e.currentTarget.select()}
            className="w-full rounded border border-graphite bg-obsidian px-3 py-2 text-xs text-stone-mid"
          />
          <div className="flex gap-4 text-sm">
            <button onClick={copy} className="text-amber hover:underline">
              {copied ? "Copied" : "Copy link"}
            </button>
            <button onClick={() => load(true)} disabled={busy} className="text-stone-mid hover:text-stone">
              Reset link
            </button>
          </div>
        </div>
      ) : (
        <button
          onClick={() => load(false)}
          disabled={busy}
          className="mt-3 rounded border border-amber/40 px-3 py-1.5 text-sm text-amber transition-colors hover:bg-amber/10 disabled:opacity-50"
        >
          {busy ? "Creating…" : "Get podcast feed link"}
        </button>
      )}

      {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
    </div>
  );
}
