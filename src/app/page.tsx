"use client";

import Link from "next/link";
import { Mic, Lightbulb, Waves, Masks, Chat, Moon, BookOpen, Check, ArrowRight } from "@/components/icons";
import { useState } from "react";
import { useSession } from "@/lib/session-context";
import WaitlistForm from "@/components/ui/waitlist-form";
import { LandingSamplePlayer } from "@/components/landing/sample-player";

export default function Home() {
  const { user, loading } = useSession();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <main className="min-h-screen bg-obsidian text-stone">
      {/* Navigation */}
      <nav className="sticky top-0 z-50 border-b border-graphite/80 bg-obsidian/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4 md:px-8">
          <div className="flex items-center gap-2">
            <span className="font-serif text-2xl font-bold text-amber">Strata</span>
          </div>
          <div className="hidden items-center gap-8 text-sm text-stone-mid md:flex">
            <a href="#layers" className="transition-colors hover:text-amber">How it works</a>
            <a href="#features" className="transition-colors hover:text-amber">Features</a>
            <a href="#books" className="transition-colors hover:text-amber">Library</a>
            <a href="#pricing" className="transition-colors hover:text-amber">Pricing</a>
          </div>
          <div className="flex items-center gap-4">
            {!loading && user ? (
              <Link
                href="/app/library"
                className="rounded-xl bg-amber px-4 py-2 text-sm font-semibold text-obsidian transition-colors hover:bg-amber-light"
              >
                Go to App
              </Link>
            ) : (
              <>
                <Link
                  href="/app/signin"
                  className="hidden text-sm text-stone-mid transition-colors hover:text-stone sm:inline"
                >
                  Sign In
                </Link>
                <a
                  href="#waitlist"
                  className="rounded-xl bg-amber px-4 py-2 text-sm font-semibold text-obsidian transition-colors hover:bg-amber-light"
                >
                  Join Waitlist
                </a>
              </>
            )}
            {/* Mobile hamburger */}
            <button
              type="button"
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((v) => !v)}
              className="flex h-11 w-11 flex-col items-center justify-center gap-1.5 text-stone-mid transition-colors hover:text-stone md:hidden"
            >
              <span className={`block h-0.5 w-5 bg-current transition-all ${menuOpen ? "translate-y-2 rotate-45" : ""}`} />
              <span className={`block h-0.5 w-5 bg-current transition-all ${menuOpen ? "opacity-0" : ""}`} />
              <span className={`block h-0.5 w-5 bg-current transition-all ${menuOpen ? "-translate-y-2 -rotate-45" : ""}`} />
            </button>
          </div>
        </div>
        {/* Mobile menu */}
        {menuOpen && (
          <div className="flex flex-col gap-4 border-t border-graphite px-6 py-4 text-sm text-stone-mid md:hidden">
            <a href="#layers" onClick={() => setMenuOpen(false)} className="transition-colors hover:text-amber">How it works</a>
            <a href="#features" onClick={() => setMenuOpen(false)} className="transition-colors hover:text-amber">Features</a>
            <a href="#books" onClick={() => setMenuOpen(false)} className="transition-colors hover:text-amber">Library</a>
            <a href="#pricing" onClick={() => setMenuOpen(false)} className="transition-colors hover:text-amber">Pricing</a>
            {!loading && !user && (
              <Link href="/app/signin" onClick={() => setMenuOpen(false)} className="transition-colors hover:text-stone">
                Sign In
              </Link>
            )}
          </div>
        )}
      </nav>

      {/* Hero */}
      <section className="relative overflow-hidden px-6 pb-24 pt-24">
        {/* Layered ambient glow */}
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute left-1/2 top-0 h-72 w-[42rem] -translate-x-1/2 rounded-full bg-amber/10 blur-[120px]" />
          <div className="absolute left-1/2 top-40 h-72 w-[36rem] -translate-x-1/2 rounded-full bg-sage/10 blur-[120px]" />
        </div>

        <div className="relative mx-auto flex max-w-4xl flex-col items-center text-center">
          <div className="mb-8 inline-flex items-center gap-2 rounded-full border border-graphite bg-obsidian-surface px-4 py-2 text-xs font-medium text-amber">
            <span className="h-2 w-2 animate-pulse rounded-full bg-amber" />
            Now featuring The Brothers Karamazov
          </div>
          <h1 className="mb-6 max-w-4xl text-4xl leading-[1.1] md:text-6xl">
            The classics were written for everyone.{" "}
            <span className="text-amber">Now they listen that way.</span>
          </h1>
          <p className="mb-10 max-w-2xl text-lg leading-relaxed text-stone-mid md:text-xl">
            Strata turns the world&apos;s greatest books into guided, immersive
            audio — layering expert commentary, ambient atmospheres, and a Q&amp;A
            that actually knows the book. Built for every kind of reader.
          </p>
          <div className="flex flex-col gap-4 sm:flex-row">
            {!loading && user ? (
              <Link
                href="/app/library"
                className="rounded-xl bg-amber px-8 py-4 text-base font-semibold text-obsidian transition-colors hover:bg-amber-light"
              >
                Continue Listening <ArrowRight size={18} className="ml-1 inline-block align-[-3px]" />
              </Link>
            ) : (
              <>
                <Link
                  href="/app/signup"
                  className="rounded-xl bg-amber px-8 py-4 text-base font-semibold text-obsidian transition-colors hover:bg-amber-light"
                >
                  Listen Free — No Credit Card
                </Link>
                <a
                  href="#waitlist"
                  className="rounded-xl border border-graphite px-8 py-4 text-base font-medium text-stone transition-colors hover:border-amber"
                >
                  Get Early Access
                </a>
              </>
            )}
          </div>
          <p className="mt-5 text-sm text-stone-deep">
            Be among the first to rediscover the great books.
          </p>

          <LandingSamplePlayer />
        </div>
      </section>

      {/* The Layers — concept-driven section */}
      <section id="layers" className="border-y border-graphite bg-obsidian-surface px-6 py-24">
        <div className="mx-auto max-w-5xl">
          <div className="mx-auto mb-16 max-w-2xl text-center">
            <div className="mb-3 text-xs font-medium uppercase tracking-widest text-sage">
              How it works
            </div>
            <h2 className="mb-4 text-3xl font-bold md:text-4xl">One story, in layers</h2>
            <p className="text-stone-mid">
              A great book isn&apos;t just words on a page. Strata rebuilds it in
              strata — each layer adding depth you can hear.
            </p>
          </div>

          <div className="flex flex-col gap-4">
            {layers.map((layer, i) => (
              <div
                key={layer.title}
                className="group flex items-start gap-5 rounded-xl border border-graphite bg-obsidian p-6 transition-all hover:border-amber/40"
                style={{ marginLeft: `${i * 1.5}rem` }}
              >
                <div
                  className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl text-amber"
                  style={{ backgroundColor: layer.tint }}
                >
                  <layer.icon size={22} />
                </div>
                <div className="min-w-0">
                  <div className="mb-1 flex items-center gap-3">
                    <span className="font-serif text-sm text-stone-deep">
                      0{i + 1}
                    </span>
                    <h3 className="text-lg font-semibold text-stone">{layer.title}</h3>
                  </div>
                  <p className="text-sm leading-relaxed text-stone-mid">
                    {layer.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Feature Cards */}
      <section id="features" className="mx-auto max-w-6xl px-6 py-24">
        <div className="mx-auto mb-16 max-w-xl text-center">
          <h2 className="mb-4 text-3xl font-bold md:text-4xl">More than an audiobook</h2>
          <p className="text-stone-mid">
            Every feature is designed to help you actually finish — and understand
            — the great books.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {features.map((feature) => (
            <div
              key={feature.title}
              className="rounded-xl border border-graphite bg-obsidian-surface p-6 transition-colors hover:border-amber/40"
            >
              <div className="mb-4 text-amber"><feature.icon size={26} /></div>
              <h3 className="mb-2 text-lg font-semibold">{feature.title}</h3>
              <p className="text-sm leading-relaxed text-stone-mid">
                {feature.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* MVP Book Spotlight */}
      <section id="books" className="border-y border-graphite bg-obsidian-surface px-6 py-24">
        <div className="mx-auto flex max-w-4xl flex-col items-center gap-12 md:flex-row">
          <div className="flex-shrink-0">
            <div className="flex h-64 w-48 items-center justify-center rounded-xl border-2 border-amber/40 bg-obsidian-raised">
              <div className="p-4 text-center">
                <p className="font-serif text-sm font-bold leading-tight text-amber">
                  The Brothers Karamazov
                </p>
                <p className="mt-2 text-xs text-stone-mid">Fyodor Dostoevsky</p>
              </div>
            </div>
          </div>
          <div>
            <div className="mb-3 text-xs font-medium uppercase tracking-widest text-amber">
              Featured Book
            </div>
            <h2 className="mb-4 text-3xl font-bold md:text-4xl">
              The Brothers Karamazov
            </h2>
            <p className="mb-6 leading-relaxed text-stone-mid">
              Dostoevsky&apos;s towering masterpiece on faith, doubt, and the human
              soul — now guided chapter by chapter with expert commentary, character
              voice casting, and contextual atmospheres that put you inside
              19th-century Russia.
            </p>
            <div className="mb-8 flex flex-wrap gap-2">
              {["960+ pages", "Multi-voice narration", "AI Commentary", "Sleep Mode", "Free preview"].map(
                (tag) => (
                  <span
                    key={tag}
                    className="rounded-full bg-obsidian-raised px-3 py-1 text-xs text-stone-mid"
                  >
                    {tag}
                  </span>
                )
              )}
            </div>
            <Link
              href="/app/signup"
              className="inline-block rounded-xl bg-amber px-6 py-3 font-semibold text-obsidian transition-colors hover:bg-amber-light"
            >
              Start Listening Free
            </Link>
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="mx-auto max-w-5xl px-6 py-24">
        <div className="mb-16 text-center">
          <h2 className="mb-4 text-3xl font-bold md:text-4xl">Simple pricing</h2>
          <p className="text-stone-mid">Start free. Upgrade when you&apos;re hooked.</p>
        </div>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {plans.map((plan) => (
            <div
              key={plan.name}
              className={`rounded-xl p-8 ${
                plan.featured
                  ? "bg-amber text-obsidian"
                  : "border border-graphite bg-obsidian-surface text-stone"
              }`}
            >
              <div className="mb-2 text-sm font-medium opacity-70">{plan.name}</div>
              <div className="mb-1 text-4xl font-bold">{plan.price}</div>
              <div className={`mb-6 text-sm ${plan.featured ? "text-obsidian/70" : "text-stone-mid"}`}>
                {plan.period}
              </div>
              <ul className="mb-8 space-y-3">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-2 text-sm">
                    <Check size={16} className={`mt-0.5 flex-shrink-0 ${plan.featured ? "text-obsidian" : "text-amber"}`} />
                    {f}
                  </li>
                ))}
              </ul>
              <Link
                href="/app/signup"
                className={`block w-full rounded-xl py-3 text-center text-sm font-semibold transition-colors ${
                  plan.featured
                    ? "bg-obsidian text-amber hover:bg-obsidian-surface"
                    : "border border-graphite text-stone hover:border-amber"
                }`}
              >
                {plan.cta}
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* Waitlist */}
      <section id="waitlist" className="px-6 py-24">
        <div className="relative mx-auto max-w-3xl overflow-hidden rounded-2xl border border-graphite bg-obsidian-surface p-8 text-center md:p-12">
          <div aria-hidden className="pointer-events-none absolute inset-0">
            <div className="absolute left-1/2 top-0 h-40 w-96 -translate-x-1/2 rounded-full bg-amber/10 blur-[100px]" />
          </div>
          <div className="relative">
            <div className="mb-3 text-xs font-medium uppercase tracking-widest text-sage">
              Early access
            </div>
            <h2 className="mb-4 text-3xl font-bold md:text-4xl">
              Be first to the next great book
            </h2>
            <p className="mx-auto mb-8 max-w-xl text-stone-mid">
              We&apos;re adding new guided classics every month. Join the waitlist
              to get early access to new titles, voices, and features before anyone
              else.
            </p>
            <WaitlistForm className="mx-auto max-w-md" />
            <p className="mt-4 text-xs text-stone-deep">
              No spam. Unsubscribe anytime.
            </p>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-graphite px-6 py-10 text-center text-sm text-stone-mid">
        <p className="mb-4 font-serif text-lg font-bold text-amber">Strata</p>
        <div className="mb-4 flex flex-wrap items-center justify-center gap-6 text-stone-mid">
          <a href="#layers" className="transition-colors hover:text-amber">How it works</a>
          <a href="#features" className="transition-colors hover:text-amber">Features</a>
          <a href="#pricing" className="transition-colors hover:text-amber">Pricing</a>
          <a href="#waitlist" className="transition-colors hover:text-amber">Waitlist</a>
          <Link href="/privacy" className="transition-colors hover:text-amber">Privacy</Link>
          <Link href="/terms" className="transition-colors hover:text-amber">Terms</Link>
        </div>
        <p className="text-stone-deep">© 2026 Strata. Bringing the classics to life.</p>
      </footer>
    </main>
  );
}

const layers = [
  {
    icon: Mic,
    tint: "#D4933A1A",
    title: "Narration",
    description:
      "A clear, expressive read with distinct AI voices cast for each character — so dialogue is vivid and easy to follow.",
  },
  {
    icon: Lightbulb,
    tint: "#B87A2A1A",
    title: "Commentary",
    description:
      "Expert insight woven in every few minutes — context, themes, and history — so you always know what's happening and why it matters.",
  },
  {
    icon: Waves,
    tint: "#7A9E8A1A",
    title: "Atmosphere",
    description:
      "Contextual soundscapes generated per scene. Hear the monastery bells, feel the tension fill the courtroom.",
  },
];

const features = [
  {
    icon: Mic,
    title: "Guided Narration",
    description:
      "AI narration with embedded expert commentary every few minutes — so you always know what's happening and why it matters.",
  },
  {
    icon: Waves,
    title: "Ambient Atmospheres",
    description:
      "Contextual soundscapes generated for each scene. Hear the monastery bells, feel the tension in the courtroom.",
  },
  {
    icon: Masks,
    title: "Multi-Voice Characters",
    description:
      "Each character gets their own distinct AI voice, making dialogue scenes vivid and easy to follow.",
  },
  {
    icon: Chat,
    title: "AI Book Chat",
    description:
      "Ask anything about the book and get answers grounded in the actual text — not hallucinations.",
  },
  {
    icon: Moon,
    title: "Sleep Mode",
    description:
      "Slowed narration, extended pauses, and a sleep timer. Wake up where you actually fell asleep.",
  },
  {
    icon: BookOpen,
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
    price: "$5.99",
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
    price: "$39.99",
    period: "per year — save 44%",
    featured: false,
    cta: "Get annual",
    features: [
      "Everything in Pro",
      "Priority book requests",
      "Early access to new titles",
    ],
  },
];
