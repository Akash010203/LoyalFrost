"use client";
import { Suspense, useState } from "react";
import { SignIn, Show, UserButton, useUser } from "@clerk/nextjs";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ownerDemoAuth } from "@/lib/apiClient";
import { isClerkConfigured, isSuperAdminEmail } from "@/lib/clerkConfig";

function SignedInAdminShortcut() {
  const { user } = useUser();
  if (!isSuperAdminEmail(user?.primaryEmailAddress?.emailAddress)) {
    return null;
  }
  return (
    <Link href="/admin" className="inline-flex h-11 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold text-[#0F172A] hover:border-[#0B63F6]">
      Open Agency Admin
    </Link>
  );
}

export default function OwnerLoginPage() {
  const router = useRouter();
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (isClerkConfigured()) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F6F8FB] px-4 py-8">
        <Link href="/" className="mb-6">
          <Image src="/assets/loyalfrost-logo-full.png" alt="LoyalFrost" width={160} height={36} className="h-8 w-auto" />
        </Link>
        <Suspense fallback={<div className="text-xs text-[#475569]">Loading sign-in...</div>}>
          <Show when="signed-out">
            <SignIn routing="hash" fallbackRedirectUrl="/dashboard" />
          </Show>
          <Show when="signed-in">
            <div className="w-full max-w-sm lf-card-elevated rounded-3xl p-6 text-center space-y-4">
              <div className="flex justify-center">
                <UserButton />
              </div>
              <h1 className="text-lg font-bold text-[#0F172A]">You are signed in with Clerk</h1>
              <div className="flex flex-col gap-2">
                <Link href="/dashboard" className="inline-flex h-11 items-center justify-center rounded-xl bg-[#0B63F6] text-sm font-semibold text-white hover:bg-[#0952CC]">
                  Open Owner Portal
                </Link>
                <SignedInAdminShortcut />
              </div>
            </div>
          </Show>
        </Suspense>
      </div>
    );
  }

  const handleDemoSubmit = async (pinValue: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await ownerDemoAuth(pinValue);
      sessionStorage.setItem("lf_demo_owner_token", res.access_token);
      router.push("/dashboard");
    } catch (err: any) {
      setError(err.message || "Incorrect 4-digit Owner Demo PIN.");
      setPin("");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F6F8FB] px-4 py-8">
      <Link href="/" className="mb-6">
        <Image src="/assets/loyalfrost-logo-full.png" alt="LoyalFrost" width={160} height={36} className="h-8 w-auto" />
      </Link>
      <div className="w-full max-w-sm lf-card-elevated rounded-3xl p-6 text-center space-y-4">
        <div>
          <span className="inline-block rounded-full bg-[#EFF6FF] px-3 py-1 text-[11px] font-semibold text-[#0B63F6]">
            Owner Demo Portal (Clerk Pending)
          </span>
          <h1 className="mt-2 text-xl font-bold text-[#0F172A]">Owner Portal 4-Digit PIN</h1>
          <p className="mt-1 text-xs text-[#475569]">
            Demo 4-Digit Owner PIN: <code className="rounded bg-[#EFF6FF] px-1.5 py-0.5 font-mono font-bold text-[#0B63F6]">1234</code>
          </p>
        </div>

        {error && <p className="rounded-xl bg-rose-50 p-2.5 text-xs font-medium text-rose-700">{error}</p>}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleDemoSubmit(pin);
          }}
          className="space-y-3"
        >
          <input
            required
            maxLength={4}
            pattern="[0-9]{4}"
            inputMode="numeric"
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
            placeholder="Enter 4-digit PIN (1234)"
            className="h-12 w-full rounded-xl border border-[#E2E8F0] bg-white px-4 text-center font-mono text-lg font-bold tracking-[0.4em] outline-none focus:border-[#0B63F6]"
          />
          <button
            type="submit"
            disabled={loading || pin.length !== 4}
            className="h-12 w-full rounded-xl bg-[#0B63F6] text-sm font-semibold text-white hover:bg-[#0952CC] disabled:opacity-50"
          >
            {loading ? "Unlocking..." : "Open Owner Dashboard"}
          </button>
        </form>

        <button
          type="button"
          onClick={() => handleDemoSubmit("1234")}
          className="h-11 w-full rounded-xl border border-[#E2E8F0] bg-[#F6F8FB] text-xs font-semibold text-[#0F172A] hover:border-[#0B63F6]"
        >
          Quick Unlock with Demo PIN (1234)
        </button>
      </div>
    </div>
  );
}
