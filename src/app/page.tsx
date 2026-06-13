"use client";

import Link from "next/link";
import { useState } from "react";
import { useSession } from "@/lib/session-context";

export default function Home() {
  const { user, loading } = useSession();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <main className="min-h-screen bg-[#111010] text-[#EDE8E0]">
      {/* Navigation */}
      <nav className="flex items-center justify-between px-6 md:px-8 py-6 border-b border-[#2F2B27]">
        <div className="flex items-center gap-2">
          <span className="text-2xl font-serif font-bold text-[#D4933A]">Strata</span>
        </div>
        <div className="hidden md:flex items-center gap-8 text-sm text-[#9E968C]">
          <a href="#features" className="hover:text-[#D4933A] transition-colors">Features</a>
          <a href="#books" className="hover:text-[#D4933A] transition-colors">Library</a>
          <a href="#pricing" className="hover:text-[#D4933A] transition-colors">Pricing</a>
        </div>
        <div className="flex items-center gap-4">
          {!loading && user ? (
            <Link
              href="/app/library"
              className="bg-[#D4933A] text-[#111010] text-sm font-semibold px-4 py-2 rounded hover:bg-[#F0B86A] transition-colors"
            >
              Go to App
            </Link>
          ) : (
            <>
              <Link
                href="/app/signin"
                className="hidden sm:inline text-sm text-[#9E968C] hover:text-[#EDE8E0] transition-colors"
              >
                Sign In
              </Link>
              <Link
                href="/app/signup"
                className="bg-[#D4933A] text-[#111010] text-sm font-semibold px-4 py-2 rounded hover:bg-[#F0B86A] transition-colors"
              >
                Start Free
              </Link>
            </>
          )}
          {/* Mobile hamburger */}
          <button
            type="button"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
            className="md:hidden flex flex-col gap-1.5 w-11 h-11 items-center justify-center text-[#9E968C] hover:text-[#EDE8E0] transition-colors"
          >
            <span className={`block h-0.5 w-5 bg-current transition-all ${menuOpen ? "rotate-45 translate-y-2" : ""}`} />
            <span className={`block h-0.5 w-5 bg-current transition-all ${menuOpen ? "opacity-0" : ""}`} />
            <span className={`block h-0.5 w-5 bg-current transition-all ${menuOpen ? "-rotate-45 -translate-y-2" : ""}`} />
          </button>
        </div>
      </nav>
      {/* Mobile menu */}
      {menuOpen && (
        <div className="md:hidden border-b border-[#2F2B27] px-6 py-4 flex flex-col gap-4 text-sm text-[#9E968C]">
          <a href="#features" onClick={() => setMenuOpen(false)} className="hover:text-[#D4933A] transition-colors">Features</a>
          <a href="#books" onClick={() => setMenuOpen(false)} className="hover:text-[#D4933A] transition-colors">Library</a>
          <a href="#pricing" onClick={() => setMenuOpen(false)} className="hover:text-[#D4933A] transition-colors">Pricing</a>
          {!loading && !user && (
            <Link href="/app/signin" onClick={() => setMenuOpen(false)} className="hover:text-[#EDE8E0] transition-colors">
              Sign In
            </Link>
          )}
        </div>
      )}

      {/* Hero */}
      <section className="flex flex-col items-center text-center px-6 pt-24 pb-20">
        <div className="inline-flex items-center gap-2 bg-[#2F2B27] text-[#D4933A] text-xs font-medium px-4 py-2 rounded-full mb-8">
          <span className="w-2 h-2 bg-[#D4933A] rounded-full animate-pulse"></span>
          Now featuring The Brothers Karamazov
        </div>
        <h1 className="text-4xl md:text-6xl font-serif leading-[1.1] max-w-4xl mb-6">
          The classics were written for everyone.{" "}
          <span className="text-[#D4933A]">Now they listen that way.</span>
        </h1>
        <p className="text-lg md:text-xl text-[#9E968C] max-w-2xl mb-10 leading-relaxed">
          Strata turns the world&apos;s greatest books into guided, immersive
          audio — with expert commentary, ambient atmospheres, and a Q&A that
          actually knows the book. Built for every kind of reader.
        </p>
        <div className="flex flex-col sm:flex-row gap-4">
          {!loading && user ? (
            <Link
              href="/app/library"
              className="bg-[#D4933A] text-[#111010] font-semibold px-8 py-4 rounded text-base hover:bg-[#F0B86A] transition-colors"
            >
              Continue Listening →
            </Link>
          ) : (
            <>
              <Link
                href="/app/signup"
                className="bg-[#D4933A] text-[#111010] font-semibold px-8 py-4 rounded text-base hover:bg-[#F0B86A] transition-colors"
              >
                Listen Free — No Credit Card
              </Link>
              <a
                href="#features"
                className="border border-[#2F2B27] text-[#EDE8E0] font-medium px-8 py-4 rounded text-base hover:border-[#D4933A] transition-colors"
              >
                See How It Works
              </a>
            </>
          )}
        </div>
      </section>

      {/* Feature Cards */}
      <section id="features" className="px-6 py-20 max-w-6xl mx-auto">
        <h2 className="text-3xl md:text-4xl font-serif font-bold text-center mb-4">
          More than an audiobook
        </h2>
        <p className="text-center text-[#9E968C] mb-16 max-w-xl mx-auto">
          Every feature is designed to help you actually finish — and understand — the great books.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {features.map((feature) => (
            <div
              key={feature.title}
              className="bg-[#1C1917] border border-[#2F2B27] rounded-lg p-6 hover:border-[#D4933A]/40 transition-colors"
            >
              <div className="text-3xl mb-4">{feature.icon}</div>
              <h3 className="text-lg font-semibold mb-2">{feature.title}</h3>
              <p className="text-[#9E968C] text-sm leading-relaxed">{feature.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* MVP Book Spotlight */}
      <section id="books" className="bg-[#1C1917] py-20 px-6">
        <div className="max-w-4xl mx-auto flex flex-col md:flex-row gap-12 items-center">
          <div className="flex-shrink-0">
            <div className="w-48 h-64 bg-[#2F2B27] border-2 border-[#D4933A]/40 rounded flex items-center justify-center">
              <div className="text-center p-4">
                <p className="text-[#D4933A] font-serif text-sm font-bold leading-tight">
                  The Brothers Karamazov
                </p>
                <p className="text-[#9E968C] text-xs mt-2">Fyodor Dostoevsky</p>
              </div>
            </div>
          </div>
          <div>
            <div className="text-[#D4933A] text-xs font-medium uppercase tracking-widest mb-3">
              Featured Book
            </div>
            <h2 className="text-3xl md:text-4xl font-serif font-bold mb-4">
              The Brothers Karamazov
            </h2>
            <p className="text-[#9E968C] leading-relaxed mb-6">
              Dostoevsky&apos;s towering masterpiece on faith, doubt, and the human
              soul — now guided chapter by chapter with expert commentary,
              character voice casting, and contextual atmospheres that put you
              inside 19th-century Russia.
            </p>
            <div className="flex flex-wrap gap-2 mb-8">
              {["960+ pages", "Multi-voice narration", "AI Commentary", "Sleep Mode", "Free preview"].map(
                (tag) => (
                  <span
                    key={tag}
                    className="bg-[#2F2B27] text-[#9E968C] text-xs px-3 py-1 rounded-full"
                  >
                    {tag}
                  </span>
                )
              )}
            </div>
            <Link
              href="/app/signup"
              className="bg-[#D4933A] text-[#111010] font-semibold px-6 py-3 rounded hover:bg-[#F0B86A] transition-colors inline-block"
            >
              Start Listening Free
            </Link>
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="py-20 px-6 max-w-5xl mx-auto">
        <h2 className="text-3xl md:text-4xl font-serif font-bold text-center mb-4">
          Simple pricing
        </h2>
        <p className="text-center text-[#9E968C] mb-16">
          Start free. Upgrade when you&apos;re hooked.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {plans.map((plan) => (
            <div
              key={plan.name}
              className={`rounded-lg p-8 ${
                plan.featured
                  ? "bg-[#D4933A] text-[#111010]"
                  : "bg-[#1C1917] border border-[#2F2B27] text-[#EDE8E0]"
              }`}
            >
              <div className="text-sm font-medium mb-2 opacity-70">{plan.name}</div>
              <div className="text-4xl font-bold mb-1">{plan.price}</div>
              <div className={`text-sm mb-6 ${plan.featured ? "text-[#2F2B27]" : "text-[#9E968C]"}`}>
                {plan.period}
              </div>
              <ul className="space-y-3 mb-8">
                {plan.features.map((f) => (
                  <li key={f} className="text-sm flex items-start gap-2">
                    <span className={plan.featured ? "text-[#2F2B27]" : "text-[#D4933A]"}>✓</span>
                    {f}
                  </li>
                ))}
              </ul>
              <Link
                href="/app/signup"
                className={`w-full py-3 rounded font-semibold text-sm transition-colors block text-center ${
                  plan.featured
                    ? "bg-[#111010] text-[#D4933A] hover:bg-[#1C1917]"
                    : "border border-[#2F2B27] text-[#EDE8E0] hover:border-[#D4933A]"
                }`}
              >
                {plan.cta}
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#2F2B27] py-10 px-6 text-center text-[#9E968C] text-sm">
        <p className="font-serif text-[#D4933A] text-lg font-bold mb-4">Strata</p>
        <p>© 2026 Strata. Bringing the classics to life.</p>
      </footer>
    </main>
  );
}

const features = [
  {
    icon: "🎙️",
    title: "Guided Narration",
    description:
      "AI narration with embedded expert commentary every few minutes — so you always know what's happening and why it matters.",
  },
  {
    icon: "🌫️",
    title: "Ambient Atmospheres",
    description:
      "Contextual soundscapes generated for each scene. Hear the monastery bells, feel the tension in the courtroom.",
  },
  {
    icon: "🎭",
    title: "Multi-Voice Characters",
    description:
      "Each character gets their own distinct AI voice, making dialogue scenes vivid and easy to follow.",
  },
  {
    icon: "💬",
    title: "AI Book Chat",
    description:
      "Ask anything about the book and get answers grounded in the actual text — not hallucinations.",
  },
  {
    icon: "🌙",
    title: "Sleep Mode",
    description:
      "Slowed narration, extended pauses, and a sleep timer. Wake up where you actually fell asleep.",
  },
  {
    icon: "📖",
    title: "Dynamic Abridgment",
    description:
      "Choose your depth: Full, Standard, Essentials, or Highlights Only. Go deep or get the core ideas.",
  },
];

const plans = [
  {
    name: "Free",
    price: "$0",
    period: "forever",
    featured: false,
    cta: "Get started",
    features: [
      "First 3 episodes of any book",
      "Standard narration",
      "Basic commentary",
      "1 active book",
    ],
  },
  {
    name: "Pro",
    price: "$9",
    period: "per month",
    featured: true,
    cta: "Start free trial",
    features: [
      "Full library access",
      "All atmospheres & modes",
      "AI Book Chat",
      "Notes & highlights",
      "Voice selection",
      "Book requests",
    ],
  },
  {
    name: "Annual",
    price: "$79",
    period: "per year — save 27%",
    featured: false,
    cta: "Get annual",
    features: [
      "Everything in Pro",
      "Priority book requests",
      "Early access to new titles",
      "Offline downloads",
    ],
  },
];
