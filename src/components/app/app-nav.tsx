"use client";

import Link from "next/link";
import { useState, useEffect } from "react";
import { useSession } from "@/lib/session-context";
import { Flame } from "@/components/icons";

interface AppNavProps {
  active: "library" | "account" | "notes" | "highlights" | "chat";
}

export function AppNav({ active }: AppNavProps) {
  const { user, signOut } = useSession();
  const [menuOpen, setMenuOpen] = useState(false);
  const [streakDays, setStreakDays] = useState(0);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    async function fetchSummary() {
      try {
        const res = await fetch("/api/account/summary");
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled) setStreakDays(data.stats?.streakDays ?? 0);
      } catch {
        // Non-fatal — nav still works without streak
      }
    }
    fetchSummary();
    return () => { cancelled = true; };
  }, [user]);

  const linkClass = (name: AppNavProps["active"]) =>
    active === name
      ? "text-stone hover:text-amber transition-colors"
      : "text-stone-mid hover:text-stone transition-colors";

  return (
    <nav className="sticky top-0 z-40 border-b border-graphite bg-obsidian/80 backdrop-blur-md px-6 py-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link href="/" className="text-xl font-serif text-amber tracking-tight">
            Strata
          </Link>
          {streakDays > 0 && (
            <span className="flex items-center gap-1 text-xs text-amber/80" title={`${streakDays}-day streak`}>
              <Flame size={14} />
              {streakDays}
            </span>
          )}
        </div>

        {/* Desktop links */}
        <div className="hidden md:flex items-center gap-6 text-sm">
          <Link href="/app/library" className={linkClass("library")}>
            Library
          </Link>
          {user?.tier === "pro" && (
            <>
              <Link href="/app/chat" className={linkClass("chat")}>
                Chat
              </Link>
              <Link href="/app/notes" className={linkClass("notes")}>
                Notes
              </Link>
              <Link href="/app/highlights" className={linkClass("highlights")}>
                Highlights
              </Link>
            </>
          )}
          {user?.isAdmin && (
            <Link href="/admin/pipeline" className="text-amber hover:text-amber-light transition-colors">
              Admin
            </Link>
          )}
          <Link href="/app/account" className={linkClass("account")}>
            Account
          </Link>
          <button
            onClick={signOut}
            className="text-stone-mid hover:text-stone transition-colors"
          >
            Sign out
          </button>
        </div>

        {/* Mobile hamburger */}
        <button
          type="button"
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((prev) => !prev)}
          className="md:hidden flex flex-col gap-1.5 w-11 h-11 items-center justify-center text-stone-mid hover:text-stone transition-colors"
        >
          <span className={`block h-0.5 w-5 bg-current transition-all ${menuOpen ? "rotate-45 translate-y-2" : ""}`} />
          <span className={`block h-0.5 w-5 bg-current transition-all ${menuOpen ? "opacity-0" : ""}`} />
          <span className={`block h-0.5 w-5 bg-current transition-all ${menuOpen ? "-rotate-45 -translate-y-2" : ""}`} />
        </button>
      </div>

      {/* Mobile menu */}
      {menuOpen && (
        <div className="md:hidden mt-4 flex flex-col gap-4 text-sm border-t border-graphite pt-4">
          <Link href="/app/library" className={linkClass("library")} onClick={() => setMenuOpen(false)}>
            Library
          </Link>
          {user?.tier === "pro" && (
            <>
              <Link href="/app/chat" className={linkClass("chat")} onClick={() => setMenuOpen(false)}>
                Chat
              </Link>
              <Link href="/app/notes" className={linkClass("notes")} onClick={() => setMenuOpen(false)}>
                Notes
              </Link>
              <Link href="/app/highlights" className={linkClass("highlights")} onClick={() => setMenuOpen(false)}>
                Highlights
              </Link>
            </>
          )}
          {user?.isAdmin && (
            <Link href="/admin/pipeline" className="text-amber hover:text-amber-light transition-colors" onClick={() => setMenuOpen(false)}>
              Admin
            </Link>
          )}
          <Link href="/app/account" className={linkClass("account")} onClick={() => setMenuOpen(false)}>
            Account
          </Link>
          <button
            onClick={() => { setMenuOpen(false); signOut(); }}
            className="text-left text-stone-mid hover:text-stone transition-colors"
          >
            Sign out
          </button>
        </div>
      )}
    </nav>
  );
}