"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import {
  cashierAuth,
  CashierCouponDetails,
  cashierManualCapture,
  getCashierManualCustomers,
  getCashierToday,
  redeemCashierCoupon,
  verifyCashierCoupon,
} from "@/lib/apiClient";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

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
  const [manualCustomers, setManualCustomers] = useState<any[]>([]);

  // Cashier Manual Entry state (used ONLY when capture_mode === 'cashier_manual' — NO gift card issued)
  const [cmName, setCmName] = useState("");
  const [cmPhone, setCmPhone] = useState("");
  const [cmMonth, setCmMonth] = useState("");
  const [cmDay, setCmDay] = useState("");

  const refreshCounterData = async (tkn: string, mode: "qr_scan" | "cashier_manual") => {
    try {
      if (mode === "qr_scan") {
        const today = await getCashierToday(slug, tkn);
        setTodayStats(today);
      } else {
        const list = await getCashierManualCustomers(slug, tkn);
        setManualCustomers(list.items || []);
      }
    } catch {}
  };

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(`lf_cashier_session_${slug}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.access_token) {
          setToken(parsed.access_token);
          if (parsed.store_name) setStoreName(parsed.store_name);
          if (parsed.capture_mode) setCaptureMode(parsed.capture_mode);
        }
      }
    } catch {}
  }, [slug]);

  useEffect(() => {
    if (token) refreshCounterData(token, captureMode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, captureMode]);

  const submitPin = async (pinValue: string) => {
    if (pinValue.length !== 4) return;
    setError(null);
    try {
      const res = await cashierAuth(slug, pinValue);
      setToken(res.access_token);
      setStoreName(res.store_name);
      setCaptureMode(res.capture_mode || "qr_scan");
    } catch (err: any) {
      setError(err.message || "Incorrect 4-digit PIN.");
      setPin("");
    }
  };

  const handlePinDigit = (digit: string) => {
    setError(null);
    const next = (pin + digit).slice(0, 4);
    setPin(next);
    if (next.length === 4) {
      submitPin(next);
    }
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

  const parsedBill = parseFloat(billAmount);
  const billNum = !isNaN(parsedBill) ? Math.round((parsedBill + Number.EPSILON) * 100) / 100 : NaN;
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
  discountAmt = Math.round((discountAmt + Number.EPSILON) * 100) / 100;
  const finalPayable = hasBill ? Math.round((Math.max(0, billNum - discountAmt) + Number.EPSILON) * 100) / 100 : 0;

  const handleRedeem = async () => {
    if (!token || !coupon) return;
    setError(null);
    try {
      const res = await redeemCashierCoupon(slug, token, coupon.coupon_id, hasBill ? billNum : null);
      setStatusMsg(
        `Redeemed ${res.code}! Final Payable: ₹${(res.final_payable_inr ?? finalPayable).toFixed(2)} (Visit #${res.new_visit_count})`
      );
      setCoupon({ ...coupon, is_redeemed: true, status: "redeemed" });
      refreshCounterData(token, "qr_scan");
    } catch (err: any) {
      setError(err.message || "Redemption failed.");
    }
  };

  const handleManualCapture = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    if (!/^[6-9]\d{9}$/.test(cmPhone)) {
      setError("Please enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.");
      return;
    }
    setError(null);
    setStatusMsg(null);
    try {
      const res = await cashierManualCapture(slug, token, {
        name: cmName.trim(),
        phone: cmPhone,
        birth_month: Number(cmMonth),
        birth_day: Number(cmDay),
      });
      setStatusMsg(res.message);
      setCmName("");
      setCmPhone("");
      setCmMonth("");
      setCmDay("");
      refreshCounterData(token, "cashier_manual");
    } catch (err: any) {
      setError(err.message || "Could not save customer.");
    }
  };

  // STRICT ISOLATION: Zero links to Owner Dashboard or Super Admin
  if (!token) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F8FB] px-4 py-8">
        <div className="w-full max-w-sm lf-card-elevated rounded-3xl p-6 text-center">
          <h1 className="text-xl font-bold text-[#0F172A]">Cashier Counter PIN</h1>
          <p className="mt-1 text-xs text-[#475569]">
            Enter 4-digit PIN for <span className="font-mono font-semibold">{slug}</span>
          </p>
          <div className="mt-3 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-2 text-xs text-[#0B63F6]">
            Demo 4-Digit Cashier PIN: <code className="font-mono text-sm font-bold">1234</code>
          </div>
          {error && <p className="mt-3 rounded-lg bg-rose-50 p-2 text-xs font-medium text-rose-700">{error}</p>}
          <div className="my-5 flex justify-center gap-3">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className={`h-3.5 w-3.5 rounded-full border-2 ${
                  pin.length > i ? "border-[#0B63F6] bg-[#0B63F6]" : "border-slate-300 bg-white"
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
            onClick={() => submitPin("1234")}
            className="mt-3 h-11 w-full rounded-xl bg-[#0F172A] text-xs font-semibold text-white hover:bg-slate-800"
          >
            Quick Unlock with Demo PIN (1234)
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F8FB] px-4 py-6">
      <div className="mx-auto max-w-xl space-y-4">
        <div className="lf-card flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-3.5">
          <div>
            <p className="text-sm font-bold text-[#0F172A]">{storeName}</p>
            <p className="text-[11px] font-semibold text-[#0B63F6]">
              {captureMode === "cashier_manual"
                ? "Active System: Cashier Manual Entry (No Gift Cards)"
                : "Active System: Scanner (QR + Rewards & Gift Cards)"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              try {
                sessionStorage.removeItem(`lf_cashier_session_${slug}`);
              } catch {}
              setToken(null);
              setPin("");
              setCoupon(null);
            }}
            className="rounded-lg border border-[#E2E8F0] bg-[#F6F8FB] px-3 py-1.5 text-xs font-semibold"
          >
            Lock
          </button>
        </div>

        {error && <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-700">{error}</div>}
        {statusMsg && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-800">{statusMsg}</div>}

        {/* SYSTEM 1: SCANNER SYSTEM — Voucher Verification + Live Bill Math */}
        {captureMode === "qr_scan" && (
          <>
            <div className="lf-card rounded-2xl p-5 space-y-4">
              <div>
                <h2 className="text-sm font-bold text-[#0F172A]">Verify &amp; Redeem QR Voucher</h2>
                <p className="text-xs text-[#64748B]">Scanner System is active — enter the customer&apos;s code or last 4 phone digits.</p>
              </div>
              <form onSubmit={handleVerify} className="flex flex-col gap-2 sm:flex-row">
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Coupon code (e.g. WELC-08-K9M4) or last 4 digits" className="h-11 flex-1 rounded-xl border border-[#E2E8F0] bg-white px-4 text-sm outline-none focus:border-[#0B63F6]" />
                <button type="submit" className="h-11 rounded-xl bg-[#0B63F6] px-6 text-sm font-semibold text-white hover:bg-[#0952CC]">Verify</button>
              </form>
              <p className="text-[11px] text-[#64748B]">
                Demo vouchers: <code className="font-mono font-semibold text-[#0F172A]">WELC-08-K9M4</code> (8% OFF) ·{" "}
                <code className="font-mono font-semibold text-[#0F172A]">GIFT-250-P4X7</code> (₹250 Gift Card, min ₹799)
              </p>

              {coupon && (
                <div
                  className={`rounded-xl border p-5 ${
                    coupon.status === "valid"
                      ? "border-emerald-300 bg-emerald-50"
                      : coupon.status === "upcoming"
                      ? "border-amber-300 bg-amber-50"
                      : "border-rose-300 bg-rose-50"
                  }`}
                >
                  <span
                    className={`rounded-md px-2.5 py-1 text-[11px] font-bold uppercase text-white ${
                      coupon.status === "valid"
                        ? "bg-emerald-600"
                        : coupon.status === "upcoming"
                        ? "bg-amber-600"
                        : "bg-rose-600"
                    }`}
                  >
                    {coupon.status === "valid"
                      ? "Valid Voucher (One-Time Use)"
                      : coupon.status === "upcoming"
                      ? "Next-Visit Pass (Unlocks Next Visit)"
                      : coupon.status === "expired"
                      ? "Expired — No Validation"
                      : "Already Used — One-Time Only"}
                  </span>
                  <h2 className="mt-2 text-2xl font-bold text-[#0F172A]">{coupon.reward_badge}</h2>
                  <p className="mt-1 text-xs text-[#475569]">
                    {coupon.customer_name} ({coupon.masked_phone}) · Visit #{coupon.visit_count} · Code: <code className="font-mono font-bold">{coupon.code}</code>
                  </p>
                  {coupon.status === "expired" && (
                    <p className="mt-2 rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-700">
                      This one-time voucher has expired and has no validity. It cannot be redeemed.
                    </p>
                  )}
                  {coupon.status === "redeemed" && (
                    <p className="mt-2 rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-700">
                      This one-time voucher was already redeemed and cannot be validated again.
                    </p>
                  )}
                  {coupon.status === "upcoming" && (
                    <p className="mt-2 rounded-lg border border-amber-200 bg-white px-3 py-2 text-xs font-medium text-amber-900">
                      This &quot;Next Time You Can Have It&quot; gift pass unlocks on the customer&apos;s next visit
                      {coupon.valid_from ? ` (from ${new Date(coupon.valid_from).toLocaleString()})` : ""}.
                    </p>
                  )}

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
          </>
        )}

        {/* SYSTEM 2: CASHIER MANUAL SYSTEM — Add Customer Data Only (NO Gift Card / NO Voucher) */}
        {captureMode === "cashier_manual" && (
          <>
            <div className="lf-card rounded-2xl p-5 space-y-4">
              <div>
                <span className="inline-block rounded-full bg-[#EFF6FF] px-3 py-0.5 text-[11px] font-semibold text-[#0B63F6]">
                  Manual Entry Only · No Gift Card Issued
                </span>
                <h2 className="mt-2 text-base font-bold text-[#0F172A]">Add Customer to Store Database</h2>
                <p className="text-xs text-[#475569]">
                  Ask the guest for their Name, 10-digit WhatsApp Number, and Birthday to save them into your shop&apos;s customer list.
                </p>
              </div>
              <form onSubmit={handleManualCapture} className="space-y-3 text-xs">
                <div>
                  <label className="font-semibold text-[#0F172A]">Customer Name</label>
                  <input
                    required
                    minLength={2}
                    value={cmName}
                    onChange={(e) => setCmName(e.target.value)}
                    placeholder="e.g., Aarav Sharma"
                    className="mt-1 h-12 w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-sm outline-none focus:border-[#0B63F6]"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between">
                    <label className="font-semibold text-[#0F172A]">10-Digit WhatsApp Number</label>
                    <span className={`font-mono text-[11px] ${cmPhone.length === 10 ? "text-emerald-600 font-semibold" : "text-[#64748B]"}`}>
                      {cmPhone.length}/10
                    </span>
                  </div>
                  <div className="mt-1 flex h-12 items-center rounded-xl border border-[#E2E8F0] bg-white px-3.5 focus-within:border-[#0B63F6]">
                    <span className="pr-2 text-sm font-medium text-[#64748B]">+91</span>
                    <input
                      required
                      inputMode="numeric"
                      maxLength={10}
                      pattern="[6-9][0-9]{9}"
                      value={cmPhone}
                      onChange={(e) => setCmPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                      placeholder="9876543210"
                      className="w-full bg-transparent text-sm tracking-wide outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="font-semibold text-[#0F172A]">Birthday</label>
                  <div className="mt-1 grid grid-cols-2 gap-3">
                    <select
                      required
                      value={cmMonth}
                      onChange={(e) => setCmMonth(e.target.value)}
                      className="h-12 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm outline-none focus:border-[#0B63F6]"
                    >
                      <option value="">Birth Month</option>
                      {MONTHS.map((m, i) => (
                        <option key={m} value={i + 1}>{m}</option>
                      ))}
                    </select>
                    <select
                      required
                      value={cmDay}
                      onChange={(e) => setCmDay(e.target.value)}
                      className="h-12 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm outline-none focus:border-[#0B63F6]"
                    >
                      <option value="">Birth Day</option>
                      {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                        <option key={d} value={d}>{d}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <button type="submit" className="h-12 w-full rounded-xl bg-[#0B63F6] text-sm font-semibold text-white hover:bg-[#0952CC]">
                  Save Customer to Database
                </button>
              </form>
            </div>

            <div className="lf-card rounded-2xl p-5 space-y-3">
              <h2 className="text-sm font-bold text-[#0F172A]">Saved Customers ({manualCustomers.length})</h2>
              {manualCustomers.length === 0 ? (
                <p className="text-xs text-[#64748B]">No customers added yet at this counter.</p>
              ) : (
                <div className="space-y-2">
                  {manualCustomers.slice(0, 10).map((c) => (
                    <div key={c.id} className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F6F8FB] px-3 py-2 text-xs">
                      <div>
                        <p className="font-semibold text-[#0F172A]">{c.name}</p>
                        <p className="font-mono text-[11px] text-[#64748B]">
                          {c.masked_phone} · Bday: {c.birth_day && c.birth_month ? `${c.birth_day}/${c.birth_month}` : "—"}
                        </p>
                      </div>
                      <span className="rounded-full bg-[#EFF6FF] px-2.5 py-0.5 font-semibold text-[#0B63F6]">
                        Visit #{c.visit_count}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
