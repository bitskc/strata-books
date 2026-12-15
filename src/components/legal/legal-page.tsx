import Link from "next/link";
import type { ReactNode } from "react";

/** Contact address shown on legal pages. Set NEXT_PUBLIC_CONTACT_EMAIL. */
const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL;

export function ContactLine() {
  if (!CONTACT_EMAIL) return <>the contact address published on the Strata site</>;
  return (
    <a href={`mailto:${CONTACT_EMAIL}`} className="text-amber hover:underline">
      {CONTACT_EMAIL}
    </a>
  );
}

export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="mb-3 font-serif text-xl text-stone">{title}</h2>
      <div className="space-y-3 text-stone-mid leading-relaxed">{children}</div>
    </section>
  );
}

export function LegalPage({
  title,
  updated,
  children,
}: {
  title: string;
  updated: string;
  children: ReactNode;
}) {
  return (
    <main className="min-h-screen bg-obsidian px-6 py-16">
      <article className="mx-auto max-w-2xl">
        <Link href="/" className="font-serif text-2xl font-bold text-amber">
          Strata
        </Link>
        <h1 className="mt-10 font-serif text-4xl text-stone">{title}</h1>
        <p className="mt-2 text-sm text-stone-deep">Last updated {updated}</p>
        {children}
        <nav className="mt-16 flex gap-6 border-t border-graphite pt-6 text-sm text-stone-mid">
          <Link href="/privacy" className="hover:text-amber">Privacy</Link>
          <Link href="/terms" className="hover:text-amber">Terms</Link>
          <Link href="/" className="hover:text-amber">Home</Link>
        </nav>
      </article>
    </main>
  );
}
