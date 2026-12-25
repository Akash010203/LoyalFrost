"use client";
import { ReactNode, Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAuth, UserButton, SignIn } from "@clerk/nextjs";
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
  ownerDemoAuth,
  previewAutoRetention,
  previewManualDispatch,
  sendManualDispatch,
  simulateOwnerDiscount,
  toggleCashierStaff,
  updateOwnerAutomationRules,
  updateOwnerCashierPin,
  updateOwnerSettings,
  uploadOwnerPromoImage,
} from "@/lib/apiClient";
import { isClerkConfigured } from "@/lib/clerkConfig";

const DEFAULT_SLOTS: CustomRewardSlot[] = [
  { label: "Better Luck Next Time", discount_percent: 0, weight: 30, is_jackpot: false, is_better_luck: true },
  { label: "5% OFF", discount_percent: 5, weight: 50, is_jackpot: false, is_better_luck: false },
  { label: "8% OFF", discount_percent: 8, weight: 15, is_jackpot: false, is_better_luck: false },
  { label: "15% Jackpot", discount_percent: 15, weight: 5, is_jackpot: true, is_better_luck: false },
];

export default function OwnerDashboardPage() {
  if (!isClerkConfigured()) {
    return <OwnerDashboardDemoGate />;
  }
  return <OwnerDashboardWithClerk />;
}

function OwnerDashboardWithClerk() {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const stableGetToken = useCallback(() => getToken(), [getToken]);

  if (!isLoaded) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F8FB] text-sm text-[#475569]">
        Loading Clerk session...
      </div>
    );
  }

  if (!isSignedIn) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F6F8FB] px-4 py-8">
        <Suspense fallback={<div className="text-xs text-[#475569]">Loading sign-in...</div>}>
          <SignIn routing="hash" fallbackRedirectUrl="/dashboard" />
        </Suspense>
      </div>
    );
  }

  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center bg-[#F6F8FB] text-sm text-[#475569]">Loading Owner Portal...</div>}>
      <OwnerDashboardView
        getAuthToken={stableGetToken}
        badgeLabel="Owner Portal · Clerk Verified"
        authControl={<UserButton />}
      />
    </Suspense>
  );
}

function OwnerDashboardDemoGate() {
  const [demoToken, setDemoToken] = useState<string | null>(null);
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const saved = sessionStorage.getItem("lf_demo_owner_token");
    if (saved) setDemoToken(saved);
  }, []);

  const unlockWithPin = async (pinValue: string) => {
    if (pinValue.length !== 4) return;
    setLoading(true);
    setError(null);
    try {
      const res = await ownerDemoAuth(pinValue);
      sessionStorage.setItem("lf_demo_owner_token", res.access_token);
      setDemoToken(res.access_token);
    } catch (err: any) {
      setError(err.message || "Incorrect 4-digit Owner Demo PIN.");
      setPin("");
    } finally {
      setLoading(false);
    }
  };

  const handlePinDigit = (digit: string) => {
    setError(null);
    const next = (pin + digit).slice(0, 4);
    setPin(next);
    if (next.length === 4) {
      unlockWithPin(next);
    }
  };

  const getDemoToken = useCallback(async () => demoToken, [demoToken]);

  if (!demoToken) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F6F8FB] px-4 py-8">
        <Link href="/" className="mb-6">
          <Image src="/assets/loyalfrost-logo-full.png" alt="LoyalFrost" width={160} height={36} className="h-8 w-auto" />
        </Link>
        <div className="w-full max-w-sm lf-card-elevated rounded-3xl p-6 text-center space-y-4">
          <div>
            <span className="inline-block rounded-full bg-[#EFF6FF] px-3 py-1 text-[11px] font-semibold text-[#0B63F6]">
              Owner Demo Mode (Clerk Keys Pending)
            </span>
            <h1 className="mt-2 text-xl font-bold text-[#0F172A]">Owner Portal 4-Digit PIN</h1>
            <p className="mt-1 text-xs text-[#475569]">
              Demo 4-Digit Owner PIN: <code className="rounded bg-[#EFF6FF] px-1.5 py-0.5 font-mono font-bold text-[#0B63F6]">1234</code>
            </p>
          </div>
          {error && <p className="rounded-lg bg-rose-50 p-2 text-xs font-medium text-rose-700">{error}</p>}
          <div className="flex justify-center gap-3 py-1">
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
            disabled={loading}
            onClick={() => unlockWithPin("1234")}
            className="h-11 w-full rounded-xl bg-[#0F172A] text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {loading ? "Unlocking..." : "Quick Unlock with Demo PIN (1234)"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <OwnerDashboardView
      getAuthToken={getDemoToken}
      badgeLabel="Owner Demo (PIN: 1234)"
      authControl={
        <button
          type="button"
          onClick={() => {
            sessionStorage.removeItem("lf_demo_owner_token");
            setDemoToken(null);
            setPin("");
          }}
          className="rounded-lg border border-[#E2E8F0] bg-[#F6F8FB] px-3 py-1.5 text-xs font-semibold text-[#0F172A]"
        >
          Lock Demo
        </button>
      }
    />
  );
}

function OwnerDashboardView({
  getAuthToken,
  badgeLabel,
  authControl,
}: {
  getAuthToken: () => Promise<string | null>;
  badgeLabel: string;
  authControl: ReactNode;
}) {
  const searchParams = useSearchParams();
  const adminStoreId = searchParams.get("storeId");
  const [tab, setTab] = useState<"overview" | "messaging" | "autopilot" | "rewards" | "standee" | "cashiers" | "customers">("overview");
  const [overview, setOverview] = useState<OwnerAnalyticsResponse | null>(null);
  const [customers, setCustomers] = useState<any[]>([]);
  const [staff, setStaff] = useState<CashierStaffItem[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [renewalAlert, setRenewalAlert] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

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

  // Discount settings (95/5 + daily cap + custom slots + 3 Admin gift modes + simulation)
  const [giftRewardMode, setGiftRewardMode] = useState<"better_luck_next_visit" | "weighted_custom" | "standard_current">("weighted_custom");
  const [nextVisitPct, setNextVisitPct] = useState(8);
  const [discountMode, setDiscountMode] = useState<"weighted_default" | "custom_outcomes">("weighted_default");
  const [safePct, setSafePct] = useState(95);
  const [betterLuckPct, setBetterLuckPct] = useState(60);
  const [dailyCap, setDailyCap] = useState(1);
  const [minDisc, setMinDisc] = useState(1);
  const [safeCap, setSafeCap] = useState(10);
  const [maxDisc, setMaxDisc] = useState(20);
  const [slots, setSlots] = useState<CustomRewardSlot[]>(DEFAULT_SLOTS);
  const [simResult, setSimResult] = useState<any>(null);

  // Auto AI Retention (Autopilot: Birthdays, Normal Reminders, 1-20% / Custom Odds Link, Attached Images)
  const [autoRetentionEnabled, setAutoRetentionEnabled] = useState(true);
  const [autoBirthdayEnabled, setAutoBirthdayEnabled] = useState(true);
  const [autoInactivityEnabled, setAutoInactivityEnabled] = useState(true);
  const [autoExpiryNudgeEnabled, setAutoExpiryNudgeEnabled] = useState(true);
  const [autoIncludeDiscount, setAutoIncludeDiscount] = useState(true);
  const [autoLinkCustomOdds, setAutoLinkCustomOdds] = useState(true);
  const [autoBdayImageUrl, setAutoBdayImageUrl] = useState("");
  const [autoReminderImageUrl, setAutoReminderImageUrl] = useState("");
  const [bdayAdvanceDays, setBdayAdvanceDays] = useState(2);
  const [inactivityDays, setInactivityDays] = useState(30);
  const [maxAutoMonth, setMaxAutoMonth] = useState(1);
  const [minPromoCooldown, setMinPromoCooldown] = useState(14);
  const [aiVoice, setAiVoice] = useState("warm, comfortable, friendly, local Indian hospitality");
  const [autoPreview, setAutoPreview] = useState<any>(null);
  const [uploadingAutoTarget, setUploadingAutoTarget] = useState<"birthday" | "reminder" | null>(null);

  // Cashier PIN + Staff (1 or more cashiers, 10-digit WhatsApp + optional Gmail)
  const [newPin, setNewPin] = useState("");
  const [staffName, setStaffName] = useState("");
  const [staffPhone, setStaffPhone] = useState("");
  const [staffEmail, setStaffEmail] = useState("");
  const [staffRole, setStaffRole] = useState("Cashier");

  useEffect(() => {
    (async () => {
      const token = await getAuthToken();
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
          setGiftRewardMode(ov.store.gift_reward_mode || "weighted_custom");
          setNextVisitPct(ov.store.next_visit_reward_percent ?? 8);
          setDiscountMode(ov.store.discount_mode || "weighted_default");
          setSafePct(Math.round((ov.store.safe_weight ?? 0.95) * 100));
          setBetterLuckPct(Math.round((ov.store.better_luck_weight ?? 0.60) * 100));
          setDailyCap(ov.store.daily_jackpot_limit ?? 1);
          setMinDisc(ov.store.min_discount ?? 1);
          setSafeCap(ov.store.safe_cap ?? 10);
          setMaxDisc(ov.store.max_discount ?? 20);
          setAutoRetentionEnabled(ov.store.auto_retention_enabled ?? true);
          setAutoBirthdayEnabled(ov.store.auto_birthday_enabled ?? true);
          setAutoInactivityEnabled(ov.store.auto_inactivity_enabled ?? true);
          setAutoExpiryNudgeEnabled(ov.store.auto_expiry_nudge_enabled ?? true);
          setAutoIncludeDiscount(ov.store.auto_include_discount ?? true);
          setAutoLinkCustomOdds(ov.store.auto_link_custom_odds ?? true);
          setAutoBdayImageUrl(ov.store.auto_birthday_image_url || "");
          setAutoReminderImageUrl(ov.store.auto_reminder_image_url || "");
          setBdayAdvanceDays(ov.store.birthday_advance_days ?? 2);
          setInactivityDays(ov.store.inactivity_trigger_days ?? 30);
          setMaxAutoMonth(ov.store.max_auto_messages_per_month ?? 1);
          setMinPromoCooldown(ov.store.min_days_between_any_promo ?? 14);
          setAiVoice(ov.store.ai_brand_voice || "warm, comfortable, friendly, local Indian hospitality");
          if (Array.isArray(ov.store.custom_reward_slots) && ov.store.custom_reward_slots.length > 0) {
            setSlots(ov.store.custom_reward_slots);
          }
        }
        if (alert?.show_popup && alert.message) setRenewalAlert(alert.message);
      } catch (e: any) {
        setLoadError(e.message || "Unable to load store portal.");
      }
    })();
  }, [getAuthToken, adminStoreId]);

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
    const token = await getAuthToken();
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
    const token = await getAuthToken();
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
    const token = await getAuthToken();
    if (!token) return;
    try {
      const prev = await previewManualDispatch(token, buildDispatchPayload());
      setDispatchPreview(prev);
    } catch (e: any) {
      setToast(e.message || "Preview failed.");
    }
  };

  const handleSendDispatch = async () => {
    const token = await getAuthToken();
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
    const token = await getAuthToken();
    if (!token) return;
    try {
      await updateOwnerSettings(token, {
        discount_mode: discountMode,
        safe_weight: safePct / 100,
        better_luck_weight: betterLuckPct / 100,
        daily_jackpot_limit: dailyCap,
        min_discount: minDisc,
        safe_cap: safeCap,
        max_discount: maxDisc,
        next_visit_reward_percent: nextVisitPct,
        custom_reward_slots: slots,
      });
      setToast("Discount rules & custom slots saved.");
    } catch (e: any) {
      setToast(e.message || "Could not save discount rules.");
    }
  };

  const handleSimulate = async () => {
    const token = await getAuthToken();
    if (!token) return;
    try {
      const sim = await simulateOwnerDiscount(token, {
        min_discount: minDisc,
        max_discount: maxDisc,
        safe_cap: safeCap,
        safe_weight: safePct / 100,
        better_luck_weight: betterLuckPct / 100,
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

  const handleAutoImageUpload = async (target: "birthday" | "reminder", e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const token = await getAuthToken();
    if (!token) return;
    setUploadingAutoTarget(target);
    try {
      const up = await uploadOwnerPromoImage(token, f);
      if (target === "birthday") {
        setAutoBdayImageUrl(up.image_url);
      } else {
        setAutoReminderImageUrl(up.image_url);
      }
      setToast(`Attached ${target} image for automatic WhatsApp messages!`);
    } catch (err: any) {
      setToast(err.message || "Image upload failed.");
    } finally {
      setUploadingAutoTarget(null);
    }
  };

  const handleRefreshAutoPreview = async () => {
    const token = await getAuthToken();
    if (!token) return;
    try {
      const prev = await previewAutoRetention(token, {
        auto_include_discount: autoIncludeDiscount,
        auto_link_custom_odds: autoLinkCustomOdds,
        auto_birthday_image_url: autoBdayImageUrl.trim() || null,
        auto_reminder_image_url: autoReminderImageUrl.trim() || null,
        inactivity_trigger_days: inactivityDays,
        min_discount: minDisc,
        max_discount: maxDisc,
        ai_brand_voice: aiVoice,
      });
      setAutoPreview(prev);
    } catch (err: any) {
      setToast(err.message || "Could not generate preview.");
    }
  };

  const handleSaveAutoRules = async () => {
    const token = await getAuthToken();
    if (!token) return;
    try {
      await updateOwnerAutomationRules(token, {
        auto_retention_enabled: autoRetentionEnabled,
        auto_birthday_enabled: autoBirthdayEnabled,
        auto_inactivity_enabled: autoInactivityEnabled,
        auto_expiry_nudge_enabled: autoExpiryNudgeEnabled,
        auto_include_discount: autoIncludeDiscount,
        auto_link_custom_odds: autoLinkCustomOdds,
        auto_birthday_image_url: autoBdayImageUrl.trim() || null,
        auto_reminder_image_url: autoReminderImageUrl.trim() || null,
        birthday_advance_days: bdayAdvanceDays,
        inactivity_trigger_days: inactivityDays,
        min_discount: minDisc,
        max_discount: maxDisc,
        max_auto_messages_per_month: maxAutoMonth,
        min_days_between_any_promo: minPromoCooldown,
        ai_brand_voice: aiVoice,
      });
      setToast("Automatic AI Retention settings saved! Messages will run on schedule without asking you.");
      handleRefreshAutoPreview();
    } catch (err: any) {
      setToast(err.message || "Could not save auto-retention settings.");
    }
  };

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = await getAuthToken();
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
    if (staffPhone.length !== 10) {
      setToast("Please enter a valid 10-digit WhatsApp number.");
      return;
    }
    const token = await getAuthToken();
    if (!token) return;
    try {
      const added = await addCashierStaff(token, {
        name: staffName,
        phone: staffPhone,
        email: staffEmail.trim() || null,
        role: staffRole,
      });
      setStaff((prev) => [added, ...prev.filter((x) => x.id !== added.id)]);
      setStaffName("");
      setStaffPhone("");
      setStaffEmail("");
      setToast(`Authorized ${added.name} for cashier access.`);
    } catch (err: any) {
      setToast(err.message);
    }
  };

  const handleSendInvite = async (staffId: string) => {
    const token = await getAuthToken();
    if (!token) return;
    const inv = await getCashierInvite(token, staffId, window.location.origin);
    window.open(inv.whatsapp_url, "_blank", "noopener,noreferrer");
  };

  const handleExcelDownload = async () => {
    const token = await getAuthToken();
    if (!token) return;
    await downloadOwnerCustomersExcel(token, overview?.store?.slug || "shop");
  };

  const storeSlug = overview?.store?.slug || "your-shop";
  const uniqueQrToken = overview?.store?.unique_qr_token || "UNIQUE-QR";
  const origin = typeof window !== "undefined" ? window.location.origin : "https://app.loyalfrost.in";
  const qrUrl = `${origin}/c/${storeSlug}?qr=${uniqueQrToken}`;

  if (loadError) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F6F8FB] px-4 py-8">
        <div className="w-full max-w-md lf-card-elevated rounded-3xl p-6 text-center space-y-4">
          <div className="flex justify-center">{authControl}</div>
          <span className="inline-block rounded-full bg-amber-50 px-3 py-1 text-[11px] font-semibold text-amber-800">
            Shop Access Required
          </span>
          <h1 className="text-xl font-bold text-[#0F172A]">No Shop Bound to This Email</h1>
          <p className="text-xs text-[#475569]">{loadError}</p>
          <div className="flex gap-2 pt-1">
            <Link href="/demo" className="flex-1 inline-flex h-11 items-center justify-center rounded-xl bg-[#0B63F6] text-xs font-semibold text-white hover:bg-[#0952CC]">
              Start 1-Day Demo
            </Link>
            <Link href="/" className="flex-1 inline-flex h-11 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold text-[#0F172A]">
              Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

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
              {badgeLabel}
            </span>
            {authControl}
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
        {adminStoreId && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-3 text-xs font-semibold text-[#0F172A]">
            <span>
              Super Admin Mode: Managing <b className="text-[#0B63F6]">{overview?.store?.name || adminStoreId}</b>
            </span>
            <Link href="/admin" className="rounded-lg bg-[#0F172A] px-3 py-1.5 text-white hover:bg-slate-800">
              ← Back to Super Admin
            </Link>
          </div>
        )}
        {toast && <div className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-3 text-xs font-semibold text-[#0B63F6]">{toast}</div>}

        {overview?.store?.is_trial_demo && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
            <b>6-Hour Full Trial Active</b> · All paid features unlocked until{" "}
            {overview.store.trial_expires_at ? new Date(overview.store.trial_expires_at).toLocaleString() : "in 6 hours"}.
          </div>
        )}

        <div className="lf-card rounded-2xl p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="text-lg font-bold text-[#0F172A]">{overview?.store?.name || "Your Shop Portal"}</h1>
              <p className="text-xs text-[#64748B]">
                Active System: <b>{overview?.store?.capture_mode === "cashier_manual" ? "Cashier Manual Entry (No Gift Card)" : "Scanner System (QR + Rewards & Gift Cards)"}</b> ·{" "}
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
              { id: "autopilot", label: "Auto AI Retention" },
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

        {tab === "autopilot" && (
          <div className="space-y-5 text-xs">
            {/* Master Autopilot & Comfortable AI Voice */}
            <div className="lf-card rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="inline-block rounded-full bg-emerald-50 border border-emerald-200 px-3 py-0.5 text-[11px] font-semibold text-emerald-700">
                    Runs Daily at 11:00 AM IST · Zero Manual Approval Needed
                  </span>
                  <h2 className="mt-2 text-base font-bold text-[#0F172A]">Automatic AI Retention (Birthdays &amp; Normal Reminders)</h2>
                  <p className="text-[#475569]">
                    Sends warm, comfortable AI-crafted WhatsApp wishes &amp; comeback nudges automatically — with optional random 1–20% / Custom Odds discounts and manually attached images.
                  </p>
                </div>
                <label className="flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F6F8FB] px-3.5 py-2.5 font-bold text-[#0F172A] cursor-pointer">
                  <input type="checkbox" checked={autoRetentionEnabled} onChange={(e) => setAutoRetentionEnabled(e.target.checked)} />
                  Autopilot {autoRetentionEnabled ? "ON" : "PAUSED"}
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="font-semibold text-[#0F172A]">Comfortable AI Message Tone</label>
                  <input value={aiVoice} onChange={(e) => setAiVoice(e.target.value)} placeholder="e.g. warm, comfortable, non-pushy local hospitality" className="mt-1 h-11 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm" />
                </div>
                <div>
                  <label className="font-semibold text-[#0F172A]">Max Auto Msgs / Customer / Month</label>
                  <select value={maxAutoMonth} onChange={(e) => setMaxAutoMonth(Number(e.target.value))} className="mt-1 h-11 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm">
                    <option value={1}>1 per month (Recommended)</option>
                    <option value={2}>2 per month</option>
                    <option value={3}>3 per month</option>
                    <option value={4}>4 per month</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Linked Random 1-20% Discount & Custom Odds Control */}
            <div className="lf-card rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#0F172A]">Random Discount (1%–20%) &amp; Custom Odds Link</h3>
                  <p className="text-[#475569]">Attach a random weighted discount automatically, or link directly to your Custom Odds slots.</p>
                </div>
                <button type="button" onClick={() => setTab("rewards")} className="rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1.5 font-semibold text-[#0B63F6]">
                  Edit 95/5 &amp; Custom Odds →
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <label className="flex items-center gap-2.5 rounded-xl border border-[#E2E8F0] bg-[#F6F8FB] p-3.5 font-semibold cursor-pointer">
                  <input type="checkbox" checked={autoIncludeDiscount} onChange={(e) => setAutoIncludeDiscount(e.target.checked)} />
                  Include Random Discount
                </label>

                <label className="flex items-center gap-2.5 rounded-xl border border-[#E2E8F0] bg-[#F6F8FB] p-3.5 font-semibold cursor-pointer">
                  <input type="checkbox" disabled={!autoIncludeDiscount} checked={autoLinkCustomOdds} onChange={(e) => setAutoLinkCustomOdds(e.target.checked)} />
                  Link to Custom Odds ({discountMode === "custom_outcomes" ? "Custom Slots" : "95/5 Engine"})
                </label>

                <div className="rounded-xl border border-[#E2E8F0] bg-[#F6F8FB] p-3">
                  <label className="font-semibold">Random Range (Min % – Max %)</label>
                  <div className="mt-1.5 flex items-center gap-2">
                    <input type="number" min={1} max={95} disabled={!autoIncludeDiscount} value={minDisc} onChange={(e) => setMinDisc(Number(e.target.value))} className="h-9 w-full rounded-lg border border-[#E2E8F0] bg-white px-2 font-semibold" />
                    <span>to</span>
                    <input type="number" min={1} max={95} disabled={!autoIncludeDiscount} value={maxDisc} onChange={(e) => setMaxDisc(Number(e.target.value))} className="h-9 w-full rounded-lg border border-[#E2E8F0] bg-white px-2 font-semibold" />
                  </div>
                </div>

                <div className="rounded-xl border border-[#E2E8F0] bg-[#F6F8FB] p-3">
                  <label className="font-semibold">Anti-Spam Cooldown (Days)</label>
                  <input type="number" min={3} max={90} value={minPromoCooldown} onChange={(e) => setMinPromoCooldown(Number(e.target.value))} className="mt-1.5 h-9 w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 font-semibold" />
                </div>
              </div>
            </div>

            {/* Autonomous Birthday & Normal Reminder Cards + Manual Image Attachments */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              {/* 1. Birthday Autopilot */}
              <div className="lf-card rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#0F172A]">🎂 Auto Birthday Messages</h3>
                  <label className="flex items-center gap-2 font-semibold cursor-pointer">
                    <input type="checkbox" checked={autoBirthdayEnabled} onChange={(e) => setAutoBirthdayEnabled(e.target.checked)} />
                    {autoBirthdayEnabled ? "Active" : "Off"}
                  </label>
                </div>

                <div>
                  <label className="font-semibold text-[#0F172A]">Send Days Before Birthday</label>
                  <select value={bdayAdvanceDays} onChange={(e) => setBdayAdvanceDays(Number(e.target.value))} className="mt-1 h-10 w-full rounded-xl border border-[#E2E8F0] bg-white px-3">
                    <option value={0}>On Exact Birthday (0 days before)</option>
                    <option value={1}>1 day before birthday</option>
                    <option value={2}>2 days before birthday (Recommended)</option>
                    <option value={3}>3 days before birthday</option>
                    <option value={7}>7 days before birthday</option>
                  </select>
                </div>

                <div className="space-y-2 rounded-xl border border-dashed border-[#E2E8F0] bg-[#F6F8FB] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#0F172A]">Attach Birthday Image (Manual)</span>
                    <div className="flex gap-1.5">
                      <label className="cursor-pointer rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 font-semibold">
                        {uploadingAutoTarget === "birthday" ? "Uploading..." : "Upload Photo"}
                        <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => handleAutoImageUpload("birthday", e)} className="hidden" />
                      </label>
                      {autoBdayImageUrl && (
                        <button type="button" onClick={() => setAutoBdayImageUrl("")} className="rounded-lg bg-rose-50 px-2.5 py-1.5 font-semibold text-rose-700">Clear</button>
                      )}
                    </div>
                  </div>
                  <input value={autoBdayImageUrl} onChange={(e) => setAutoBdayImageUrl(e.target.value)} placeholder="Or paste https:// birthday photo URL" className="h-9 w-full rounded-lg border border-[#E2E8F0] bg-white px-3" />
                </div>

                <div className="overflow-hidden rounded-xl border border-emerald-200 bg-emerald-50">
                  {autoBdayImageUrl && <img src={autoBdayImageUrl} alt="Birthday attachment" className="max-h-40 w-full object-cover" />}
                  <div className="p-3.5 space-y-1">
                    <p className="text-[11px] font-bold uppercase text-emerald-800">
                      Live Birthday Preview {autoPreview?.birthday_preview?.discount_percent ? `· ${autoPreview.birthday_preview.discount_percent}% OFF` : ""}
                    </p>
                    <p className="whitespace-pre-line text-[#0F172A]">
                      {autoPreview?.birthday_preview?.text ||
                        `🎂 Happy Birthday Aarav! Wishing you a cozy celebration from ${overview?.store?.name || "us"}.${autoIncludeDiscount ? ` Enjoy a surprise ${minDisc}–${maxDisc}% OFF birthday treat!` : ""}`}
                    </p>
                  </div>
                </div>
              </div>

              {/* 2. Normal Reminder Autopilot */}
              <div className="lf-card rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#0F172A]">💬 Auto Normal Reminders</h3>
                  <label className="flex items-center gap-2 font-semibold cursor-pointer">
                    <input type="checkbox" checked={autoInactivityEnabled} onChange={(e) => setAutoInactivityEnabled(e.target.checked)} />
                    {autoInactivityEnabled ? "Active" : "Off"}
                  </label>
                </div>

                <div>
                  <label className="font-semibold text-[#0F172A]">Send After Inactivity (Days: 1–365)</label>
                  <input type="number" min={1} max={365} value={inactivityDays} onChange={(e) => setInactivityDays(Number(e.target.value))} className="mt-1 h-10 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 font-semibold" />
                </div>

                <div className="space-y-2 rounded-xl border border-dashed border-[#E2E8F0] bg-[#F6F8FB] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#0F172A]">Attach Reminder Image (Manual)</span>
                    <div className="flex gap-1.5">
                      <label className="cursor-pointer rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 font-semibold">
                        {uploadingAutoTarget === "reminder" ? "Uploading..." : "Upload Photo"}
                        <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => handleAutoImageUpload("reminder", e)} className="hidden" />
                      </label>
                      {autoReminderImageUrl && (
                        <button type="button" onClick={() => setAutoReminderImageUrl("")} className="rounded-lg bg-rose-50 px-2.5 py-1.5 font-semibold text-rose-700">Clear</button>
                      )}
                    </div>
                  </div>
                  <input value={autoReminderImageUrl} onChange={(e) => setAutoReminderImageUrl(e.target.value)} placeholder="Or paste https:// reminder photo URL" className="h-9 w-full rounded-lg border border-[#E2E8F0] bg-white px-3" />
                </div>

                <div className="overflow-hidden rounded-xl border border-emerald-200 bg-emerald-50">
                  {autoReminderImageUrl && <img src={autoReminderImageUrl} alt="Reminder attachment" className="max-h-40 w-full object-cover" />}
                  <div className="p-3.5 space-y-1">
                    <p className="text-[11px] font-bold uppercase text-emerald-800">
                      Live Reminder Preview {autoPreview?.reminder_preview?.discount_percent ? `· ${autoPreview.reminder_preview.discount_percent}% OFF` : ""}
                    </p>
                    <p className="whitespace-pre-line text-[#0F172A]">
                      {autoPreview?.reminder_preview?.text ||
                        `☕ Just a warm hello from ${overview?.store?.name || "us"}! Whenever you're around, drop by for a relaxing visit.${autoIncludeDiscount ? ` Your linked ${minDisc}–${maxDisc}% OFF comeback reward is ready.` : ""}`}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 lf-card rounded-2xl p-4">
              <label className="flex items-center gap-2 font-semibold cursor-pointer">
                <input type="checkbox" checked={autoExpiryNudgeEnabled} onChange={(e) => setAutoExpiryNudgeEnabled(e.target.checked)} />
                Also send automatic 3–4 day expiry nudge for unredeemed vouchers (Quiet Hours: 9 PM – 9 AM IST)
              </label>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={handleRefreshAutoPreview} className="h-11 rounded-xl border border-[#E2E8F0] bg-white px-4 font-semibold text-[#0F172A] hover:border-[#0B63F6]">
                  Generate Comfortable AI Preview
                </button>
                <button type="button" onClick={handleSaveAutoRules} className="h-11 rounded-xl bg-[#0B63F6] px-5 font-semibold text-white hover:bg-[#0952CC]">
                  Save Auto Retention Settings
                </button>
              </div>
            </div>
          </div>
        )}

        {tab === "rewards" && (
          <div className="lf-card rounded-2xl p-5 space-y-5 text-xs">
            <div className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] p-3.5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-bold text-[#0F172A]">
                  Active Admin Gift Mode:{" "}
                  <span className="text-[#0B63F6]">
                    {giftRewardMode === "better_luck_next_visit"
                      ? "Option 1 — Better Luck Next Time + Guaranteed Next-Visit Pass"
                      : giftRewardMode === "standard_current"
                      ? "Option 3 — Standard 95/5 Instant Rewards (No Better Luck)"
                      : "Option 2 — 95/5 Mandatory + Owner Custom Outcomes"}
                  </span>
                </p>
                <p className="text-[11px] text-[#475569] mt-0.5">
                  {giftRewardMode === "better_luck_next_visit"
                    ? `First-time guests who land on Better Luck Next Time automatically receive a ${nextVisitPct}% OFF Next-Visit Pass usable on their next visit.`
                    : giftRewardMode === "standard_current"
                    ? "Your 95/5 weighted instant discount (1%–20%) & Gift Cards are locked by Admin with zero Better Luck outcomes."
                    : "Mandatory 95/5 weighted engine is active, and you can customize outcomes below (including adding Better Luck Next Time)."}
                </p>
              </div>
              {giftRewardMode === "better_luck_next_visit" && (
                <div className="flex items-center gap-2 rounded-lg bg-white px-3 py-1.5 border border-[#BFDBFE]">
                  <span className="font-semibold text-[#0F172A]">Next-Visit Pass %</span>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={nextVisitPct}
                    onChange={(e) => setNextVisitPct(Number(e.target.value))}
                    className="h-8 w-16 rounded border border-[#E2E8F0] px-2 text-center font-bold"
                  />
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#0F172A]">95/5 Margin Engine, Daily Jackpot Cap &amp; Custom Outcomes</h2>
              <div className="flex gap-1.5 rounded-xl bg-[#F6F8FB] p-1 border border-[#E2E8F0]">
                <button type="button" onClick={() => setDiscountMode("weighted_default")} className={`rounded-lg px-3 py-1.5 font-semibold ${discountMode === "weighted_default" ? "bg-[#0F172A] text-white" : "text-[#475569]"}`}>95/5 Weighted</button>
                {giftRewardMode === "weighted_custom" && (
                  <button type="button" onClick={() => setDiscountMode("custom_outcomes")} className={`rounded-lg px-3 py-1.5 font-semibold ${discountMode === "custom_outcomes" ? "bg-[#0F172A] text-white" : "text-[#475569]"}`}>Custom Outcomes</button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {giftRewardMode === "better_luck_next_visit" && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 sm:col-span-2 lg:col-span-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-[#0F172A]">Visit #1 Split (Better Luck / Safe / Jackpot)</span>
                      <p className="text-[11px] text-[#475569]">
                        Better Luck: <b className="text-amber-800">{betterLuckPct}%</b> · Safe:{" "}
                        <b className="text-emerald-700">{Math.max(0, 100 - betterLuckPct - Math.min(100 - betterLuckPct, 100 - safePct))}%</b> · Jackpot:{" "}
                        <b className="text-[#0B63F6]">{Math.min(100 - betterLuckPct, 100 - safePct)}%</b>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => { setBetterLuckPct(60); setSafePct(95); }}
                      className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
                    >
                      Preset: 60% / 35% / 5%
                    </button>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-semibold text-[#0F172A] whitespace-nowrap">Better Luck %</span>
                    <input
                      type="range"
                      min={0}
                      max={90}
                      value={betterLuckPct}
                      onChange={(e) => setBetterLuckPct(Number(e.target.value))}
                      className="w-full"
                    />
                    <input
                      type="number"
                      min={0}
                      max={90}
                      value={betterLuckPct}
                      onChange={(e) => setBetterLuckPct(Math.max(0, Math.min(90, Number(e.target.value))))}
                      className="h-9 w-16 rounded-lg border border-[#E2E8F0] bg-white px-2 text-center font-bold"
                    />
                  </div>
                </div>
              )}
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F6F8FB] p-4">
                <div className="flex justify-between font-semibold">
                  <span>{giftRewardMode === "better_luck_next_visit" ? "Jackpot Share (Target %)" : "Safe Zone vs Jackpot"}</span>
                  <span className="text-[#0B63F6]">
                    {giftRewardMode === "better_luck_next_visit" ? `${100 - safePct}% Jackpot` : `${safePct}% / ${100 - safePct}%`}
                  </span>
                </div>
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

            {discountMode === "custom_outcomes" && giftRewardMode === "weighted_custom" && (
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
              <h2 className="text-base font-bold">Set Counter Cashier 4-Digit PIN</h2>
              <input required maxLength={4} minLength={4} pattern="[0-9]{4}" inputMode="numeric" value={newPin} onChange={(e) => setNewPin(e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="New 4-digit PIN (e.g. 1234)" className="h-11 w-full rounded-xl border border-[#E2E8F0] px-3.5 font-mono text-sm tracking-widest" />
              <button type="submit" className="h-11 w-full rounded-xl bg-[#0F172A] text-xs font-semibold text-white">Save Cashier PIN</button>
            </form>
            <div className="lf-card rounded-2xl p-5 space-y-4 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold">Authorized Staff &amp; Send Access</h2>
                  <p className="text-[11px] text-[#64748B]">Add 1 or more cashiers with their 10-digit WhatsApp and optional Gmail.</p>
                </div>
                <span className="rounded-full bg-[#EFF6FF] px-2.5 py-1 text-[11px] font-semibold text-[#0B63F6]">
                  {staff.length} Cashier{staff.length === 1 ? "" : "s"}
                </span>
              </div>
              <form onSubmit={handleAddStaff} className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5 text-xs">
                <input
                  required
                  value={staffName}
                  onChange={(e) => setStaffName(e.target.value)}
                  placeholder="Staff Name"
                  className="h-11 rounded-xl border border-[#E2E8F0] px-3 outline-none focus:border-[#0B63F6]"
                />
                <div className="flex h-11 items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-2.5 focus-within:border-[#0B63F6]">
                  <span className="text-xs font-semibold text-[#475569]">+91</span>
                  <input
                    required
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    pattern="[6-9][0-9]{9}"
                    value={staffPhone}
                    onChange={(e) => setStaffPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                    placeholder="10-digit number"
                    className="w-full bg-transparent text-xs outline-none"
                  />
                  <span className="font-mono text-[10px] text-[#64748B]">{staffPhone.length}/10</span>
                </div>
                <input
                  type="email"
                  value={staffEmail}
                  onChange={(e) => setStaffEmail(e.target.value)}
                  placeholder="Gmail (optional)"
                  className="h-11 rounded-xl border border-[#E2E8F0] px-3 outline-none focus:border-[#0B63F6]"
                />
                <input
                  value={staffRole}
                  onChange={(e) => setStaffRole(e.target.value)}
                  placeholder="Role"
                  className="h-11 rounded-xl border border-[#E2E8F0] px-3 outline-none focus:border-[#0B63F6]"
                />
                <button type="submit" className="h-11 rounded-xl bg-[#0B63F6] font-semibold text-white hover:bg-[#0952CC]">+ Add Cashier</button>
              </form>
              <div className="space-y-2">
                {staff.map((stf) => (
                  <div key={stf.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F6F8FB] p-3 text-xs">
                    <div>
                      <p className="font-bold">{stf.name} · {stf.role}</p>
                      <p className="font-mono text-[11px] text-[#64748B]">
                        {stf.phone_e164}{stf.email ? ` · ${stf.email}` : ""}
                      </p>
                    </div>
                    <div className="flex gap-1.5">
                      <button type="button" onClick={() => handleSendInvite(stf.id)} className="rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white">Send WhatsApp</button>
                      <button type="button" onClick={async () => { const t = await getAuthToken(); if (t) { await toggleCashierStaff(t, stf.id, !stf.is_active); setStaff(staff.map((x) => x.id === stf.id ? { ...x, is_active: !x.is_active } : x)); } }} className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 font-semibold">{stf.is_active ? "Pause" : "Allow"}</button>
                      <button type="button" onClick={async () => { const t = await getAuthToken(); if (t) { await deleteCashierStaff(t, stf.id); setStaff(staff.filter((x) => x.id !== stf.id)); } }} className="rounded-lg bg-rose-50 px-2.5 py-1.5 font-semibold text-rose-700">Remove</button>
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
