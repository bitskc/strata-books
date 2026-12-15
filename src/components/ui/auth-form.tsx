"use client";

import { useState, FormEvent } from "react";
import Link from "next/link";
interface AuthFormProps {
  mode: "signin" | "signup";
  onSuccess: () => void;
}

export default function AuthForm({ mode, onSuccess }: AuthFormProps) {
  const authReady = true;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    const endpoint =
      mode === "signup" ? "/api/auth/signup" : "/api/auth/signin";
    const body: Record<string, string> = { email, password };
    if (mode === "signup" && name) body.name = name;

    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Something went wrong");
      } else {
        onSuccess();
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {mode === "signup" && (
        <div>
          <label htmlFor="auth-name" className="block text-sm text-stone-mid mb-1">
            Name <span className="text-stone-mid text-xs">(optional)</span>
          </label>
          <input
            id="auth-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your name"
            autoComplete="name"
            className="w-full bg-obsidian-surface border border-graphite rounded-xl px-4 py-3 text-stone placeholder-stone-mid focus:outline-none focus-visible:ring-2 focus-visible:ring-amber focus:border-amber transition-colors"
          />
        </div>
      )}

      <div>
        <label htmlFor="auth-email" className="block text-sm text-stone-mid mb-1">Email</label>
        <input
          id="auth-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          placeholder="you@example.com"
          autoComplete={mode === "signin" ? "email" : "email"}
          className="w-full bg-obsidian-surface border border-graphite rounded-xl px-4 py-3 text-stone placeholder-stone-mid focus:outline-none focus-visible:ring-2 focus-visible:ring-amber focus:border-amber transition-colors"
        />
      </div>

      <div>
        <label htmlFor="auth-password" className="block text-sm text-stone-mid mb-1">Password</label>
        <input
          id="auth-password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          placeholder={
            mode === "signup" ? "At least 8 characters" : "Your password"
          }
          autoComplete={mode === "signin" ? "current-password" : "new-password"}
          className="w-full bg-obsidian-surface border border-graphite rounded-xl px-4 py-3 text-stone placeholder-stone-mid focus:outline-none focus-visible:ring-2 focus-visible:ring-amber focus:border-amber transition-colors"
        />
      </div>

      {error && (
        <p className="text-red-400 text-sm bg-red-400/10 border border-red-400/20 rounded px-3 py-2">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={loading || !authReady}
        className="w-full bg-amber text-obsidian font-semibold py-3 rounded-xl min-h-[48px] hover:bg-amber-light transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {loading
          ? "Please wait…"
          : mode === "signup"
          ? "Create Account"
          : "Sign In"}
      </button>

      {mode === "signup" && (
        <p className="text-center text-xs text-stone-deep">
          By creating an account you agree to our{" "}
          <Link href="/terms" className="text-amber hover:underline">Terms</Link> and{" "}
          <Link href="/privacy" className="text-amber hover:underline">Privacy Policy</Link>.
        </p>
      )}

      <p className="text-center text-sm text-stone-mid">
        {mode === "signup" ? (
          <>
            Already have an account?{" "}
            <Link
              href="/app/signin"
              className="text-amber hover:underline"
            >
              Sign in
            </Link>
          </>
        ) : (
          <>
            New to Strata?{" "}
            <Link
              href="/app/signup"
              className="text-amber hover:underline"
            >
              Create a free account
            </Link>
          </>
        )}
      </p>
    </form>
  );
}
