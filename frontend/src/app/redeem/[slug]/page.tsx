"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { CheckCircle2, Delete, KeyRound, Search, XCircle } from "lucide-react";

import { apiClient, CouponDetails } from "@/lib/apiClient";
import { FrostedGlassCard } from "@/components/glass/FrostedGlassCard";
import { CobaltPillButton } from "@/components/glass/CobaltPillButton";

export default function CashierRedeemPage() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug || "brewhouse-cafe";

  const [cashierToken, setCashierToken] = useState<string | null>(null);
  const [storeName, setStoreName] = useState<string>(slug);
  const [pin, setPin] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [coupon, setCoupon] = useState<CouponDetails | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [billAmount, setBillAmount] = useState("");
  const [redeeming, setRedeeming] = useState(false);
  const [redeemSuccess, setRedeemSuccess] = useState<string | null>(null);
  const [todayStats, setTodayStats] = useState<{
    count: number;
    total_bill_inr: number;
    items: any[];
  }>({ count: 0, total_bill_inr: 0, items: [] });

  const loadToday = async (tok: string) => {
    try {
      const res = await apiClient.cashierToday(slug, tok);
      setTodayStats(res);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (cashierToken) loadToday(cashierToken);
  }, [cashierToken]);

  const submitPin = async (pinValue: string) => {
    setAuthError(null);
    try {
      const res = await apiClient.cashierAuth(slug, pinValue);
      setCashierToken(res.access_token);
      setStoreName(res.store_name);
    } catch (err: any) {
      setAuthError(err.message || "Invalid PIN");
      setPin("");
    }
  };

  const handleDigit = (d: string) => {
    if (pin.length >= 6) return;
    const next = pin + d;
    setPin(next);
    if (next.length === 4) {
      submitPin(next);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cashierToken || !query.trim()) return;
    setLookupError(null);
    setRedeemSuccess(null);
    setCoupon(null);
    try {
      const data = await apiClient.cashierVerify(slug, query.trim(), cashierToken);
      setCoupon(data);
    } catch (err: any) {
      setLookupError(err.message || "No coupon found.");
    }
  };

  const handleRedeem = async () => {
    if (!cashierToken || !coupon) return;
    setRedeeming(true);
    setLookupError(null);
    try {
      const res = await apiClient.cashierRedeem(
        slug,
        {
          coupon_id: coupon.coupon_id,
          bill_amount_inr: billAmount ? Number(billAmount) : null,
        },
        cashierToken
      );
      setRedeemSuccess(
        `Redeemed ${res.code} (${res.reward_badge}) for ${res.customer_name}! Visit #${res.new_visit_count}`
      );
      setCoupon(null);
      setQuery("");
      setBillAmount("");
      await loadToday(cashierToken);
    } catch (err: any) {
      setLookupError(err.message || "Redemption failed.");
    } finally {
      setRedeeming(false);
    }
  };

  if (!cashierToken) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-4 py-10">
        <FrostedGlassCard variant="white" className="p-7 text-center" hoverLift={false}>
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-cobalt/10 text-cobalt">
            <KeyRound className="h-5 w-5" />
          </span>
          <h1 className="mt-3 text-xl font-semibold text-ice-slate">Cashier Quick-Redeem</h1>
          <p className="mt-1 text-xs text-ice-slate/60">
            Enter 4-digit counter PIN for <span className="font-mono text-cobalt">{slug}</span>
          </p>

          <div className="my-5 flex justify-center gap-3">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className={`h-4 w-4 rounded-full border transition ${
                  pin.length > i ? "border-cobalt bg-cobalt" : "border-ice-slate/25 bg-white"
                }`}
              />
            ))}
          </div>

          {authError && <p className="mb-3 text-xs font-medium text-rose-600">{authError}</p>}

          <div className="grid grid-cols-3 gap-2.5">
            {["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "del"].map((k, idx) => {
              if (!k) return <div key={idx} />;
              if (k === "del") {
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setPin((p) => p.slice(0, -1))}
                    className="flex h-14 items-center justify-center rounded-2xl border border-ice-slate/10 bg-white text-ice-slate hover:bg-ice-top/50"
                  >
                    <Delete className="h-5 w-5" />
                  </button>
                );
              }
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => handleDigit(k)}
                  className="h-14 rounded-2xl border border-ice-slate/10 bg-white text-lg font-medium text-ice-slate shadow-sm transition hover:border-cobalt hover:text-cobalt"
                >
                  {k}
                </button>
              );
            })}
          </div>
          <p className="mt-4 text-[11px] text-ice-slate/50">Demo stores use PIN: 1234</p>
        </FrostedGlassCard>
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-dvh max-w-2xl px-4 py-8">
      <div className="ice-glass-white flex items-center justify-between rounded-[24px] px-5 py-3.5">
        <div>
          <p className="text-sm font-semibold text-ice-slate">{storeName}</p>
          <p className="text-[11px] text-ice-slate/60">
            Today: {todayStats.count} redeemed · ₹{todayStats.total_bill_inr.toLocaleString("en-IN")} billed
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCashierToken(null)}
          className="rounded-full border border-ice-slate/15 bg-white px-3.5 py-1.5 text-xs font-medium text-ice-slate"
        >
          Lock Counter
        </button>
      </div>

      {/* Lookup Form */}
      <FrostedGlassCard variant="white" className="mt-5 p-6" hoverLift={false}>
        <form onSubmit={handleVerify} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-ice-slate/45" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Enter coupon code (WELC-08-K4M9) or last 4 phone digits..."
              className="w-full rounded-full border border-ice-slate/15 bg-white py-2.5 pl-10 pr-4 text-sm outline-none focus:border-cobalt"
            />
          </div>
          <CobaltPillButton type="submit">Verify</CobaltPillButton>
        </form>

        {lookupError && (
          <p className="mt-4 rounded-2xl bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
            {lookupError}
          </p>
        )}

        {redeemSuccess && (
          <div className="mt-4 flex items-center gap-2 rounded-2xl bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-700">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {redeemSuccess}
          </div>
        )}

        {/* Coupon Verification Result Card */}
        {coupon && (
          <div
            className={`mt-5 rounded-[24px] border p-5 ${
              coupon.status === "valid"
                ? "border-emerald-300 bg-emerald-50/85 text-emerald-950"
                : "border-rose-300 bg-rose-50/90 text-rose-950"
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold uppercase ${
                    coupon.status === "valid"
                      ? "bg-emerald-600 text-white"
                      : "bg-rose-600 text-white"
                  }`}
                >
                  {coupon.status === "valid" ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : (
                    <XCircle className="h-3.5 w-3.5" />
                  )}
                  {coupon.status === "valid"
                    ? "VALID VOUCHER"
                    : coupon.status === "redeemed"
                      ? "ALREADY USED"
                      : "EXPIRED"}
                </span>
                <h2 className="mt-2.5 text-2xl font-bold">{coupon.reward_badge}</h2>
                <p className="mt-1 text-xs opacity-80">
                  {coupon.customer_name} ({coupon.masked_phone}) · Code:{" "}
                  <code className="font-mono font-semibold">{coupon.code}</code>
                </p>
                {coupon.personal_note && (
                  <p className="mt-1.5 text-xs italic opacity-80">“{coupon.personal_note}”</p>
                )}
                {coupon.redeemed_at && (
                  <p className="mt-2 text-xs font-semibold text-rose-700">
                    Previously redeemed on {new Date(coupon.redeemed_at).toLocaleString("en-IN")}
                  </p>
                )}
              </div>
            </div>

            {coupon.status === "valid" && (
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <input
                  type="number"
                  min={0}
                  value={billAmount}
                  onChange={(e) => setBillAmount(e.target.value)}
                  placeholder="Optional Bill Amount (₹)"
                  className="flex-1 rounded-full border border-emerald-300 bg-white px-4 py-2.5 text-sm text-ice-slate outline-none"
                />
                <button
                  type="button"
                  onClick={handleRedeem}
                  disabled={redeeming}
                  className="rounded-full bg-emerald-600 px-6 py-2.5 text-sm font-semibold text-white shadow hover:bg-emerald-700 disabled:opacity-60"
                >
                  {redeeming ? "Redeeming..." : "Confirm & Mark Redeemed"}
                </button>
              </div>
            )}
          </div>
        )}
      </FrostedGlassCard>

      {/* Today's Counter Log */}
      <FrostedGlassCard variant="white" className="mt-5 p-6" hoverLift={false}>
        <h3 className="text-sm font-semibold text-ice-slate">Redeemed Today</h3>
        <div className="mt-3 space-y-2">
          {todayStats.items.length === 0 && (
            <p className="py-4 text-center text-xs text-ice-slate/55">
              No redemptions recorded today yet.
            </p>
          )}
          {todayStats.items.map((item) => (
            <div
              key={item.coupon_id}
              className="flex items-center justify-between rounded-2xl bg-ice-top/40 px-4 py-2.5 text-xs"
            >
              <div>
                <span className="font-semibold text-ice-slate">{item.customer_name}</span>
                <span className="ml-2 font-mono text-[11px] text-cobalt">{item.code}</span>
                <p className="text-[11px] text-ice-slate/65">{item.reward_badge}</p>
              </div>
              <div className="text-right">
                <p className="font-semibold text-ice-slate">
                  {item.bill_amount_inr ? `₹${item.bill_amount_inr}` : "—"}
                </p>
                <p className="text-[10px] text-ice-slate/55">
                  {new Date(item.redeemed_at).toLocaleTimeString("en-IN", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </p>
              </div>
            </div>
          ))}
        </div>
      </FrostedGlassCard>
    </main>
  );
}
