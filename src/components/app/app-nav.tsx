"use client";

import Link from "next/link";
import { useSession } from "@/lib/session-context";

interface AppNavProps {
  active: "library" | "account" | "notes" | "highlights" | "chat";
}

export function AppNav({ active }: AppNavProps) {
  const { user, signOut } = useSession();

  const linkClass = (name: AppNavProps["active"]) =>
    active === name
      ? "text-[#F5F0E8] hover:text-[#C9A84C] transition-colors"
      : "text-[#8B7D6B] hover:text-[#F5F0E8] transition-colors";

  return (
    <nav className="border-b border-[#2C1810] px-6 py-4 flex items-center justify-between">
      <Link href="/" className="text-xl font-serif font-bold text-[#C9A84C]">
        Strata
      </Link>
      <div className="flex items-center gap-6 text-sm">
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
        <Link href="/app/account" className={linkClass("account")}>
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