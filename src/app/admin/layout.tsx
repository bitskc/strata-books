"use client";

import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useSession } from "@/lib/session-context";
import Link from "next/link";

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, loading } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!loading && (!user || !user.isAdmin)) {
      router.push("/app/signin");
    }
  }, [user, loading, router]);

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center">
        <div className="text-gray-400 text-base animate-pulse">Loading…</div>
      </div>
    );
  }

  if (!user?.isAdmin) return null;

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100 font-sans">
      <nav className="border-b border-gray-700 px-4 md:px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-4 md:gap-6">
          <Link href="/" className="text-lg font-serif font-bold text-blue-400">
            Strata
          </Link>
          <span className="text-gray-400 text-sm uppercase tracking-widest">
            Admin
          </span>
        </div>
        {/* Desktop nav */}
        <div className="hidden md:flex items-center gap-6 text-base">
          <Link
            href="/admin/pipeline"
            className={`transition-colors ${pathname?.startsWith("/admin/pipeline") ? "text-blue-400 font-medium" : "text-gray-400 hover:text-gray-100"}`}
          >
            Pipeline
          </Link>
          <Link
            href="/admin/commentary"
            className={`transition-colors ${pathname?.startsWith("/admin/commentary") ? "text-blue-400 font-medium" : "text-gray-400 hover:text-gray-100"}`}
          >
            Commentary
          </Link>
          <Link
            href="/admin/voices"
            className={`transition-colors ${pathname?.startsWith("/admin/voices") ? "text-blue-400 font-medium" : "text-gray-400 hover:text-gray-100"}`}
          >
            Voices
          </Link>
          <Link
            href="/admin/settings"
            className={`transition-colors ${pathname?.startsWith("/admin/settings") ? "text-blue-400 font-medium" : "text-gray-400 hover:text-gray-100"}`}
          >
            Settings
          </Link>
          <Link
            href="/app/library"
            className="text-gray-400 hover:text-gray-100 transition-colors"
          >
            Back to App
          </Link>
        </div>
        {/* Mobile hamburger */}
        <button
          type="button"
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((v) => !v)}
          className="md:hidden flex flex-col gap-1.5 w-8 h-8 items-center justify-center text-gray-400 hover:text-gray-100 transition-colors"
        >
          <span className={`block h-0.5 w-5 bg-current transition-all ${menuOpen ? "rotate-45 translate-y-2" : ""}`} />
          <span className={`block h-0.5 w-5 bg-current transition-all ${menuOpen ? "opacity-0" : ""}`} />
          <span className={`block h-0.5 w-5 bg-current transition-all ${menuOpen ? "-rotate-45 -translate-y-2" : ""}`} />
        </button>
      </nav>
      {/* Mobile menu */}
      {menuOpen && (
        <div className="md:hidden border-b border-gray-700 px-4 py-4 flex flex-col gap-4 text-base">
          <Link
            href="/admin/pipeline"
            onClick={() => setMenuOpen(false)}
            className={`transition-colors ${pathname?.startsWith("/admin/pipeline") ? "text-blue-400 font-medium" : "text-gray-400 hover:text-gray-100"}`}
          >
            Pipeline
          </Link>
          <Link
            href="/admin/commentary"
            onClick={() => setMenuOpen(false)}
            className={`transition-colors ${pathname?.startsWith("/admin/commentary") ? "text-blue-400 font-medium" : "text-gray-400 hover:text-gray-100"}`}
          >
            Commentary
          </Link>
          <Link
            href="/admin/voices"
            onClick={() => setMenuOpen(false)}
            className={`transition-colors ${pathname?.startsWith("/admin/voices") ? "text-blue-400 font-medium" : "text-gray-400 hover:text-gray-100"}`}
          >
            Voices
          </Link>
          <Link
            href="/admin/settings"
            onClick={() => setMenuOpen(false)}
            className={`transition-colors ${pathname?.startsWith("/admin/settings") ? "text-blue-400 font-medium" : "text-gray-400 hover:text-gray-100"}`}
          >
            Settings
          </Link>
          <Link
            href="/app/library"
            onClick={() => setMenuOpen(false)}
            className="text-gray-400 hover:text-gray-100 transition-colors"
          >
            Back to App
          </Link>
        </div>
      )}
      <main className="max-w-6xl mx-auto px-4 md:px-6 py-6 md:py-10">{children}</main>
    </div>
  );
}
