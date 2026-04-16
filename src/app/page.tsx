"use client";

import Link from "next/link";
import { useState } from "react";
import { useSession } from "@/lib/session-context";

export default function Home() {
  const { user, loading } = useSession();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <main className="min-h-screen bg-[#0F0B08] text-[#F5F0E8]">
      {/* Navigation */}
      <nav className="flex items-center justify-between px-6 md:px-8 py-6 border-b border-[#2C1810]">
        <div className="flex items-center gap-2">
          <span className="text-2xl font-serif font-bold text-[#C9A84C]">Strata</span>
        </div>
        <div className="hidden md:flex items-center gap-8 text-sm text-[#8B7D6B]">
          <a href="#features" className="hover:text-[#C9A84C] transition-colors">Features</a>
          <a href="#books" className="hover:text-[#C9A84C] transition-colors">Library</a>
          <a href="#pricing" className="hover:text-[#C9A84C] transition-colors">Pricing</a>
        </div>
        <div className="flex items-center gap-4">
          {!loading && user ? (
            <Link
              href="/app/library"
              className="bg-[#C9A84C] text-[#0F0B08] text-sm font-semibold px-4 py-2 rounded hover:bg-[#A88B3A] transition-colors"
            >
              Go to App
            </Link>
          ) : (
            <>
              <Link
                href="/app/signin"
                className="hidden sm:inline text-sm text-[#8B7D6B] hover:text-[#F5F0E8] transition-colors"
              >
                Sign In
              </Link>
              <Link
                href="/app/signup"
                className="bg-[#C9A84C] text-[#0F0B08] text-sm font-semibold px-4 py-2 rounded hover:bg-[#A88B3A] transition-colors"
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
            className="md:hidden flex flex-col gap-1.5 w-8 h-8 items-center justify-center text-[#8B7D6B] hover:text-[#F5F0E8] transition-colors"
          >
            <span className={`block h-0.5 w-5 bg-current transition-all ${menuOpen ? "rotate-45 translate-y-2" : ""}`} />
            <span className={`block h-0.5 w-5 bg-current transition-all ${menuOpen ? "opacity-0" : ""}`} />
            <span className={`block h-0.5 w-5 bg-current transition-all ${menuOpen ? "-rotate-45 -translate-y-2" : ""}`} />
          </button>
        </div>
      </nav>
      {/* Mobile menu */}
      {menuOpen && (
        <div className="md:hidden border-b border-[#2C1810] px-6 py-4 flex flex-col gap-4 text-sm text-[#8B7D6B]">
          <a href="#features" onClick={() => setMenuOpen(false)} className="hover:text-[#C9A84C] transition-colors">Features</a>
          <a href="#books" onClick={() => setMenuOpen(false)} className="hover:text-[#C9A84C] transition-colors">Library</a>
          <a href="#pricing" onClick={() => setMenuOpen(false)} className="hover:text-[#C9A84C] transition-colors">Pricing</a>
          {!loading && !user && (
            <Link href="/app/signin" onClick={() => setMenuOpen(false)} className="hover:text-[#F5F0E8] transition-colors">
              Sign In
            </Link>
          )}
        </div>
      )}

      {/* Hero */}
      <section className="flex flex-col items-center text-center px-6 pt-24 pb-20">
        <div className="inline-flex items-center gap-2 bg-[#2C1810] text-[#C9A84C] text-xs font-medium px-4 py-2 rounded-full mb-8">
          <span className="w-2 h-2 bg-[#C9A84C] rounded-full animate-pulse"></span>
          Now featuring The Brothers Karamazov
        </div>
        <h1 className="text-5xl md:text-7xl font-serif font-bold leading-tight max-w-4xl mb-6">
          The classics,{" "}
          <span className="text-[#C9A84C]">finally made</span>{" "}
          listenable.
        </h1>
        <p className="text-lg md:text-xl text-[#8B7D6B] max-w-2xl mb-10 leading-relaxed">
          Strata turns the world&apos;s greatest public domain books into guided,
          immersive audio experiences — with AI commentary, ambient atmospheres,
          and a Q&A that actually knows the book.
        </p>
        <div className="flex flex-col sm:flex-row gap-4">
          {!loading && user ? (
            <Link
              href="/app/library"
              className="bg-[#C9A84C] text-[#0F0B08] font-semibold px-8 py-4 rounded text-base hover:bg-[#A88B3A] transition-colors"
            >
              Continue Listening →
            </Link>
          ) : (
            <>
              <Link
                href="/app/signup"
                className="bg-[#C9A84C] text-[#0F0B08] font-semibold px-8 py-4 rounded text-base hover:bg-[#A88B3A] transition-colors"
              >
                Listen Free — No Credit Card
              </Link>
              <a
                href="#features"
                className="border border-[#2C1810] text-[#F5F0E8] font-medium px-8 py-4 rounded text-base hover:border-[#C9A84C] transition-colors"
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
        <p className="text-center text-[#8B7D6B] mb-16 max-w-xl mx-auto">
          Every feature is designed to help you actually finish — and understand — the great books.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {features.map((feature) => (
            <div
              key={feature.title}
              className="bg-[#1A1410] border border-[#2C1810] rounded-lg p-6 hover:border-[#C9A84C]/40 transition-colors"
            >
              <div className="text-3xl mb-4">{feature.icon}</div>
              <h3 className="text-lg font-semibold mb-2">{feature.title}</h3>
              <p className="text-[#8B7D6B] text-sm leading-relaxed">{feature.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* MVP Book Spotlight */}
      <section id="books" className="bg-[#1A1410] py-20 px-6">
        <div className="max-w-4xl mx-auto flex flex-col md:flex-row gap-12 items-center">
          <div className="flex-shrink-0">
            <div className="w-48 h-64 bg-[#2C1810] border-2 border-[#C9A84C]/40 rounded flex items-center justify-center">
              <div className="text-center p-4">
                <p className="text-[#C9A84C] font-serif text-sm font-bold leading-tight">
                  The Brothers Karamazov
                </p>
                <p className="text-[#8B7D6B] text-xs mt-2">Fyodor Dostoevsky</p>
              </div>
            </div>
          </div>
          <div>
            <div className="text-[#C9A84C] text-xs font-medium uppercase tracking-widest mb-3">
              Featured Book
            </div>
            <h2 className="text-3xl md:text-4xl font-serif font-bold mb-4">
              The Brothers Karamazov
            </h2>
            <p className="text-[#8B7D6B] leading-relaxed mb-6">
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
                    className="bg-[#2C1810] text-[#8B7D6B] text-xs px-3 py-1 rounded-full"
                  >
                    {tag}
                  </span>
                )
              )}
            </div>
            <Link
              href="/app/signup"
              className="bg-[#C9A84C] text-[#0F0B08] font-semibold px-6 py-3 rounded hover:bg-[#A88B3A] transition-colors inline-block"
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
        <p className="text-center text-[#8B7D6B] mb-16">
          Start free. Upgrade when you&apos;re hooked.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {plans.map((plan) => (
            <div
              key={plan.name}
              className={`rounded-lg p-8 ${
                plan.featured
                  ? "bg-[#C9A84C] text-[#0F0B08]"
                  : "bg-[#1A1410] border border-[#2C1810] text-[#F5F0E8]"
              }`}
            >
              <div className="text-sm font-medium mb-2 opacity-70">{plan.name}</div>
              <div className="text-4xl font-bold mb-1">{plan.price}</div>
              <div className={`text-sm mb-6 ${plan.featured ? "text-[#2C1810]" : "text-[#8B7D6B]"}`}>
                {plan.period}
              </div>
              <ul className="space-y-3 mb-8">
                {plan.features.map((f) => (
                  <li key={f} className="text-sm flex items-start gap-2">
                    <span className={plan.featured ? "text-[#2C1810]" : "text-[#C9A84C]"}>✓</span>
                    {f}
                  </li>
                ))}
              </ul>
              <Link
                href="/app/signup"
                className={`w-full py-3 rounded font-semibold text-sm transition-colors block text-center ${
                  plan.featured
                    ? "bg-[#0F0B08] text-[#C9A84C] hover:bg-[#1A1410]"
                    : "border border-[#2C1810] text-[#F5F0E8] hover:border-[#C9A84C]"
                }`}
              >
                {plan.cta}
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#2C1810] py-10 px-6 text-center text-[#8B7D6B] text-sm">
        <p className="font-serif text-[#C9A84C] text-lg font-bold mb-4">Strata</p>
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
