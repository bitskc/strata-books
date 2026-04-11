"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/lib/session-context";
import Link from "next/link";

export default function LibraryPage() {
  const { user, loading } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) {
      router.push("/app/signin");
    }
  }, [user, loading, router]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0F0B08] flex items-center justify-center">
        <div className="text-[#8B7D6B] text-sm animate-pulse">Loading…</div>
      </div>
    );
  }

  if (!user) return null;

  return (
    <div className="min-h-screen bg-[#0F0B08] text-[#F5F0E8]">
      <AppNav />
      <main className="max-w-5xl mx-auto px-6 py-12">
        <div className="mb-10">
          <h1 className="text-3xl font-serif font-bold text-[#F5F0E8]">
            Your Library
          </h1>
          <p className="text-[#8B7D6B] mt-2">
            {user.tier === "pro"
              ? "Full access — all books, all features."
              : "Free account — explore the first episodes of any book."}
          </p>
        </div>

        <div className="bg-[#1A1410] border border-[#2C1810] rounded-lg p-8 text-center">
          <div className="text-5xl mb-4">📚</div>
          <h2 className="text-xl font-serif font-semibold text-[#F5F0E8] mb-2">
            No books yet
          </h2>
          <p className="text-[#8B7D6B] text-sm max-w-md mx-auto">
            Books will appear here once they&apos;ve been processed through the
            pipeline. The first one — The Brothers Karamazov — is coming soon.
          </p>
        </div>
      </main>
    </div>
  );
}

function AppNav() {
  const { user, signOut } = useSession();

  return (
    <nav className="border-b border-[#2C1810] px-6 py-4 flex items-center justify-between">
      <a href="/" className="text-xl font-serif font-bold text-[#C9A84C]">
        Strata
      </a>
      <div className="flex items-center gap-6 text-sm">
        <Link
          href="/app/library"
          className="text-[#F5F0E8] hover:text-[#C9A84C] transition-colors"
        >
          Library
        </Link>
        <Link
          href="/app/account"
          className="text-[#8B7D6B] hover:text-[#F5F0E8] transition-colors"
        >
          Account
        </Link>
        <button
          onClick={signOut}
          className="text-[#8B7D6B] hover:text-[#F5F0E8] transition-colors"
        >
          Sign out
        </button>
      </div>
    </nav>
  );
}
