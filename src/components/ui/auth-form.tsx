"use client";

import { useState, FormEvent } from "react";
import Link from "next/link";
import { isSupabaseConfigured } from "@/lib/supabase/config";

interface AuthFormProps {
  mode: "signin" | "signup";
  onSuccess: () => void;
}

export default function AuthForm({ mode, onSuccess }: AuthFormProps) {
  const authReady = isSupabaseConfigured();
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
          <label htmlFor="auth-name" className="block text-sm text-[#A69A8A] mb-1">
            Name <span className="text-[#A69A8A] text-xs">(optional)</span>
          </label>
          <input
            id="auth-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your name"
            autoComplete="name"
            className="w-full bg-[#1A1410] border border-[#2C1810] rounded px-4 py-3 text-[#F5F0E8] placeholder-[#8B7D6B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A84C] focus:border-[#C9A84C] transition-colors"
          />
        </div>
      )}

      <div>
        <label htmlFor="auth-email" className="block text-sm text-[#A69A8A] mb-1">Email</label>
        <input
          id="auth-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          placeholder="you@example.com"
          autoComplete={mode === "signin" ? "email" : "email"}
          className="w-full bg-[#1A1410] border border-[#2C1810] rounded px-4 py-3 text-[#F5F0E8] placeholder-[#8B7D6B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A84C] focus:border-[#C9A84C] transition-colors"
        />
      </div>

      <div>
        <label htmlFor="auth-password" className="block text-sm text-[#A69A8A] mb-1">Password</label>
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
          className="w-full bg-[#1A1410] border border-[#2C1810] rounded px-4 py-3 text-[#F5F0E8] placeholder-[#8B7D6B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A84C] focus:border-[#C9A84C] transition-colors"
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
        className="w-full bg-[#C9A84C] text-[#0F0B08] font-semibold py-3 rounded hover:bg-[#A88B3A] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {loading
          ? "Please wait…"
          : mode === "signup"
          ? "Create Account"
          : "Sign In"}
      </button>

      <p className="text-center text-sm text-[#8B7D6B]">
        {mode === "signup" ? (
          <>
            Already have an account?{" "}
            <Link
              href="/app/signin"
              className="text-[#C9A84C] hover:underline"
            >
              Sign in
            </Link>
          </>
        ) : (
          <>
            New to Strata?{" "}
            <Link
              href="/app/signup"
              className="text-[#C9A84C] hover:underline"
            >
              Create a free account
            </Link>
          </>
        )}
      </p>
    </form>
  );
}
