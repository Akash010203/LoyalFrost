"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import {
  cashierAuth,
  CashierCouponDetails,
  cashierManualCapture,
  getCashierToday,
  redeemCashierCoupon,
  verifyCashierCoupon,
} from "@/lib/apiClient";

export default function CashierRedeemPage() {
  const { slug } = useParams<{ slug: string }>();
  const [pin, setPin] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [storeName, setStoreName] = useState("");
  const [captureMode, setCaptureMode] = useState<"qr_scan" | "cashier_manual">("qr_scan");
  const [query, setQuery] = useState("");
  const [coupon, setCoupon] = useState<CashierCouponDetails | null>(null);
  const [billAmount, setBillAmount] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [todayStats, setTodayStats] = useState<{
    count: number;
    total_bill_inr: number;
    total_discount_inr: number;
    items: any[];
  } | null>(null);

  // Manual Capture state (when capture_mode === 'cashier_manual')
  const [cmName, setCmName] = useState("");
  const [cmPhone, setCmPhone] = useState("");
  const [cmMonth, setCmMonth] = useState("");
  const [cmDay, setCmDay] = useState("");

  const refreshToday = async (tkn: string) => {
    try {
      const today = await getCashierToday(slug, tkn);
      setTodayStats(today);
    } catch {}
  };

  useEffect(() => {
    if (token) refreshToday(token);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const submitPin = async (pinValue: string) => {
    if (pinValue.length < 4 || pinValue.length > 6) return;
    setError(null);
    try {
      const res = await cashierAuth(slug, pinValue);
      setToken(res.access_token);
      setStoreName(res.store_name);
      setCaptureMode(res.capture_mode || "qr_scan");
    } catch (err: any) {
      setError(err.message || "Incorrect PIN.");
      setPin("");
    }
  };

  const handlePinDigit = (digit: string) => {
    setError(null);
    setPin((prev) => (prev + digit).slice(0, 6));
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setError(null);
    setStatusMsg(null);
    try {
      const cp = await verifyCashierCoupon(slug, token, query);
      setCoupon(cp);
      setBillAmount("");
    } catch (err: any) {
      setCoupon(null);
      setError(err.message || "Voucher not found for this shop.");
    }
  };

  const billNum = parseFloat(billAmount);
  const hasBill = !isNaN(billNum) && billNum > 0;
  const belowMin = hasBill && coupon && coupon.min_bill_inr > 0 && billNum < coupon.min_bill_inr;
  let discountAmt = 0;
  if (hasBill && coupon && !belowMin) {
    if (coupon.reward_type === "flat_gift_card" && coupon.flat_amount_inr) {
      discountAmt = Math.min(billNum, coupon.flat_amount_inr);
    } else if (coupon.discount_percent) {
      discountAmt = (billNum * coupon.discount_percent) / 100;
    }
  }
  const finalPayable = hasBill ? Math.max(0, billNum - discountAmt) : 0;

  const handleRedeem = async () => {
    if (!token || !coupon) return;
    setError(null);
    try {
      const res = await redeemCashierCoupon(slug, token, coupon.coupon_id, hasBill ? billNum : null);
      setStatusMsg(
        `Redeemed ${res.code}! Final Payable: ₹${(res.final_payable_inr ?? finalPayable).toFixed(2)} (Visit #${res.new_visit_count})`
      );
      setCoupon({ ...coupon, is_redeemed: true, status: "redeemed" });
      refreshToday(token);
    } catch (err: any) {
      setError(err.message || "Redemption failed.");
    }
  };

  const handleManualCapture = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setError(null);
    setStatusMsg(null);
    try {
      const res = await cashierManualCapture(slug, token, {
        name: cmName,
        phone: cmPhone,
        birth_month: cmMonth ? Number(cmMonth) : null,
        birth_day: cmDay ? Number(cmDay) : null,
      });
      setStatusMsg(
        res.is_better_luck
          ? `Recorded visit for ${res.customer_name} (Visit #${res.visit_count}) — Better Luck Next Time.`
          : `Issued ${res.label} (${res.coupon_code}) for ${res.customer_name} · WhatsApp: ${res.whatsapp_status} · Expires in ${res.expiry_minutes} min.`
      );
      if (!res.is_better_luck) {
        setQuery(res.coupon_code);
      }
      setCmName("");
      setCmPhone("");
      setCmMonth("");
      setCmDay("");
    } catch (err: any) {
      setError(err.message || "Manual capture unavailable (QR mode may be active).");
    }
  };

  // STRICT ISOLATION: Zero links to Owner Dashboard or Super Admin
  if (!token) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F8FB] px-4 py-8">
        <div className="w-full max-w-sm lf-card-elevated rounded-3xl p-6 text-center">
          <h1 className="text-xl font-bold text-[#0F172A]">Cashier Counter PIN</h1>
          <p className="mt-1 text-xs text-[#475569]">
            Enter 4–6 digit PIN for <span className="font-mono font-semibold">{slug}</span>
          </p>
          {error && <p className="mt-3 rounded-lg bg-rose-50 p-2 text-xs font-medium text-rose-700">{error}</p>}
          <div className="my-5 flex justify-center gap-2.5">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                className={`h-3.5 w-3.5 rounded-full border-2 ${
                  pin.length > i
                    ? "border-[#0B63F6] bg-[#0B63F6]"
                    : i < 4
                    ? "border-slate-300 bg-white"
                    : "border-slate-200 bg-slate-100"
                }`}
              />
            ))}
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            {["1","2","3","4","5","6","7","8","9","clr","0","del"].map((k, idx) =>
              k === "clr" ? (
                <button key={idx} type="button" onClick={() => setPin("")} className="h-14 rounded-xl border border-[#E2E8F0] bg-[#F6F8FB] text-xs font-semibold text-[#475569]">Clear</button>
              ) : k === "del" ? (
                <button key={idx} type="button" onClick={() => setPin((p) => p.slice(0, -1))} className="h-14 rounded-xl border border-[#E2E8F0] bg-[#F6F8FB] text-sm font-semibold">⌫</button>
              ) : (
                <button key={idx} type="button" onClick={() => handlePinDigit(k)} className="h-14 rounded-xl border border-[#E2E8F0] bg-white text-lg font-semibold hover:border-[#0B63F6]">{k}</button>
              )
            )}
          </div>
          <button
            type="button"
            disabled={pin.length < 4}
            onClick={() => submitPin(pin)}
            className="mt-3 h-12 w-full rounded-xl bg-[#0B63F6] text-sm font-semibold text-white hover:bg-[#0952CC] disabled:opacity-40"
          >
            Unlock Counter ({pin.length}/4–6)
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F8FB] px-4 py-6">
      <div className="mx-auto max-w-xl space-y-4">
        <div className="lf-card flex items-center justify-between rounded-2xl px-4 py-3.5">
          <div>
            <p className="text-sm font-bold text-[#0F172A]">{storeName}</p>
            <p className="text-[11px] text-[#64748B]">
              Isolated Cashier Counter · {captureMode === "cashier_manual" ? "Manual Entry Active" : "QR Scan Mode"}
            </p>
          </div>
          <button type="button" onClick={() => { setToken(null); setPin(""); setCoupon(null); }} className="rounded-lg border border-[#E2E8F0] bg-[#F6F8FB] px-3 py-1.5 text-xs font-semibold">Lock</button>
        </div>

        {error && <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-700">{error}</div>}
        {statusMsg && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-800">{statusMsg}</div>}

        {/* Voucher Verify + Live Bill Math Calculator */}
        <div className="lf-card rounded-2xl p-5 space-y-4">
          <form onSubmit={handleVerify} className="flex flex-col gap-2 sm:flex-row">
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Coupon code or last 4 phone digits" className="h-11 flex-1 rounded-xl border border-[#E2E8F0] bg-white px-4 text-sm outline-none focus:border-[#0B63F6]" />
            <button type="submit" className="h-11 rounded-xl bg-[#0B63F6] px-6 text-sm font-semibold text-white hover:bg-[#0952CC]">Verify</button>
          </form>

          {coupon && (
            <div className={`rounded-xl border p-5 ${coupon.status === "valid" ? "border-emerald-300 bg-emerald-50" : "border-rose-300 bg-rose-50"}`}>
              <span className={`rounded-md px-2.5 py-1 text-[11px] font-bold uppercase text-white ${coupon.status === "valid" ? "bg-emerald-600" : "bg-rose-600"}`}>
                {coupon.status === "valid" ? "Valid Voucher" : coupon.status === "expired" ? "Expired" : "Already Used"}
              </span>
              <h2 className="mt-2 text-2xl font-bold text-[#0F172A]">{coupon.reward_badge}</h2>
              <p className="mt-1 text-xs text-[#475569]">
                {coupon.customer_name} ({coupon.masked_phone}) · Visit #{coupon.visit_count} · Code: <code className="font-mono font-bold">{coupon.code}</code>
              </p>

              {coupon.status === "valid" && (
                <div className="mt-4 space-y-3">
                  <input type="number" inputMode="decimal" value={billAmount} onChange={(e) => setBillAmount(e.target.value)} placeholder="Enter Bill Amount (₹)" className="h-12 w-full rounded-xl border border-emerald-300 bg-white px-4 text-base font-semibold outline-none" />
                  {belowMin && (
                    <p className="text-xs font-semibold text-rose-700">
                      Minimum bill of ₹{coupon.min_bill_inr} required for this voucher.
                    </p>
                  )}
                  <div className="rounded-xl border border-emerald-200 bg-white p-4 text-xs space-y-1.5">
                    <div className="flex justify-between text-[#475569]"><span>Bill Total</span><span className="font-semibold text-[#0F172A]">₹{hasBill ? billNum.toFixed(2) : "0.00"}</span></div>
                    <div className="flex justify-between text-emerald-700"><span>Discount</span><span className="font-bold">-₹{discountAmt.toFixed(2)}</span></div>
                    <div className="flex items-baseline justify-between border-t border-emerald-100 pt-2">
                      <span className="font-bold uppercase text-[#0F172A]">Amount After Discount</span>
                      <span className="text-xl font-bold text-emerald-700">₹{finalPayable.toFixed(2)}</span>
                    </div>
                  </div>
                  <button type="button" disabled={Boolean(belowMin)} onClick={handleRedeem} className="h-12 w-full rounded-xl bg-emerald-600 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">Confirm &amp; Mark Redeemed</button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Counter Manual Capture (Active only when shop capture_mode === 'cashier_manual') */}
        <div className="lf-card rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#0F172A]">Manual Customer Capture (Cashier Mode)</h2>
            <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${captureMode === "cashier_manual" ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>
              {captureMode === "cashier_manual" ? "ENABLED" : "QR MODE ACTIVE"}
            </span>
          </div>
          {captureMode === "cashier_manual" ? (
            <form onSubmit={handleManualCapture} className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 text-xs">
              <input required value={cmName} onChange={(e) => setCmName(e.target.value)} placeholder="Customer Name" className="h-11 rounded-xl border border-[#E2E8F0] px-3 text-sm" />
              <input required inputMode="tel" value={cmPhone} onChange={(e) => setCmPhone(e.target.value)} placeholder="10-digit WhatsApp" className="h-11 rounded-xl border border-[#E2E8F0] px-3 text-sm" />
              <input type="number" min={1} max={12} value={cmMonth} onChange={(e) => setCmMonth(e.target.value)} placeholder="Birth Month (1-12)" className="h-11 rounded-xl border border-[#E2E8F0] px-3 text-sm" />
              <input type="number" min={1} max={31} value={cmDay} onChange={(e) => setCmDay(e.target.value)} placeholder="Birth Day (1-31)" className="h-11 rounded-xl border border-[#E2E8F0] px-3 text-sm" />
              <button type="submit" className="h-11 rounded-xl bg-[#0F172A] font-semibold text-white sm:col-span-2">Issue 10-Min Voucher &amp; Send WhatsApp</button>
            </form>
          ) : (
            <p className="text-xs text-[#64748B]">
              Customers scan the counter QR code directly. Super Admin can switch this shop to Cashier Manual Entry anytime.
            </p>
          )}
        </div>

        {/* Today's Redemptions Summary */}
        {todayStats && (
          <div className="lf-card rounded-2xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#0F172A]">Today&apos;s Redemptions ({todayStats.count})</h2>
              <span className="text-xs font-semibold text-emerald-700">
                Bills: ₹{todayStats.total_bill_inr.toFixed(0)} · Saved: ₹{todayStats.total_discount_inr.toFixed(0)}
              </span>
            </div>
            {todayStats.items.length === 0 ? (
              <p className="text-xs text-[#64748B]">No redemptions yet today.</p>
            ) : (
              <div className="space-y-2">
                {todayStats.items.slice(0, 8).map((it) => (
                  <div key={it.coupon_id} className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F6F8FB] px-3 py-2 text-xs">
                    <div>
                      <p className="font-semibold text-[#0F172A]">{it.customer_name} · <code className="font-mono">{it.code}</code></p>
                      <p className="text-[11px] text-[#64748B]">{it.reward_badge}</p>
                    </div>
                    <div className="text-right font-mono font-semibold text-[#0F172A]">
                      {it.final_payable_inr != null ? `₹${it.final_payable_inr.toFixed(0)}` : "Redeemed"}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
