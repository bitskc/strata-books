"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en">
      <body className="min-h-screen bg-obsidian text-stone flex items-center justify-center px-6">
        <div className="max-w-md w-full text-center">
          <p className="text-amber text-xs uppercase tracking-widest mb-4">Something went wrong</p>
          <h1 className="text-3xl font-serif font-bold mb-4">An unexpected error occurred</h1>
          <p className="text-stone-mid text-sm mb-8 leading-relaxed">
            We&apos;ve logged the issue. You can try again or return to the home page.
          </p>
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={reset}
              className="bg-amber text-obsidian text-sm font-semibold px-5 py-2.5 rounded hover:bg-amber-dim transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber"
            >
              Try again
            </button>
            <Link
              href="/"
              className="text-sm text-stone-mid hover:text-stone transition-colors"
            >
              Go home
            </Link>
          </div>
        </div>
      </body>
    </html>
  );
}
