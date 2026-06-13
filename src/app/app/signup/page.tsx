"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import AuthForm from "@/components/ui/auth-form";
import { useSession } from "@/lib/session-context";

export default function SignUpPage() {
  const router = useRouter();
  const { refresh } = useSession();

  async function handleSuccess() {
    await refresh();
    router.push("/app/library");
  }

  return (
    <div className="min-h-screen bg-[#0F0B08] flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-10">
          <Link href="/" className="text-3xl font-serif font-bold text-[#C9A84C]">
            Strata
          </Link>
          <p className="text-[#8B7D6B] mt-2 text-sm">
            Join thousands discovering the classics.
          </p>
        </div>

        <div className="bg-[#1A1410] border border-[#2C1810] rounded-lg p-8">
          <h1 className="text-xl font-semibold text-[#F5F0E8] mb-6">
            Create a free account
          </h1>
          <AuthForm mode="signup" onSuccess={handleSuccess} />
        </div>

        <p className="text-center text-xs text-[#8B7D6B] mt-6">
          By signing up you agree to our terms. We never share your email.
        </p>
      </div>
    </div>
  );
}
