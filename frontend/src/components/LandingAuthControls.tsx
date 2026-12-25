"use client";

import Link from "next/link";
import { Show, SignInButton, SignUpButton, UserButton, useAuth, useUser } from "@clerk/nextjs";
import { isClerkConfigured, isSuperAdminEmail } from "@/lib/clerkConfig";

function ClerkHeaderControls() {
  const { isLoaded } = useAuth();

  if (!isLoaded) {
    return (
      <div className="flex items-center gap-2">
        <Link
          href="/dashboard/login"
          className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:border-[#0B63F6]"
        >
          Sign in
        </Link>
        <Link
          href="/dashboard/login"
          className="rounded-lg bg-[#0F172A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
        >
          Sign up
        </Link>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <Show when="signed-out">
        <SignInButton mode="modal">
          <button
            type="button"
            className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:border-[#0B63F6]"
          >
            Sign in
          </button>
        </SignInButton>
        <SignUpButton mode="modal">
          <button
            type="button"
            className="rounded-lg bg-[#0F172A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Sign up
          </button>
        </SignUpButton>
      </Show>
      <Show when="signed-in">
        <UserButton />
      </Show>
    </div>
  );
}

export function LandingAuthControls() {
  if (!isClerkConfigured()) {
    return null;
  }
  return <ClerkHeaderControls />;
}

function ClerkAdminNavLink({ mobile = false }: { mobile?: boolean }) {
  const { isLoaded, isSignedIn, user } = useUser();
  if (!isLoaded || !isSignedIn) return null;
  const email = user?.primaryEmailAddress?.emailAddress;
  if (!isSuperAdminEmail(email)) return null;

  if (mobile) {
    return (
      <Link href="/admin" className="flex flex-col items-center gap-0.5 rounded-lg py-1.5 text-[#475569]">
        Admin
      </Link>
    );
  }
  return (
    <Link href="/admin" className="rounded-md px-3 py-1.5 hover:text-[#0F172A]">
      Agency Admin
    </Link>
  );
}

export function AdminNavLink({ mobile = false }: { mobile?: boolean }) {
  if (!isClerkConfigured()) {
    return null;
  }
  return <ClerkAdminNavLink mobile={mobile} />;
}
