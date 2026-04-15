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
      <div className="min-h-screen bg-[#0F0B08] flex items-center justify-center">
        <div className="text-[#8B7D6B] text-sm animate-pulse">Loading…</div>
      </div>
    );
  }

  if (!user?.isAdmin) return null;

  return (
    <div className="min-h-screen bg-[#0F0B08] text-[#F5F0E8]">
      <nav className="border-b border-[#2C1810] px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-6">
          <Link href="/" className="text-lg font-serif font-bold text-[#C9A84C]">
            Strata
          </Link>
          <span className="text-[#8B7D6B] text-xs uppercase tracking-widest">
            Admin
          </span>
        </div>
        <div className="flex items-center gap-6 text-sm">
          <Link
            href="/admin/pipeline"
            className={`transition-colors ${pathname?.startsWith("/admin/pipeline") ? "text-[#C9A84C]" : "text-[#8B7D6B] hover:text-[#F5F0E8]"}`}
          >
            Pipeline
          </Link>
          <Link
            href="/app/library"
            className="text-[#8B7D6B] hover:text-[#F5F0E8] transition-colors"
          >
            Back to App
          </Link>
        </div>
      </nav>
      <main className="max-w-6xl mx-auto px-6 py-10">{children}</main>
    </div>
  );
}
