"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import AuthForm from "@/components/ui/auth-form";
import { useSession } from "@/lib/session-context";

export default function SignInPage() {
  const router = useRouter();
  const { refresh } = useSession();

  async function handleSuccess() {
    await refresh();
    router.push("/app/library");
  }

  return (
    <div className="min-h-screen bg-obsidian flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-10">
          <Link href="/" className="text-3xl font-serif font-bold text-amber">
            Strata
          </Link>
          <p className="text-stone-mid mt-2 text-sm">
            Welcome back. The books await.
          </p>
        </div>

        <div className="bg-obsidian-surface border border-graphite rounded-lg p-8">
          <h1 className="text-xl font-semibold text-stone mb-6">
            Sign in to your account
          </h1>
          <AuthForm mode="signin" onSuccess={handleSuccess} />
        </div>
      </div>
    </div>
  );
}
