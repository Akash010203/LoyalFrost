"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Lock } from "lucide-react";

import { supabase } from "@/lib/supabaseClient";
import { FrostedGlassCard } from "@/components/glass/FrostedGlassCard";
import { CobaltPillButton } from "@/components/glass/CobaltPillButton";

export default function OwnerLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const { error: authErr } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (authErr) {
      setError(authErr.message);
      setLoading(false);
      return;
    }
    router.push("/dashboard");
  };

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-12">
      <FrostedGlassCard variant="white" className="p-7 sm:p-8" hoverLift={false}>
        <div className="text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-cobalt/10 text-cobalt">
            <Lock className="h-5 w-5" />
          </span>
          <h1 className="mt-3 text-2xl font-medium text-ice-slate">Store Owner Portal</h1>
          <p className="mt-1 text-xs text-ice-slate/60">
            Sign in with your Supabase store owner or agency admin account.
          </p>
        </div>

        <form onSubmit={handleLogin} className="mt-6 space-y-4">
          <div>
            <label className="text-xs font-medium text-ice-slate">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="owner@yourshop.in"
              className="mt-1 w-full rounded-2xl border border-ice-slate/15 bg-white px-4 py-3 text-sm outline-none focus:border-cobalt"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-ice-slate">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="mt-1 w-full rounded-2xl border border-ice-slate/15 bg-white px-4 py-3 text-sm outline-none focus:border-cobalt"
            />
          </div>

          {error && (
            <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-600">{error}</p>
          )}

          <CobaltPillButton type="submit" disabled={loading} className="w-full">
            {loading ? "Signing In..." : "Sign In to Dashboard"}
          </CobaltPillButton>
        </form>

        <div className="mt-5 text-center text-xs text-ice-slate/60">
          <Link href="/" className="hover:text-cobalt">
            ← Back to LoyalFrost Showcase
          </Link>
        </div>
      </FrostedGlassCard>
    </main>
  );
}
