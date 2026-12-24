"use client";
import { useEffect, useState } from "react";
import { useAuth, UserButton } from "@clerk/nextjs";
import Image from "next/image";
import Link from "next/link";
import { QrCodeCanvas } from "@/components/QrCodeCanvas";
import {
  addCashierStaff,
  CashierStaffItem,
  checkSubscriptionAlert,
  CustomRewardSlot,
  deleteCashierStaff,
  downloadOwnerCustomersExcel,
  enhanceOwnerMessageWithAi,
  getCashierInvite,
  getManualHistory,
  getOwnerCustomers,
  getOwnerOverview,
  listCashierStaff,
  OwnerAnalyticsResponse,
  previewManualDispatch,
  sendManualDispatch,
  simulateOwnerDiscount,
  toggleCashierStaff,
  updateOwnerCashierPin,
  updateOwnerSettings,
  uploadOwnerPromoImage,
} from "@/lib/apiClient";

import { ClerkSetupNotice } from "@/components/ClerkSetupNotice";
import { isClerkConfigured } from "@/lib/clerkConfig";

const DEFAULT_SLOTS: CustomRewardSlot[] = [
  { label: "Better Luck Next Time", discount_percent: 0, weight: 30, is_jackpot: false, is_better_luck: true },
  { label: "5% OFF", discount_percent: 5, weight: 50, is_jackpot: false, is_better_luck: false },
  { label: "8% OFF", discount_percent: 8, weight: 15, is_jackpot: false, is_better_luck: false },
  { label: "15% Jackpot", discount_percent: 15, weight: 5, is_jackpot: true, is_better_luck: false },
];

export default function OwnerDashboardPage() {
  if (!isClerkConfigured()) {
    return <ClerkSetupNotice title="Owner Portal (Clerk)" />;
  }
  return <OwnerDashboardWithClerk />;
}

function OwnerDashboardWithClerk() {
  const { getToken } = useAuth();
  const [tab, setTab] = useState<"overview" | "messaging" | "rewards" | "standee" | "cashiers" | "customers">("overview");
  const [overview, setOverview] = useState<OwnerAnalyticsResponse | null>(null);
  const [customers, setCustomers] = useState<any[]>([]);
  const [staff, setStaff] = useState<CashierStaffItem[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [renewalAlert, setRenewalAlert] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Messaging + AI Enhancer + Image Upload + Gift Card / Promo Dispatch
  const [msgType, setMsgType] = useState<"discount_offer" | "gift_card" | "freebie_perk" | "new_arrival" | "festival_greeting" | "vip_invite" | "custom_announcement">("discount_offer");
  const [targetMode, setTargetMode] = useState<"all_opted_in" | "segment" | "single_customer">("all_opted_in");
  const [targetSegment, setTargetSegment] = useState("inactive_30d");
  const [targetCustomerId, setTargetCustomerId] = useState("");
  const [headline, setHeadline] = useState("Weekend VIP Treat");
  const [rawMsg, setRawMsg] = useState("Drop by this weekend for a special treat on us!");
  const [imageUrl, setImageUrl] = useState("");
  const [uploadingImg, setUploadingImg] = useState(false);
  const [includeReward, setIncludeReward] = useState(true);
  const [giftAmt, setGiftAmt] = useState(250);
  const [discountPct, setDiscountPct] = useState(10);
  const [minBill, setMinBill] = useState(0);
  const [freebieLabel, setFreebieLabel] = useState("1 Free Cold Coffee");
  const [dispatchPreview, setDispatchPreview] = useState<any>(null);
  const [sendingMsg, setSendingMsg] = useState(false);

  // Discount settings (95/5 + daily cap + custom slots + simulation)
  const [discountMode, setDiscountMode] = useState<"weighted_default" | "custom_outcomes">("weighted_default");
  const [safePct, setSafePct] = useState(95);
  const [dailyCap, setDailyCap] = useState(1);
  const [minDisc, setMinDisc] = useState(1);
  const [safeCap, setSafeCap] = useState(10);
  const [maxDisc, setMaxDisc] = useState(20);
  const [slots, setSlots] = useState<CustomRewardSlot[]>(DEFAULT_SLOTS);
  const [simResult, setSimResult] = useState<any>(null);

  // Cashier PIN + Staff
  const [newPin, setNewPin] = useState("");
  const [staffName, setStaffName] = useState("");
  const [staffPhone, setStaffPhone] = useState("");
  const [staffRole, setStaffRole] = useState("Cashier");

  useEffect(() => {
    (async () => {
      const token = await getToken();
      if (!token) return;
      try {
        const [ov, cust, stf, alert, hist] = await Promise.all([
          getOwnerOverview(token),
          getOwnerCustomers(token),
          listCashierStaff(token),
          checkSubscriptionAlert(token),
          getManualHistory(token).catch(() => ({ items: [] })),
        ]);
        setOverview(ov);
        setCustomers(cust.items || []);
        setStaff(stf || []);
        setHistory(hist.items || []);
        if (ov?.store) {
          setDiscountMode(ov.store.discount_mode || "weighted_default");
          setSafePct(Math.round((ov.store.safe_weight ?? 0.95) * 100));
          setDailyCap(ov.store.daily_jackpot_limit ?? 1);
          setMinDisc(ov.store.min_discount ?? 1);
          setSafeCap(ov.store.safe_cap ?? 10);
          setMaxDisc(ov.store.max_discount ?? 20);
          if (Array.isArray(ov.store.custom_reward_slots) && ov.store.custom_reward_slots.length > 0) {
            setSlots(ov.store.custom_reward_slots);
          }
        }
        if (alert?.show_popup && alert.message) setRenewalAlert(alert.message);
      } catch (e: any) {
        setToast(e.message || "Unable to load store portal.");
      }
    })();
  }, [getToken]);

  const buildDispatchPayload = () => {
    const rewardConfig =
      !includeReward || msgType === "new_arrival" || msgType === "vip_invite" || msgType === "custom_announcement"
        ? null
        : msgType === "gift_card"
        ? { reward_type: "flat_gift_card", flat_amount_inr: giftAmt, min_bill_inr: minBill, validity_days: 14 }
        : msgType === "freebie_perk"
        ? { reward_type: "freebie_item", freebie_label: freebieLabel, min_bill_inr: minBill, validity_days: 14 }
        : { reward_type: "percent_discount", discount_percent: discountPct, min_bill_inr: minBill, validity_days: 14 };

    return {
      message_type: msgType,
      target_mode: targetMode,
      target_segment: targetMode === "segment" ? targetSegment : null,
      target_customer_id: targetMode === "single_customer" ? targetCustomerId : null,
      message_headline: headline,
      custom_body_note: rawMsg,
      reward_config: rewardConfig,
      image_url: imageUrl.trim() || null,
      ai_enhanced: true,
    };
  };

  const handleAiEnhance = async () => {
    const token = await getToken();
    if (!token) return;
    try {
      const highlight =
        msgType === "gift_card"
          ? `₹${giftAmt} Gift Card`
          : msgType === "freebie_perk"
          ? freebieLabel
          : includeReward
          ? `${discountPct}% OFF`
          : undefined;
      const res = await enhanceOwnerMessageWithAi(token, {
        raw_message: rawMsg,
        offer_highlight: highlight,
        image_url: imageUrl.trim() || undefined,
      });
      setRawMsg(res.enhanced_message);
      setToast("Message enhanced with engaging AI copy!");
    } catch (e: any) {
      setToast(e.message);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const token = await getToken();
    if (!token) return;
    setUploadingImg(true);
    try {
      const up = await uploadOwnerPromoImage(token, f);
      setImageUrl(up.image_url);
      setToast("Promo image uploaded for WhatsApp header!");
    } catch (err: any) {
      setToast(err.message || "Image upload failed.");
    } finally {
      setUploadingImg(false);
    }
  };

  const handlePreviewDispatch = async () => {
    const token = await getToken();
    if (!token) return;
    try {
      const prev = await previewManualDispatch(token, buildDispatchPayload());
      setDispatchPreview(prev);
    } catch (e: any) {
      setToast(e.message || "Preview failed.");
    }
  };

  const handleSendDispatch = async () => {
    const token = await getToken();
    if (!token) return;
    setSendingMsg(true);
    try {
      const res = await sendManualDispatch(token, buildDispatchPayload());
      setToast(`Queued ${res.queued_count} WhatsApp message(s) (${res.skipped_antispam_count} skipped by anti-spam).`);
      setDispatchPreview(null);
      const hist = await getManualHistory(token).catch(() => ({ items: [] }));
      setHistory(hist.items || []);
    } catch (e: any) {
      setToast(e.message || "Dispatch failed.");
    } finally {
      setSendingMsg(false);
    }
  };

  const handleSaveRewards = async () => {
    const token = await getToken();
    if (!token) return;
    try {
      await updateOwnerSettings(token, {
        discount_mode: discountMode,
        safe_weight: safePct / 100,
        daily_jackpot_limit: dailyCap,
        min_discount: minDisc,
        safe_cap: safeCap,
        max_discount: maxDisc,
        custom_reward_slots: slots,
      });
      setToast("Discount rules & custom slots saved.");
    } catch (e: any) {
      setToast(e.message || "Could not save discount rules.");
    }
  };

  const handleSimulate = async () => {
    const token = await getToken();
    if (!token) return;
    try {
      const sim = await simulateOwnerDiscount(token, {
        min_discount: minDisc,
        max_discount: maxDisc,
        safe_cap: safeCap,
        safe_weight: safePct / 100,
        discount_mode: discountMode,
        custom_reward_slots: slots,
        visit_count: 1,
        daily_jackpot_limit: 1000,
        trials: 1000,
      });
      setSimResult(sim);
    } catch (e: any) {
      setToast(e.message || "Simulation failed.");
    }
  };

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = await getToken();
    if (!token) return;
    try {
      await updateOwnerCashierPin(token, newPin);
      setNewPin("");
      setToast("Cashier PIN updated securely.");
    } catch (err: any) {
      setToast(err.message);
    }
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = await getToken();
    if (!token) return;
    try {
      const added = await addCashierStaff(token, { name: staffName, phone: staffPhone, role: staffRole });
      setStaff((prev) => [added, ...prev]);
      setStaffName("");
      setStaffPhone("");
      setToast(`Authorized ${added.name} for cashier access.`);
    } catch (err: any) {
      setToast(err.message);
    }
  };

  const handleSendInvite = async (staffId: string) => {
    const token = await getToken();
    if (!token) return;
    const inv = await getCashierInvite(token, staffId, window.location.origin);
    window.open(inv.whatsapp_url, "_blank", "noopener,noreferrer");
  };

  const handleExcelDownload = async () => {
    const token = await getToken();
    if (!token) return;
    await downloadOwnerCustomersExcel(token, overview?.store?.slug || "shop");
  };

  const storeSlug = overview?.store?.slug || "your-shop";
  const uniqueQrToken = overview?.store?.unique_qr_token || "UNIQUE-QR";
  const origin = typeof window !== "undefined" ? window.location.origin : "https://app.loyalfrost.in";
  const qrUrl = `${origin}/c/${storeSlug}?qr=${uniqueQrToken}`;

  return (
    <div className="min-h-screen bg-[#F6F8FB] pb-16">
      {/* Owner Header — Super Admin is intentionally NEVER linked here */}
      <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/">
            <Image src="/assets/loyalfrost-logo-full.png" alt="LoyalFrost" width={140} height={32} className="h-7 w-auto" />
          </Link>
          <div className="flex items-center gap-3">
            <span className="hidden sm:inline-block rounded-full bg-[#EFF6FF] px-3 py-1 text-[11px] font-semibold text-[#0B63F6]">
              Owner Portal · Clerk Verified
            </span>
            <UserButton />
          </div>
        </div>
      </header>

      {/* Once-Per-Day Subscription Renewal Modal */}
      {renewalAlert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-2xl">
            <h3 className="text-base font-bold text-[#0F172A]">Subscription Renewing Soon</h3>
            <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950">{renewalAlert}</p>
            <p className="mt-2 text-[11px] text-[#64748B]">Shown only once per day. A WhatsApp reminder is also sent 2 days before expiry.</p>
            <button type="button" onClick={() => setRenewalAlert(null)} className="mt-4 h-11 w-full rounded-xl bg-[#0B63F6] text-xs font-semibold text-white">Got It</button>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6">
        {toast && <div className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-3 text-xs font-semibold text-[#0B63F6]">{toast}</div>}

        {overview?.store?.is_trial_demo && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
            <b>1-Day Trial Mode Active</b> · Trial expires{" "}
            {overview.store.trial_expires_at ? new Date(overview.store.trial_expires_at).toLocaleString() : "in 24 hours"}.
          </div>
        )}

        <div className="lf-card rounded-2xl p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="text-lg font-bold text-[#0F172A]">{overview?.store?.name || "Your Shop Portal"}</h1>
              <p className="text-xs text-[#64748B]">
                Capture Mode: <b>{overview?.store?.capture_mode === "cashier_manual" ? "Cashier Manual ONLY" : "QR Scan ONLY"}</b> ·{" "}
                {overview?.store?.is_demo_mode ? "Demo Simulation Mode" : "Meta WhatsApp Live"}
              </p>
            </div>
            <Link href={`/redeem/${storeSlug}`} className="rounded-lg border border-[#E2E8F0] bg-[#F6F8FB] px-3 py-1.5 text-xs font-semibold text-[#0F172A]">
              Open Cashier Counter →
            </Link>
          </div>
          <div className="mt-3 flex gap-1.5 overflow-x-auto no-scrollbar border-t border-[#E2E8F0] pt-3">
            {[
              { id: "overview", label: "Overview" },
              { id: "messaging", label: "AI Messaging & Gift Cards" },
              { id: "rewards", label: "95/5 & Custom Odds" },
              { id: "standee", label: "Unique QR" },
              { id: "cashiers", label: `Cashier & Staff (${staff.length})` },
              { id: "customers", label: `Visits & Excel (${customers.length})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as any)}
                className={`shrink-0 rounded-lg px-3.5 py-2 text-xs font-semibold ${tab === t.id ? "bg-[#0F172A] text-white" : "bg-[#F6F8FB] text-[#475569]"}`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {tab === "overview" && (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <div className="lf-card rounded-2xl p-5"><p className="text-xs text-[#475569]">Customers</p><p className="mt-2 text-3xl font-bold">{overview?.kpis?.total_customers ?? customers.length}</p></div>
            <div className="lf-card rounded-2xl p-5"><p className="text-xs text-[#475569]">Repeat Revenue</p><p className="mt-2 text-3xl font-bold">₹{(overview?.kpis?.repeat_revenue_inr ?? 0).toLocaleString("en-IN")}</p></div>
            <div className="lf-card rounded-2xl p-5"><p className="text-xs text-[#475569]">Redemption Rate</p><p className="mt-2 text-3xl font-bold text-emerald-700">{overview?.kpis?.redemption_rate_pct ?? 0}%</p></div>
            <div className="lf-card rounded-2xl p-5"><p className="text-xs text-[#475569]">WhatsApp Sent (Month)</p><p className="mt-2 text-3xl font-bold">{overview?.kpis?.monthly_messages_sent ?? 0}</p></div>
          </div>
        )}

        {tab === "messaging" && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="lf-card rounded-2xl p-5 space-y-4 lg:col-span-7 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-[#0F172A]">Rich AI WhatsApp Composer &amp; Gift Cards</h2>
                  <button type="button" onClick={handleAiEnhance} className="rounded-lg bg-[#0B63F6] px-3 py-1.5 font-semibold text-white">Enhance with AI</button>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="font-semibold text-[#0F172A]">Campaign Type</label>
                    <select value={msgType} onChange={(e) => setMsgType(e.target.value as any)} className="mt-1 h-10 w-full rounded-xl border border-[#E2E8F0] bg-white px-2.5">
                      <option value="discount_offer">Discount Offer</option>
                      <option value="gift_card">Digital Gift Card (₹)</option>
                      <option value="freebie_perk">Freebie Perk</option>
                      <option value="new_arrival">New Arrival</option>
                      <option value="festival_greeting">Festival Greeting</option>
                      <option value="vip_invite">VIP Invite</option>
                    </select>
                  </div>
                  <div>
                    <label className="font-semibold text-[#0F172A]">Audience</label>
                    <select value={targetMode} onChange={(e) => setTargetMode(e.target.value as any)} className="mt-1 h-10 w-full rounded-xl border border-[#E2E8F0] bg-white px-2.5">
                      <option value="all_opted_in">All Opted-In</option>
                      <option value="segment">Smart Segment</option>
                      <option value="single_customer">1 Customer</option>
                    </select>
                  </div>
                  {targetMode === "segment" && (
                    <div>
                      <label className="font-semibold text-[#0F172A]">Segment</label>
                      <select value={targetSegment} onChange={(e) => setTargetSegment(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-[#E2E8F0] bg-white px-2.5">
                        <option value="inactive_30d">Inactive 30+ days</option>
                        <option value="vip_3plus_visits">VIP (3+ visits)</option>
                        <option value="birthdays_this_month">Birthdays This Month</option>
                        <option value="new_1_visit">1st-Visit Guests</option>
                      </select>
                    </div>
                  )}
                  {targetMode === "single_customer" && (
                    <div>
                      <label className="font-semibold text-[#0F172A]">Select Customer</label>
                      <select value={targetCustomerId} onChange={(e) => setTargetCustomerId(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-[#E2E8F0] bg-white px-2.5">
                        <option value="">Choose guest...</option>
                        {customers.map((c) => (
                          <option key={c.id} value={c.id}>{c.name} ({c.masked_phone || c.phone})</option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <div>
                  <label className="font-semibold text-[#0F172A]">Headline</label>
                  <input value={headline} onChange={(e) => setHeadline(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-[#E2E8F0] px-3 text-sm" />
                </div>

                <textarea rows={4} value={rawMsg} onChange={(e) => setRawMsg(e.target.value)} className="w-full rounded-xl border border-[#E2E8F0] p-3 text-sm outline-none focus:border-[#0B63F6]" />

                {msgType === "gift_card" && (
                  <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#F6F8FB] p-3">
                    <div>
                      <label className="font-semibold">Gift Card Value (₹)</label>
                      <input type="number" min={10} value={giftAmt} onChange={(e) => setGiftAmt(Number(e.target.value))} className="mt-1 h-10 w-full rounded-xl border border-[#E2E8F0] bg-white px-3" />
                    </div>
                    <div>
                      <label className="font-semibold">Min Bill (₹)</label>
                      <input type="number" min={0} value={minBill} onChange={(e) => setMinBill(Number(e.target.value))} className="mt-1 h-10 w-full rounded-xl border border-[#E2E8F0] bg-white px-3" />
                    </div>
                  </div>
                )}

                {msgType === "discount_offer" && (
                  <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#F6F8FB] p-3">
                    <div>
                      <label className="font-semibold">Discount %</label>
                      <input type="number" min={1} max={95} value={discountPct} onChange={(e) => setDiscountPct(Number(e.target.value))} className="mt-1 h-10 w-full rounded-xl border border-[#E2E8F0] bg-white px-3" />
                    </div>
                    <div className="flex items-end">
                      <label className="flex items-center gap-2 font-semibold">
                        <input type="checkbox" checked={includeReward} onChange={(e) => setIncludeReward(e.target.checked)} />
                        Attach Unique Voucher Code
                      </label>
                    </div>
                  </div>
                )}

                {msgType === "freebie_perk" && (
                  <div className="rounded-xl bg-[#F6F8FB] p-3">
                    <label className="font-semibold">Freebie Item</label>
                    <input value={freebieLabel} onChange={(e) => setFreebieLabel(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-[#E2E8F0] bg-white px-3" />
                  </div>
                )}

                <div className="space-y-2 rounded-xl border border-dashed border-[#E2E8F0] bg-[#F6F8FB] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>Attach offer photo for Meta v21.0 media header</span>
                    <label className="cursor-pointer rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 font-semibold">
                      {uploadingImg ? "Uploading..." : "Upload Image"}
                      <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleImageUpload} className="hidden" />
                    </label>
                  </div>
                  <input value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="Or paste https:// image URL" className="h-9 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs" />
                </div>

                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={handlePreviewDispatch} className="h-11 rounded-xl border border-[#E2E8F0] bg-white px-4 font-semibold text-[#0F172A] hover:border-[#0B63F6]">
                    Preview Anti-Spam &amp; Cost
                  </button>
                  <button type="button" disabled={sendingMsg} onClick={handleSendDispatch} className="h-11 flex-1 rounded-xl bg-emerald-600 px-5 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">
                    {sendingMsg ? "Sending..." : "Send WhatsApp Campaign"}
                  </button>
                </div>
              </div>

              <div className="lf-card rounded-2xl p-5 lg:col-span-5 space-y-3">
                <p className="text-xs font-semibold uppercase text-[#64748B]">WhatsApp Preview</p>
                <div className="overflow-hidden rounded-xl border border-emerald-200 bg-emerald-50 text-xs">
                  {imageUrl && <img src={imageUrl} alt="Campaign attachment" className="max-h-48 w-full object-cover" />}
                  <p className="whitespace-pre-line p-4">{dispatchPreview?.sample_whatsapp_bubble_text || rawMsg}</p>
                </div>
                {dispatchPreview && (
                  <div className="rounded-xl border border-[#E2E8F0] bg-[#F6F8FB] p-3 text-xs space-y-1">
                    <p>Eligible: <b>{dispatchPreview.eligible_to_send_count}</b> / {dispatchPreview.total_matched_customers} · Skipped (Anti-Spam): <b>{dispatchPreview.skipped_antispam_count}</b></p>
                    <p>Est. Meta Cost: <b>₹{dispatchPreview.estimated_meta_cost_inr}</b></p>
                    <p className="text-[#64748B]">{dispatchPreview.antispam_explanation}</p>
                  </div>
                )}
                {history.length > 0 && (
                  <div className="pt-2 border-t border-[#E2E8F0] space-y-1.5">
                    <p className="text-xs font-bold text-[#0F172A]">Recent Dispatches</p>
                    {history.slice(0, 4).map((h) => (
                      <div key={h.id} className="rounded-lg bg-[#F6F8FB] p-2.5 text-[11px]">
                        <p className="font-semibold">{h.message_headline} · {h.sent_count}/{h.eligible_count} sent</p>
                        <p className="text-[#64748B]">{h.redeemed_count} redeemed · ₹{h.estimated_cost_inr}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {tab === "rewards" && (
          <div className="lf-card rounded-2xl p-5 space-y-5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#0F172A]">95/5 Margin Engine, Daily Jackpot Cap &amp; Custom Outcomes</h2>
              <div className="flex gap-1.5 rounded-xl bg-[#F6F8FB] p-1 border border-[#E2E8F0]">
                <button type="button" onClick={() => setDiscountMode("weighted_default")} className={`rounded-lg px-3 py-1.5 font-semibold ${discountMode === "weighted_default" ? "bg-[#0F172A] text-white" : "text-[#475569]"}`}>95/5 Weighted</button>
                <button type="button" onClick={() => setDiscountMode("custom_outcomes")} className={`rounded-lg px-3 py-1.5 font-semibold ${discountMode === "custom_outcomes" ? "bg-[#0F172A] text-white" : "text-[#475569]"}`}>Custom Outcomes</button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F6F8FB] p-4">
                <div className="flex justify-between font-semibold"><span>Safe Zone vs Jackpot</span><span className="text-[#0B63F6]">{safePct}% / {100 - safePct}%</span></div>
                <input type="range" min={50} max={99} value={safePct} onChange={(e) => setSafePct(Number(e.target.value))} className="mt-3 w-full" />
              </div>
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F6F8FB] p-4">
                <label className="font-semibold">Daily Jackpot Limit</label>
                <input type="number" min={0} max={50} value={dailyCap} onChange={(e) => setDailyCap(Number(e.target.value))} className="mt-2 h-10 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 font-semibold" />
              </div>
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F6F8FB] p-4">
                <label className="font-semibold">Safe Min / Cap (%)</label>
                <div className="mt-2 flex gap-2">
                  <input type="number" min={1} max={95} value={minDisc} onChange={(e) => setMinDisc(Number(e.target.value))} className="h-10 w-full rounded-xl border border-[#E2E8F0] bg-white px-2.5 font-semibold" />
                  <input type="number" min={1} max={95} value={safeCap} onChange={(e) => setSafeCap(Number(e.target.value))} className="h-10 w-full rounded-xl border border-[#E2E8F0] bg-white px-2.5 font-semibold" />
                </div>
              </div>
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F6F8FB] p-4">
                <label className="font-semibold">Max Jackpot (%)</label>
                <input type="number" min={1} max={95} value={maxDisc} onChange={(e) => setMaxDisc(Number(e.target.value))} className="mt-2 h-10 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 font-semibold" />
              </div>
            </div>

            {discountMode === "custom_outcomes" && (
              <div className="space-y-2 rounded-xl border border-[#E2E8F0] p-4">
                <div className="flex items-center justify-between">
                  <p className="font-bold text-[#0F172A]">Custom Outcome Slots (Visit #2+ automatically strips Better Luck)</p>
                  <button
                    type="button"
                    onClick={() => setSlots((prev) => [...prev, { label: "10% OFF", discount_percent: 10, weight: 10, is_jackpot: false, is_better_luck: false }])}
                    className="rounded-lg bg-[#EFF6FF] px-3 py-1.5 font-semibold text-[#0B63F6]"
                  >
                    + Add Slot
                  </button>
                </div>
                {slots.map((sl, idx) => (
                  <div key={idx} className="grid grid-cols-2 gap-2 sm:grid-cols-6 items-center bg-[#F6F8FB] p-2.5 rounded-xl">
                    <input value={sl.label} onChange={(e) => setSlots(slots.map((x, i) => i === idx ? { ...x, label: e.target.value } : x))} placeholder="Label" className="h-9 rounded-lg border border-[#E2E8F0] bg-white px-2.5 col-span-2" />
                    <input type="number" min={0} max={95} value={sl.discount_percent} onChange={(e) => setSlots(slots.map((x, i) => i === idx ? { ...x, discount_percent: Number(e.target.value), is_better_luck: Number(e.target.value) === 0 } : x))} placeholder="%" className="h-9 rounded-lg border border-[#E2E8F0] bg-white px-2.5" />
                    <input type="number" min={1} value={sl.weight} onChange={(e) => setSlots(slots.map((x, i) => i === idx ? { ...x, weight: Number(e.target.value) } : x))} placeholder="Weight" className="h-9 rounded-lg border border-[#E2E8F0] bg-white px-2.5" />
                    <label className="flex items-center gap-1.5"><input type="checkbox" checked={sl.is_jackpot} onChange={(e) => setSlots(slots.map((x, i) => i === idx ? { ...x, is_jackpot: e.target.checked } : x))} />Jackpot</label>
                    <button type="button" onClick={() => setSlots(slots.filter((_, i) => i !== idx))} className="rounded-lg bg-rose-50 px-2.5 py-1.5 font-semibold text-rose-700">Delete</button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={handleSaveRewards} className="h-11 rounded-xl bg-[#0B63F6] px-5 font-semibold text-white">Save Discount Rules</button>
              <button type="button" onClick={handleSimulate} className="h-11 rounded-xl border border-[#E2E8F0] bg-white px-5 font-semibold text-[#0F172A]">Simulate 1,000 Rolls</button>
            </div>

            {simResult && (
              <div className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] p-4 space-y-1">
                <p className="font-bold text-[#0F172A]">
                  1,000-Roll Preview: Avg {simResult.average_discount_percent}% OFF · Safe {simResult.safe_zone_percent}% · Jackpot {simResult.jackpot_percent}% · Better Luck {simResult.better_luck_percent}%
                </p>
              </div>
            )}
          </div>
        )}

        {tab === "standee" && (
          <div className="mx-auto max-w-sm lf-card-elevated rounded-2xl p-6 text-center space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-[#0B63F6]">{overview?.store?.name || "Your Shop"}</p>
            <h2 className="text-xl font-bold">Unique Counter QR</h2>
            <QrCodeCanvas value={qrUrl} downloadName={`${storeSlug}-unique-qr`} />
            <p className="font-mono text-[11px] text-[#64748B] break-all">{qrUrl}</p>
            <button
              type="button"
              onClick={() => { navigator.clipboard?.writeText(qrUrl); setToast("Unique QR link copied!"); }}
              className="rounded-lg border border-[#E2E8F0] bg-[#F6F8FB] px-3 py-1.5 text-xs font-semibold"
            >
              Copy QR Link
            </button>
          </div>
        )}

        {tab === "cashiers" && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <form onSubmit={handleSavePin} className="lf-card rounded-2xl p-5 space-y-3 lg:col-span-5">
              <h2 className="text-base font-bold">Set Counter Cashier PIN</h2>
              <input required maxLength={6} minLength={4} pattern="[0-9]{4,6}" value={newPin} onChange={(e) => setNewPin(e.target.value)} placeholder="New 4–6 digit PIN" className="h-11 w-full rounded-xl border border-[#E2E8F0] px-3.5 font-mono text-sm tracking-widest" />
              <button type="submit" className="h-11 w-full rounded-xl bg-[#0F172A] text-xs font-semibold text-white">Save Cashier PIN</button>
            </form>
            <div className="lf-card rounded-2xl p-5 space-y-4 lg:col-span-7">
              <h2 className="text-base font-bold">Authorized Staff &amp; Send Access</h2>
              <form onSubmit={handleAddStaff} className="grid grid-cols-1 gap-2 sm:grid-cols-4 text-xs">
                <input required value={staffName} onChange={(e) => setStaffName(e.target.value)} placeholder="Staff Name" className="h-11 rounded-xl border border-[#E2E8F0] px-3" />
                <input required value={staffPhone} onChange={(e) => setStaffPhone(e.target.value)} placeholder="10-digit WhatsApp" className="h-11 rounded-xl border border-[#E2E8F0] px-3" />
                <input value={staffRole} onChange={(e) => setStaffRole(e.target.value)} placeholder="Role" className="h-11 rounded-xl border border-[#E2E8F0] px-3" />
                <button type="submit" className="h-11 rounded-xl bg-[#0B63F6] font-semibold text-white">+ Add</button>
              </form>
              <div className="space-y-2">
                {staff.map((stf) => (
                  <div key={stf.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F6F8FB] p-3 text-xs">
                    <div><p className="font-bold">{stf.name} · {stf.role}</p><p className="font-mono text-[11px] text-[#64748B]">{stf.phone_e164}</p></div>
                    <div className="flex gap-1.5">
                      <button type="button" onClick={() => handleSendInvite(stf.id)} className="rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white">Send WhatsApp</button>
                      <button type="button" onClick={async () => { const t = await getToken(); if (t) { await toggleCashierStaff(t, stf.id, !stf.is_active); setStaff(staff.map((x) => x.id === stf.id ? { ...x, is_active: !x.is_active } : x)); } }} className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 font-semibold">{stf.is_active ? "Pause" : "Allow"}</button>
                      <button type="button" onClick={async () => { const t = await getToken(); if (t) { await deleteCashierStaff(t, stf.id); setStaff(staff.filter((x) => x.id !== stf.id)); } }} className="rounded-lg bg-rose-50 px-2.5 py-1.5 font-semibold text-rose-700">Remove</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === "customers" && (
          <div className="lf-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold">Customer Visits &amp; Loyalty Tiers</h2>
                <p className="text-xs text-[#475569]">Download formatted Excel sheet (.xlsx) with visit counts.</p>
              </div>
              <button type="button" onClick={handleExcelDownload} className="rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700">Export Excel (.xlsx)</button>
            </div>
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead><tr className="border-b border-[#E2E8F0] text-[#64748B]"><th className="py-2 pr-4">Name</th><th className="py-2 pr-4">WhatsApp</th><th className="py-2 pr-4">Visits</th><th className="py-2">Loyalty Tier</th></tr></thead>
                <tbody>
                  {customers.map((c) => (
                    <tr key={c.id} className="border-b border-[#E2E8F0]/60">
                      <td className="py-3 pr-4 font-semibold">{c.name}</td>
                      <td className="py-3 pr-4 font-mono text-[#475569]">{c.masked_phone || c.phone}</td>
                      <td className="py-3 pr-4 font-bold text-[#0B63F6]">{c.visit_count ?? 1}</td>
                      <td className="py-3">{(c.visit_count ?? 1) >= 3 ? "VIP Jackpot Boost" : (c.visit_count ?? 1) === 2 ? "Repeat (6–10%)" : "First Visit"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="space-y-2 sm:hidden">
              {customers.map((c) => (
                <div key={c.id} className="rounded-xl border border-[#E2E8F0] bg-[#F6F8FB] p-3 text-xs flex justify-between items-center">
                  <div>
                    <p className="font-bold text-[#0F172A]">{c.name}</p>
                    <p className="font-mono text-[#64748B]">{c.masked_phone || c.phone}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-[#0B63F6]">Visits: {c.visit_count ?? 1}</p>
                    <p className="text-[11px] text-[#475569]">{(c.visit_count ?? 1) >= 3 ? "VIP Boost" : (c.visit_count ?? 1) === 2 ? "Repeat 6–10%" : "First Visit"}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
