"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/lib/session-context";
import Link from "next/link";

export default function AccountPage() {
  const { user, loading, signOut } = useSession();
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
      <main className="max-w-2xl mx-auto px-6 py-12">
        <h1 className="text-3xl font-serif font-bold text-[#F5F0E8] mb-8">
          Your Account
        </h1>

        <div className="space-y-4">
          <div className="bg-[#1A1410] border border-[#2C1810] rounded-lg p-6">
            <h2 className="text-xs font-medium text-[#8B7D6B] uppercase tracking-widest mb-4">
              Profile
            </h2>
            <div className="space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-sm text-[#8B7D6B]">Email</span>
                <span className="text-sm text-[#F5F0E8]">{user.email}</span>
              </div>
            </div>
          </div>

          <div className="bg-[#1A1410] border border-[#2C1810] rounded-lg p-6">
            <h2 className="text-xs font-medium text-[#8B7D6B] uppercase tracking-widest mb-4">
              Subscription
            </h2>
            <div className="flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className={`text-sm font-semibold ${
                      user.tier === "pro"
                        ? "text-[#C9A84C]"
                        : "text-[#F5F0E8]"
                    }`}
                  >
                    {user.tier === "pro" ? "Pro" : "Free"}
                  </span>
                  {user.tier === "pro" && (
                    <span className="bg-[#C9A84C]/20 text-[#C9A84C] text-xs px-2 py-0.5 rounded-full">
                      Active
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#8B7D6B] mt-1">
                  {user.tier === "pro"
                    ? "Full library, all features, no limits."
                    : "Access to free episodes. Upgrade for the full experience."}
                </p>
              </div>
              {user.tier === "free" && (
                <button className="bg-[#C9A84C] text-[#0F0B08] text-sm font-semibold px-4 py-2 rounded hover:bg-[#A88B3A] transition-colors">
                  Upgrade to Pro
                </button>
              )}
            </div>
          </div>

          {user.isAdmin && (
            <div className="bg-[#1A1410] border border-[#C9A84C]/30 rounded-lg p-6">
              <h2 className="text-xs font-medium text-[#C9A84C] uppercase tracking-widest mb-4">
                Admin
              </h2>
              <Link
                href="/admin"
                className="inline-flex items-center gap-2 text-sm text-[#C9A84C] hover:underline"
              >
                Go to Admin Portal →
              </Link>
            </div>
          )}

          <div className="bg-[#1A1410] border border-[#2C1810] rounded-lg p-6">
            <h2 className="text-xs font-medium text-[#8B7D6B] uppercase tracking-widest mb-4">
              Session
            </h2>
            <button
              onClick={signOut}
              className="text-sm text-red-400 hover:text-red-300 transition-colors"
            >
              Sign out of all devices
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}

function AppNav() {
  const { signOut } = useSession();

  return (
    <nav className="border-b border-[#2C1810] px-6 py-4 flex items-center justify-between">
      <a href="/" className="text-xl font-serif font-bold text-[#C9A84C]">
        Strata
      </a>
      <div className="flex items-center gap-6 text-sm">
        <Link
          href="/app/library"
          className="text-[#8B7D6B] hover:text-[#F5F0E8] transition-colors"
        >
          Library
        </Link>
        <Link
          href="/app/account"
          className="text-[#F5F0E8] hover:text-[#C9A84C] transition-colors"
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
