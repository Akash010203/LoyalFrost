"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { cashierLoginByOwnerEmail } from "@/lib/apiClient";

export default function CashierEmailLoginPage() {
  const router = useRouter();
  const [ownerEmail, setOwnerEmail] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await cashierLoginByOwnerEmail(ownerEmail.trim(), pin);
      sessionStorage.setItem(
        `lf_cashier_session_${res.slug}`,
        JSON.stringify({
          access_token: res.access_token,
          store_name: res.store_name,
          capture_mode: res.capture_mode,
        })
      );
      router.push(`/redeem/${res.slug}`);
    } catch (err: any) {
      setError(err.message || "Invalid owner email or cashier PIN.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F6F8FB] px-4 py-8">
      <div className="w-full max-w-sm lf-card-elevated rounded-3xl p-6 space-y-4">
        <div className="text-center">
          <span className="inline-block rounded-full bg-[#EFF6FF] px-3 py-1 text-[11px] font-semibold text-[#0B63F6]">
            Cashier Counter Login
          </span>
          <h1 className="mt-2 text-xl font-bold text-[#0F172A]">Open Store Counter</h1>
          <p className="mt-1 text-xs text-[#475569]">
            Type the owner&apos;s (or authorized cashier&apos;s) Gmail/email and enter the Cashier PIN given by your owner.
          </p>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold text-[#0F172A]">Owner or Cashier Gmail / Email</label>
            <input
              type="email"
              required
              value={ownerEmail}
              onChange={(e) => setOwnerEmail(e.target.value)}
              placeholder="owner@gmail.com"
              className="mt-1 h-12 w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-sm outline-none focus:border-[#0B63F6]"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#0F172A]">Cashier PIN / Password (4–6 digits)</label>
            <input
              type="password"
              required
              inputMode="numeric"
              minLength={4}
              maxLength={6}
              pattern="[0-9]{4,6}"
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="••••"
              className="mt-1 h-12 w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-center font-mono text-lg font-bold tracking-[0.4em] outline-none focus:border-[#0B63F6]"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !ownerEmail.trim() || pin.length < 4}
            className="h-12 w-full rounded-xl bg-[#0B63F6] text-sm font-semibold text-white hover:bg-[#0952CC] disabled:opacity-50"
          >
            {loading ? "Unlocking..." : "Open Cashier Counter"}
          </button>
        </form>
      </div>
    </div>
  );
}
