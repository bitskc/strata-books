"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function AppError({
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
    <div className="min-h-screen bg-[#0F0B08] text-[#F5F0E8] flex items-center justify-center px-6">
      <div className="max-w-md w-full text-center">
        <p className="text-[#C9A84C] text-xs uppercase tracking-widest mb-4">Something went wrong</p>
        <h1 className="text-3xl font-serif font-bold mb-4">This page couldn&apos;t load</h1>
        <p className="text-[#A69A8A] text-sm mb-8 leading-relaxed">
          There was a problem loading this page. You can try again or go back to your library.
        </p>
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="bg-[#C9A84C] text-[#0F0B08] text-sm font-semibold px-5 py-2.5 rounded hover:bg-[#A88B3A] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A84C]"
          >
            Try again
          </button>
          <Link
            href="/app/library"
            className="text-sm text-[#A69A8A] hover:text-[#F5F0E8] transition-colors"
          >
            Back to library
          </Link>
        </div>
      </div>
    </div>
  );
}
