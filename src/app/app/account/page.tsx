"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/lib/session-context";
import Link from "next/link";
import { Flame, ArrowRight } from "@/components/icons";
import { formatTime } from "@/lib/format";
import { AppNav } from "@/components/app/app-nav";
import {
  DEFAULT_PREFERRED_VOICE,
  VOICE_OPTIONS,
  type PreferredVoice,
} from "@/lib/voice-options";

interface Badge {
  id: string;
  label: string;
  description: string;
  icon: string;
  earned: boolean;
}

interface AccountSummary {
  profile: {
    email: string;
    name: string | null;
    preferredVoice: PreferredVoice;
    tier: "free" | "pro";
    isAdmin: boolean;
    streakDays: number;
    lastActiveDate: string | null;
    createdAt: string;
  };
  stats: {
    libraryCount: number;
    completedEpisodes: number;
    inProgressEpisodes: number;
    notesCount: number;
    streakDays: number;
  };
  badges: Badge[];
  listeningNow: {
    bookTitle: string;
    episodeTitle: string;
    episodeNumber: number;
    updatedAt: string;
    positionSeconds: number;
  } | null;
}

export default function AccountPage() {
  const { user, loading, signOut, refresh } = useSession();
  const router = useRouter();
  const [summary, setSummary] = useState<AccountSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState("");
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutMessage, setCheckoutMessage] = useState("");
  const [voiceSaving, setVoiceSaving] = useState(false);
  const [voiceMessage, setVoiceMessage] = useState("");
  const [roleUpdateLoading, setRoleUpdateLoading] = useState(false);
  const [roleUpdateMessage, setRoleUpdateMessage] = useState("");

  const isDevEnv = process.env.NODE_ENV !== "production";

  async function fetchSummary() {
    setSummaryLoading(true);
    setSummaryError("");

    try {
      const res = await fetch("/api/account/summary");
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to load account summary");
      }

      setSummary(data);
    } catch (error) {
      setSummaryError(
        error instanceof Error ? error.message : "Failed to load account summary"
      );
    } finally {
      setSummaryLoading(false);
    }
  }

  async function updateDevRole(nextTier: "free" | "pro", nextIsAdmin: boolean) {
    setRoleUpdateLoading(true);
    setRoleUpdateMessage("");

    try {
      const res = await fetch("/api/account/dev-role", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tier: nextTier, isAdmin: nextIsAdmin }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to update role");
      }

      setRoleUpdateMessage(
        `Updated to ${nextTier.toUpperCase()}${nextIsAdmin ? " + admin" : ""}`
      );

      // Keep the session context and summary cards in sync with updated metadata.
      await refresh();
      await fetchSummary();
    } catch (error) {
      setRoleUpdateMessage(
        error instanceof Error ? error.message : "Failed to update role"
      );
    } finally {
      setRoleUpdateLoading(false);
    }
  }

  async function startCheckout() {
    setCheckoutLoading(true);
    setCheckoutMessage("");

    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Unable to start checkout");
      }

      if (!data.checkoutUrl || typeof data.checkoutUrl !== "string") {
        throw new Error("Checkout URL missing from response");
      }

      window.location.href = data.checkoutUrl;
    } catch (error) {
      setCheckoutMessage(
        error instanceof Error ? error.message : "Unable to start checkout"
      );
    } finally {
      setCheckoutLoading(false);
    }
  }

  async function updatePreferredVoice(preferredVoice: PreferredVoice) {
    setVoiceSaving(true);
    setVoiceMessage("");

    try {
      const res = await fetch("/api/account/voice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preferredVoice }),
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to update voice");
      }

      await refresh();
      await fetchSummary();
      setVoiceMessage("Voice preference saved.");
    } catch (error) {
      setVoiceMessage(
        error instanceof Error ? error.message : "Failed to update voice"
      );
    } finally {
      setVoiceSaving(false);
    }
  }

  useEffect(() => {
    if (!loading && !user) {
      router.push("/app/signin");
    }
  }, [user, loading, router]);

  useEffect(() => {
    if (!user) return;

    fetchSummary().catch(() => {
      // fetchSummary already sets error state.
    });
  }, [user]);

  if (loading) {
    return (
      <div className="min-h-screen bg-obsidian flex items-center justify-center">
        <div className="text-stone-mid text-sm animate-pulse">Loading…</div>
      </div>
    );
  }

  if (!user) return null;

  const tier = summary?.profile.tier ?? user.tier;
  const isAdmin = summary?.profile.isAdmin ?? user.isAdmin;
  const email = summary?.profile.email ?? user.email;
  const preferredVoice =
    summary?.profile.preferredVoice ?? user.preferredVoice ?? DEFAULT_PREFERRED_VOICE;

  return (
    <div className="min-h-screen bg-obsidian text-stone">
      <AppNav active="account" />
      <main className="max-w-2xl mx-auto px-6 py-12">
        <h1 className="text-3xl font-serif font-bold text-stone mb-8">
          Your Account
        </h1>

        {summaryError && (
          <div className="mb-6 bg-red-400/10 border border-red-400/20 rounded-lg px-4 py-3 text-sm text-red-300">
            {summaryError}
          </div>
        )}

        <div className="space-y-4">
          <div className="bg-obsidian-surface border border-graphite rounded-lg p-6">
            <h2 className="text-xs font-medium text-stone-mid uppercase tracking-widest mb-4">
              Profile
            </h2>
            <div className="space-y-3">
              {summary?.profile.name && (
                <div className="flex justify-between items-center">
                  <span className="text-sm text-stone-mid">Name</span>
                  <span className="text-sm text-stone">{summary.profile.name}</span>
                </div>
              )}
              <div className="flex justify-between items-center">
                <span className="text-sm text-stone-mid">Email</span>
                <span className="text-sm text-stone">{email}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-stone-mid">Member since</span>
                <span className="text-sm text-stone">
                  {summary?.profile.createdAt
                    ? new Date(summary.profile.createdAt).toLocaleDateString()
                    : summaryLoading
                    ? "Loading…"
                    : "Unknown"}
                </span>
              </div>
            </div>
          </div>

          <div className="bg-obsidian-surface border border-graphite rounded-lg p-6">
            <h2 className="text-xs font-medium text-stone-mid uppercase tracking-widest mb-4">
              Subscription
            </h2>
            <div className="flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className={`text-sm font-semibold ${
                      tier === "pro"
                        ? "text-amber"
                        : "text-stone"
                    }`}
                  >
                    {tier === "pro" ? "Pro" : "Free"}
                  </span>
                  {tier === "pro" && (
                    <span className="bg-amber/20 text-amber text-xs px-2 py-0.5 rounded-full">
                      Active
                    </span>
                  )}
                </div>
                <p className="text-xs text-stone-mid mt-1">
                  {tier === "pro"
                    ? "Full library, all features, no limits."
                    : "Access to free episodes. Upgrade for the full experience."}
                </p>
              </div>
              {tier === "free" && (
                <button
                  type="button"
                  onClick={() => {
                    void startCheckout();
                  }}
                  disabled={checkoutLoading}
                  className="bg-amber text-obsidian text-sm font-semibold px-4 py-2 rounded hover:bg-amber-light transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {checkoutLoading ? "Opening checkout..." : "Upgrade to Pro"}
                </button>
              )}
            </div>
            {tier === "free" && checkoutMessage && (
              <p className="text-xs text-stone-mid mt-3">{checkoutMessage}</p>
            )}
          </div>

          <div className="bg-obsidian-surface border border-graphite rounded-lg p-6">
            <h2 className="text-xs font-medium text-stone-mid uppercase tracking-widest mb-4">
              Voice
            </h2>
            <p className="text-xs text-stone-mid mb-4">
              Choose your preferred narration voice for upcoming personalized audio features.
            </p>
            <div className="space-y-2">
              {VOICE_OPTIONS.map((voice) => {
                const active = preferredVoice === voice.key;
                return (
                  <button
                    key={voice.key}
                    type="button"
                    disabled={voiceSaving}
                    onClick={() => {
                      void updatePreferredVoice(voice.key);
                    }}
                    className={`w-full text-left rounded-md border px-4 py-3 transition-colors disabled:opacity-60 ${
                      active
                        ? "border-amber bg-amber/10"
                        : "border-graphite hover:border-stone-mid"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-sm text-stone font-medium">{voice.label}</span>
                      {active && (
                        <span className="text-[10px] uppercase tracking-widest text-amber">
                          Selected
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-stone-mid mt-1">{voice.subtitle}</p>
                  </button>
                );
              })}
            </div>
            {voiceMessage && <p className="text-xs text-stone-mid mt-3">{voiceMessage}</p>}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <StatCard label="Books in library" value={summaryLoading ? "…" : String(summary?.stats.libraryCount ?? 0)} />
            <StatCard label="Episodes finished" value={summaryLoading ? "…" : String(summary?.stats.completedEpisodes ?? 0)} />
            <StatCard label="In progress" value={summaryLoading ? "…" : String(summary?.stats.inProgressEpisodes ?? 0)} />
            <StatCard label="Notes saved" value={summaryLoading ? "…" : String(summary?.stats.notesCount ?? 0)} />
          </div>

          <div className="bg-obsidian-surface border border-graphite rounded-lg p-6">
            <h2 className="text-xs font-medium text-stone-mid uppercase tracking-widest mb-4">
              Listening now
            </h2>
            {summary?.listeningNow ? (
              <div className="space-y-2">
                <p className="text-sm text-stone">{summary.listeningNow.bookTitle}</p>
                <p className="text-sm text-stone-mid">
                  Episode {summary.listeningNow.episodeNumber}: {summary.listeningNow.episodeTitle}
                </p>
                <p className="text-xs text-stone-mid">
                  Last position: {formatTime(summary.listeningNow.positionSeconds)}
                </p>
              </div>
            ) : (
              <p className="text-sm text-stone-mid">
                You haven&apos;t started listening yet.
              </p>
            )}
          </div>

          <div className="bg-obsidian-surface border border-graphite rounded-lg p-6">
            <h2 className="text-xs font-medium text-stone-mid uppercase tracking-widest mb-4">
              Activity
            </h2>
            <div className="flex items-center gap-4 mb-5">
              <div className="flex items-center justify-center w-14 h-14 rounded-full bg-amber/10 border border-amber/20">
                <Flame size={24} className="text-amber" />
              </div>
              <div>
                <p className="text-2xl font-serif font-semibold text-stone">
                  {summary?.stats.streakDays ?? 0}
                </p>
                <p className="text-xs text-stone-mid">day listening streak</p>
              </div>
            </div>

            {summary?.badges && summary.badges.some((b) => b.earned) && (
              <div>
                <p className="text-xs text-stone-mid uppercase tracking-widest mb-3">
                  Badges earned
                </p>
                <div className="flex flex-wrap gap-2">
                  {summary.badges
                    .filter((b) => b.earned)
                    .map((badge) => (
                      <span
                        key={badge.id}
                        title={badge.description}
                        className="inline-flex items-center gap-1.5 bg-amber/10 border border-amber/20 text-amber text-xs px-3 py-1.5 rounded-full"
                      >
                        <span>{badge.icon}</span>
                        <span>{badge.label}</span>
                      </span>
                    ))}
                </div>
              </div>
            )}

            {summary?.badges && !summary.badges.some((b) => b.earned) && (
              <p className="text-xs text-stone-mid">
                Start listening to earn your first badge.
              </p>
            )}

            {summary?.badges && summary.badges.some((b) => !b.earned) && (
              <div className="mt-4">
                <p className="text-xs text-stone-mid uppercase tracking-widest mb-3">
                  Up next
                </p>
                <div className="flex flex-wrap gap-2">
                  {summary.badges
                    .filter((b) => !b.earned)
                    .slice(0, 3)
                    .map((badge) => (
                      <span
                        key={badge.id}
                        title={badge.description}
                        className="inline-flex items-center gap-1.5 border border-graphite text-stone-mid text-xs px-3 py-1.5 rounded-full opacity-50"
                      >
                        <span>{badge.icon}</span>
                        <span>{badge.label}</span>
                      </span>
                    ))}
                </div>
              </div>
            )}
          </div>

          {isDevEnv && (
            <div className="bg-obsidian-surface border border-sage/30 rounded-lg p-6">
              <h2 className="text-xs font-medium text-sage uppercase tracking-widest mb-4">
                Developer Controls
              </h2>
              <p className="text-xs text-stone-mid mb-4">
                Local-only role toggles for testing entitlement and admin routes.
              </p>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={roleUpdateLoading}
                  onClick={() => {
                    void updateDevRole("free", false);
                  }}
                  className="text-xs bg-graphite text-stone px-3 py-2 rounded hover:border-stone-mid border border-transparent transition-colors disabled:opacity-50"
                >
                  Set Free User
                </button>
                <button
                  type="button"
                  disabled={roleUpdateLoading}
                  onClick={() => {
                    void updateDevRole("pro", false);
                  }}
                  className="text-xs bg-graphite text-stone px-3 py-2 rounded hover:border-amber border border-transparent transition-colors disabled:opacity-50"
                >
                  Set Pro User
                </button>
                <button
                  type="button"
                  disabled={roleUpdateLoading}
                  onClick={() => {
                    void updateDevRole("pro", true);
                  }}
                  className="text-xs bg-graphite text-stone px-3 py-2 rounded hover:border-amber border border-transparent transition-colors disabled:opacity-50"
                >
                  Set Pro Admin
                </button>
              </div>

              {roleUpdateMessage && (
                <p className="text-xs text-stone-mid mt-3">{roleUpdateMessage}</p>
              )}
            </div>
          )}

          {isAdmin && (
            <div className="bg-obsidian-surface border border-amber/30 rounded-lg p-6">
              <h2 className="text-xs font-medium text-amber uppercase tracking-widest mb-4">
                Admin
              </h2>
              <Link
                href="/admin"
                className="inline-flex items-center gap-2 text-sm text-amber hover:underline"
              >
                Go to Admin Portal <ArrowRight size={15} className="ml-1 inline-block align-[-2px]" />
              </Link>
            </div>
          )}

          <div className="bg-obsidian-surface border border-graphite rounded-lg p-6">
            <h2 className="text-xs font-medium text-stone-mid uppercase tracking-widest mb-4">
              Session
            </h2>
            <button
              onClick={signOut}
              className="text-sm text-red-400 hover:text-red-300 transition-colors"
            >
              Sign out
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-obsidian-surface border border-graphite rounded-lg p-5">
      <p className="text-xs font-medium text-stone-mid uppercase tracking-widest mb-2">
        {label}
      </p>
      <p className="text-2xl font-serif font-semibold text-stone">{value}</p>
    </div>
  );
}

