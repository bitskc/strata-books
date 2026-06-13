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
    <div className="min-h-screen bg-[#111010] flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-10">
          <Link href="/" className="text-3xl font-serif font-bold text-[#D4933A]">
            Strata
          </Link>
          <p className="text-[#9E968C] mt-2 text-sm">
            Welcome back. The books await.
          </p>
        </div>

        <div className="bg-[#1C1917] border border-[#2F2B27] rounded-lg p-8">
          <h1 className="text-xl font-semibold text-[#EDE8E0] mb-6">
            Sign in to your account
          </h1>
          <AuthForm mode="signin" onSuccess={handleSuccess} />
        </div>
      </div>
    </div>
  );
}
