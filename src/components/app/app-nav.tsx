"use client";

import Link from "next/link";
import { useState } from "react";
import { useSession } from "@/lib/session-context";

interface AppNavProps {
  active: "library" | "account" | "notes" | "highlights" | "chat";
}

export function AppNav({ active }: AppNavProps) {
  const { user, signOut } = useSession();
  const [menuOpen, setMenuOpen] = useState(false);

  const linkClass = (name: AppNavProps["active"]) =>
    active === name
      ? "text-[#EDE8E0] hover:text-[#D4933A] transition-colors"
      : "text-[#9E968C] hover:text-[#EDE8E0] transition-colors";

  return (
    <nav className="sticky top-0 z-40 border-b border-[#2F2B27] bg-[#111010]/80 backdrop-blur-md px-6 py-4">
      <div className="flex items-center justify-between">
        <Link href="/" className="text-xl font-serif text-[#D4933A] tracking-tight">
          Strata
        </Link>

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
            <Link href="/admin/pipeline" className="text-[#D4933A] hover:text-[#F0B86A] transition-colors">
              Admin
            </Link>
          )}
          <Link href="/app/account" className={linkClass("account")}>
            Account
          </Link>
          <button
            onClick={signOut}
            className="text-[#9E968C] hover:text-[#EDE8E0] transition-colors"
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
          className="md:hidden flex flex-col gap-1.5 w-11 h-11 items-center justify-center text-[#9E968C] hover:text-[#EDE8E0] transition-colors"
        >
          <span className={`block h-0.5 w-5 bg-current transition-all ${menuOpen ? "rotate-45 translate-y-2" : ""}`} />
          <span className={`block h-0.5 w-5 bg-current transition-all ${menuOpen ? "opacity-0" : ""}`} />
          <span className={`block h-0.5 w-5 bg-current transition-all ${menuOpen ? "-rotate-45 -translate-y-2" : ""}`} />
        </button>
      </div>

      {/* Mobile menu */}
      {menuOpen && (
        <div className="md:hidden mt-4 flex flex-col gap-4 text-sm border-t border-[#2F2B27] pt-4">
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
            <Link href="/admin/pipeline" className="text-[#D4933A] hover:text-[#F0B86A] transition-colors" onClick={() => setMenuOpen(false)}>
              Admin
            </Link>
          )}
          <Link href="/app/account" className={linkClass("account")} onClick={() => setMenuOpen(false)}>
            Account
          </Link>
          <button
            onClick={() => { setMenuOpen(false); signOut(); }}
            className="text-left text-[#9E968C] hover:text-[#EDE8E0] transition-colors"
          >
            Sign out
          </button>
        </div>
      )}
    </nav>
  );
}