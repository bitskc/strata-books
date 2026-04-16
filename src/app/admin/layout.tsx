"use client";

import { useEffect } from "react";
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
      <nav className="border-b border-gray-700 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-6">
          <Link href="/" className="text-lg font-serif font-bold text-blue-400">
            Strata
          </Link>
          <span className="text-gray-400 text-sm uppercase tracking-widest">
            Admin
          </span>
        </div>
        <div className="flex items-center gap-6 text-base">
          <Link
            href="/admin/pipeline"
            className={`transition-colors ${pathname?.startsWith("/admin/pipeline") ? "text-blue-400 font-medium" : "text-gray-400 hover:text-gray-100"}`}
          >
            Pipeline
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
      </nav>
      <main className="max-w-6xl mx-auto px-6 py-10">{children}</main>
    </div>
  );
}
