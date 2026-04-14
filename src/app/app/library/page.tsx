"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/lib/session-context";
import Link from "next/link";

interface BookSummary {
  id: number;
  slug: string;
  title: string;
  author: string;
  description: string | null;
  coverImageUrl: string | null;
  totalEpisodes: number;
  isSleepRated: boolean;
  status: string;
}

export default function LibraryPage() {
  const { user, loading } = useSession();
  const router = useRouter();
  const [books, setBooks] = useState<BookSummary[]>([]);
  const [booksLoading, setBooksLoading] = useState(true);

  useEffect(() => {
    if (!loading && !user) {
      router.push("/app/signin");
    }
  }, [user, loading, router]);

  const fetchBooks = useCallback(async () => {
    try {
      const res = await fetch("/api/books");
      if (res.ok) {
        const data = await res.json();
        setBooks(data.books || []);
      }
    } finally {
      setBooksLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) fetchBooks();
  }, [user, fetchBooks]);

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
      <AppNav active="library" />
      <main className="max-w-5xl mx-auto px-6 py-12">
        <div className="mb-10">
          <h1 className="text-3xl font-serif font-bold text-[#F5F0E8]">
            Your Library
          </h1>
          <p className="text-[#8B7D6B] mt-2">
            {user.tier === "pro"
              ? "Full access — all books, all features."
              : "Free account — explore the first 3 episodes of any book."}
          </p>
        </div>

        {booksLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="bg-[#1A1410] border border-[#2C1810] rounded-lg p-6 animate-pulse">
                <div className="w-full h-40 bg-[#2C1810] rounded mb-4" />
                <div className="h-4 bg-[#2C1810] rounded w-3/4 mb-2" />
                <div className="h-3 bg-[#2C1810] rounded w-1/2" />
              </div>
            ))}
          </div>
        ) : books.length === 0 ? (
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
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {books.map((book) => (
              <BookCard key={book.id} book={book} isPro={user.tier === "pro"} />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

function BookCard({ book, isPro }: { book: BookSummary; isPro: boolean }) {
  return (
    <Link
      href={`/app/books/${book.slug}`}
      className="bg-[#1A1410] border border-[#2C1810] rounded-lg overflow-hidden hover:border-[#C9A84C]/40 transition-colors group"
    >
      <div className="w-full h-44 bg-[#2C1810] flex items-center justify-center relative">
        {book.coverImageUrl ? (
          <img
            src={book.coverImageUrl}
            alt={book.title}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="text-center p-6">
            <p className="text-[#C9A84C] font-serif text-sm font-bold leading-tight">
              {book.title}
            </p>
            <p className="text-[#8B7D6B] text-xs mt-2">{book.author}</p>
          </div>
        )}
        {book.isSleepRated && (
          <span className="absolute top-2 right-2 bg-[#0F0B08]/80 text-xs text-[#C9A84C] px-2 py-1 rounded">
            Sleep Mode
          </span>
        )}
      </div>
      <div className="p-4">
        <h3 className="font-serif font-semibold text-[#F5F0E8] group-hover:text-[#C9A84C] transition-colors line-clamp-2 mb-1">
          {book.title}
        </h3>
        <p className="text-[#8B7D6B] text-sm mb-3">{book.author}</p>
        <div className="flex items-center justify-between text-xs text-[#8B7D6B]">
          <span>{book.totalEpisodes} episodes</span>
          {!isPro && (
            <span className="text-[#C9A84C]">3 free episodes</span>
          )}
        </div>
      </div>
    </Link>
  );
}

export function AppNav({ active }: { active?: string }) {
  const { signOut } = useSession();

  return (
    <nav className="border-b border-[#2C1810] px-6 py-4 flex items-center justify-between">
      <a href="/" className="text-xl font-serif font-bold text-[#C9A84C]">
        Strata
      </a>
      <div className="flex items-center gap-6 text-sm">
        <Link
          href="/app/library"
          className={`transition-colors ${active === "library" ? "text-[#F5F0E8]" : "text-[#8B7D6B] hover:text-[#F5F0E8]"}`}
        >
          Library
        </Link>
        <Link
          href="/app/account"
          className={`transition-colors ${active === "account" ? "text-[#F5F0E8]" : "text-[#8B7D6B] hover:text-[#F5F0E8]"}`}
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
