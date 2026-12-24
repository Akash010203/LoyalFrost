"use client";

import React, { useEffect, useState } from "react";
import {
  Bot,
  Gift,
  History,
  MessageSquare,
  Moon,
  Send,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

import { apiClient, StoreSettings } from "@/lib/apiClient";
import { FrostedGlassCard } from "@/components/glass/FrostedGlassCard";
import { CobaltPillButton } from "@/components/glass/CobaltPillButton";

interface Props {
  settings: StoreSettings;
  token: string;
  onSettingsUpdated: (s: StoreSettings) => void;
}

const MESSAGE_TYPES = [
  { id: "gift_card", emoji: "🎁", label: "Digital Gift Card" },
  { id: "discount_offer", emoji: "🏷️", label: "Discount Offer" },
  { id: "freebie_perk", emoji: "🎉", label: "Freebie / Perk" },
  { id: "new_arrival", emoji: "✨", label: "New Arrival / Menu" },
  { id: "festival_greeting", emoji: "🪔", label: "Festival / Occasion" },
  { id: "vip_invite", emoji: "👑", label: "VIP Exclusive Invite" },
  { id: "custom_announcement", emoji: "📢", label: "Custom Update" },
] as const;

const SEGMENTS = [
  { id: "inactive_7d", label: "Not visited in 7+ days" },
  { id: "inactive_30d", label: "Not visited in 30+ days" },
  { id: "inactive_90d", label: "Not visited in 90+ days" },
  { id: "vip_3plus_visits", label: "VIPs (3+ visits)" },
  { id: "new_1_visit", label: "New (1 visit)" },
  { id: "birthdays_this_month", label: "Birthdays this month" },
] as const;

const CADENCE_PILLS = [
  { days: 7, label: "1 Week (7d)" },
  { days: 14, label: "2 Weeks (14d)" },
  { days: 30, label: "1 Month (30d)" },
  { days: 60, label: "2 Months (60d)" },
  { days: 90, label: "3 Months (90d)" },
  { days: 180, label: "6 Months (180d)" },
];

export function MessagingGiftCardStudio({
  settings,
  token,
  onSettingsUpdated,
}: Props) {
  const [subTab, setSubTab] = useState<"manual" | "autopilot" | "history">("manual");

  // Manual composer state
  const [messageType, setMessageType] = useState<string>("gift_card");
  const [targetMode, setTargetMode] = useState<"single_customer" | "segment" | "all_opted_in">(
    "segment"
  );
  const [targetSegment, setTargetSegment] = useState<string>("inactive_30d");
  const [customerSearch, setCustomerSearch] = useState("");
  const [customerOptions, setCustomerOptions] = useState<any[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>("");
  const [bypassCooldown, setBypassCooldown] = useState(true);

  // Reward config state
  const [flatAmount, setFlatAmount] = useState(250);
  const [minBill, setMinBill] = useState(799);
  const [discountPct, setDiscountPct] = useState(12);
  const [useWeighted, setUseWeighted] = useState(false);
  const [freebieLabel, setFreebieLabel] = useState("1 Free Cold Coffee");
  const [validityDays, setValidityDays] = useState(14);

  // Copy & AI assist state
  const [headline, setHeadline] = useState("A special digital gift card for you");
  const [bodyNote, setBodyNote] = useState(
    "Thank you for being one of our favorite guests! Treat yourself on your next visit."
  );
  const [aiIdeas, setAiIdeas] = useState<
    { label: string; headline: string; body_note: string }[]
  >([]);
  const [loadingAi, setLoadingAi] = useState(false);

  // Live preview & send state
  const [preview, setPreview] = useState<any>(null);
  const [sending, setSending] = useState(false);
  const [confirmModal, setConfirmModal] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Autopilot state
  const [autoEnabled, setAutoEnabled] = useState(settings.auto_retention_enabled);
  const [inactivityDays, setInactivityDays] = useState(settings.inactivity_trigger_days);
  const [maxAutoMonth, setMaxAutoMonth] = useState(settings.max_auto_messages_per_month);
  const [minGapDays, setMinGapDays] = useState(settings.min_days_between_any_promo);
  const [quietStart, setQuietStart] = useState(settings.quiet_hours_start);
  const [quietEnd, setQuietEnd] = useState(settings.quiet_hours_end);
  const [brandVoice, setBrandVoice] = useState(settings.ai_brand_voice);
  const [savingAuto, setSavingAuto] = useState(false);

  // History state
  const [history, setHistory] = useState<any[]>([]);

  const buildPayload = () => {
    let reward_config: any = null;
    if (messageType === "gift_card") {
      reward_config = {
        reward_type: "flat_gift_card",
        flat_amount_inr: flatAmount,
        min_bill_inr: minBill,
        validity_days: validityDays,
      };
    } else if (messageType === "discount_offer" || messageType === "festival_greeting") {
      reward_config = {
        reward_type: "percent_discount",
        discount_percent: useWeighted ? null : discountPct,
        use_weighted_roll: useWeighted,
        min_bill_inr: minBill,
        validity_days: validityDays,
      };
    } else if (messageType === "freebie_perk") {
      reward_config = {
        reward_type: "freebie_item",
        freebie_label: freebieLabel,
        min_bill_inr: minBill,
        validity_days: validityDays,
      };
    }

    return {
      message_type: messageType,
      target_mode: targetMode,
      target_segment: targetMode === "segment" ? targetSegment : null,
      target_customer_id: targetMode === "single_customer" ? selectedCustomerId || null : null,
      message_headline: headline,
      custom_body_note: bodyNote,
      reward_config,
      bypass_cooldown_for_single: targetMode === "single_customer" && bypassCooldown,
    };
  };

  useEffect(() => {
    if (targetMode !== "single_customer") return;
    const t = setTimeout(async () => {
      try {
        const res = await apiClient.getCustomers(
          { search: customerSearch, page: 1, page_size: 15 },
          token
        );
        setCustomerOptions(res.items);
        if (!selectedCustomerId && res.items[0]) {
          setSelectedCustomerId(res.items[0].id);
        }
      } catch {
        // ignore
      }
    }, 200);
    return () => clearTimeout(t);
  }, [customerSearch, targetMode, token]);

  useEffect(() => {
    if (subTab !== "manual") return;
    if (targetMode === "single_customer" && !selectedCustomerId) return;
    const t = setTimeout(async () => {
      try {
        const res = await apiClient.previewManualDispatch(buildPayload(), token);
        setPreview(res);
      } catch {
        // ignore preview errors while typing
      }
    }, 350);
    return () => clearTimeout(t);
  }, [
    subTab,
    messageType,
    targetMode,
    targetSegment,
    selectedCustomerId,
    bypassCooldown,
    flatAmount,
    minBill,
    discountPct,
    useWeighted,
    freebieLabel,
    validityDays,
    headline,
    bodyNote,
    token,
  ]);

  useEffect(() => {
    if (subTab === "history") {
      apiClient
        .getManualHistory(token)
        .then((res) => setHistory(res.items))
        .catch(() => {});
    }
  }, [subTab, token]);

  const runAiAssist = async () => {
    setLoadingAi(true);
    try {
      const rewardSummary =
        messageType === "gift_card"
          ? `₹${flatAmount} Digital Gift Card`
          : messageType === "freebie_perk"
            ? freebieLabel
            : `${discountPct}% OFF`;
      const res = await apiClient.aiAssistCopy(
        {
          message_type: messageType,
          rough_idea: bodyNote || headline,
          reward_summary: rewardSummary,
          tone: "warm",
        },
        token
      );
      setAiIdeas(res.options);
    } catch (err: any) {
      setFeedback(err.message || "AI Assist failed.");
    } finally {
      setLoadingAi(false);
    }
  };

  const executeSend = async () => {
    setConfirmModal(false);
    setSending(true);
    setFeedback(null);
    try {
      const res = await apiClient.sendManualDispatch(buildPayload(), token);
      setFeedback(
        `Queued ${res.queued_count} WhatsApp message(s) via ${res.master_template_name}. Anti-spam skipped: ${res.skipped_antispam_count}. Est. cost: ₹${res.estimated_cost_inr}`
      );
    } catch (err: any) {
      setFeedback(err.message || "Dispatch failed.");
    } finally {
      setSending(false);
    }
  };

  const handleSendClick = () => {
    if (preview && preview.eligible_to_send_count > 10) {
      setConfirmModal(true);
    } else {
      executeSend();
    }
  };

  const saveAutopilot = async () => {
    setSavingAuto(true);
    setFeedback(null);
    try {
      const updated = await apiClient.updateAutomationRules(
        {
          auto_retention_enabled: autoEnabled,
          inactivity_trigger_days: inactivityDays,
          max_auto_messages_per_month: maxAutoMonth,
          min_days_between_any_promo: minGapDays,
          quiet_hours_start: quietStart,
          quiet_hours_end: quietEnd,
          ai_brand_voice: brandVoice,
        },
        token
      );
      onSettingsUpdated(updated);
      setFeedback("Automatic AI Autopilot & Anti-Spam Shield saved!");
    } catch (err: any) {
      setFeedback(err.message || "Unable to save automation rules.");
    } finally {
      setSavingAuto(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Mode Switcher (Liquid Glass Pill Tabs) */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: "manual", label: "Manual Send & Gift Cards", icon: Gift },
          { id: "autopilot", label: "Automatic AI Autopilot", icon: Bot },
          { id: "history", label: "Sent History", icon: History },
        ].map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id as any)}
              className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-medium transition ${
                active
                  ? "bg-cobalt text-white shadow-cobalt"
                  : "ice-glass-white text-ice-slate hover:bg-white"
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {feedback && (
        <div className="rounded-2xl border border-cobalt/25 bg-white/90 px-4 py-3 text-xs font-medium text-cobalt shadow-sm">
          {feedback}
        </div>
      )}

      {/* TAB 1: MANUAL SEND & GIFT CARDS */}
      {subTab === "manual" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Column: Interactive Composer */}
          <FrostedGlassCard variant="white" className="space-y-6 p-6 lg:col-span-7" hoverLift={false}>
            {/* Step 1: Message Type */}
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-cobalt">
                Step 1 · Choose Message Type
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {MESSAGE_TYPES.map((mt) => (
                  <button
                    key={mt.id}
                    type="button"
                    onClick={() => setMessageType(mt.id)}
                    className={`rounded-2xl border p-3 text-left transition ${
                      messageType === mt.id
                        ? "border-cobalt bg-cobalt/10 text-ice-slate shadow-sm"
                        : "border-ice-slate/10 bg-white/75 text-ice-slate/75 hover:border-cobalt/40"
                    }`}
                  >
                    <div className="text-lg">{mt.emoji}</div>
                    <div className="mt-1 text-[11px] font-semibold leading-tight">
                      {mt.label}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Dynamic Reward Options */}
            {messageType === "gift_card" && (
              <div className="rounded-2xl border border-cobalt/15 bg-ice-top/35 p-4">
                <p className="text-xs font-semibold text-ice-slate">Digital Gift Card Value (INR)</p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {[100, 250, 500, 1000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setFlatAmount(amt)}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                        flatAmount === amt
                          ? "bg-cobalt text-white"
                          : "bg-white text-ice-slate border border-ice-slate/10"
                      }`}
                    >
                      ₹{amt}
                    </button>
                  ))}
                  <input
                    type="number"
                    min={10}
                    value={flatAmount}
                    onChange={(e) => setFlatAmount(Number(e.target.value))}
                    className="w-24 rounded-full border border-ice-slate/15 bg-white px-3 py-1.5 text-xs"
                    placeholder="Custom ₹"
                  />
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] text-ice-slate/65">Min Bill (₹)</label>
                    <input
                      type="number"
                      min={0}
                      value={minBill}
                      onChange={(e) => setMinBill(Number(e.target.value))}
                      className="mt-1 w-full rounded-xl border border-ice-slate/15 bg-white px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-ice-slate/65">Validity (Days)</label>
                    <select
                      value={validityDays}
                      onChange={(e) => setValidityDays(Number(e.target.value))}
                      className="mt-1 w-full rounded-xl border border-ice-slate/15 bg-white px-3 py-2 text-xs"
                    >
                      <option value={7}>7 Days</option>
                      <option value={14}>14 Days</option>
                      <option value={30}>30 Days</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {(messageType === "discount_offer" || messageType === "festival_greeting") && (
              <div className="rounded-2xl border border-cobalt/15 bg-ice-top/35 p-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-ice-slate">Discount Configuration</p>
                  <label className="flex items-center gap-1.5 text-xs text-ice-slate">
                    <input
                      type="checkbox"
                      checked={useWeighted}
                      onChange={(e) => setUseWeighted(e.target.checked)}
                      className="accent-cobalt"
                    />
                    Weighted Random Roll (1–20%)
                  </label>
                </div>
                {!useWeighted && (
                  <div className="mt-3">
                    <label className="flex justify-between text-xs">
                      <span>Fixed Discount %</span>
                      <span className="font-semibold text-cobalt">{discountPct}% OFF</span>
                    </label>
                    <input
                      type="range"
                      min={5}
                      max={40}
                      value={discountPct}
                      onChange={(e) => setDiscountPct(Number(e.target.value))}
                      className="mt-1 w-full accent-cobalt"
                    />
                  </div>
                )}
              </div>
            )}

            {messageType === "freebie_perk" && (
              <div className="rounded-2xl border border-cobalt/15 bg-ice-top/35 p-4">
                <label className="text-xs font-semibold text-ice-slate">
                  Freebie Item / Service Label
                </label>
                <input
                  value={freebieLabel}
                  onChange={(e) => setFreebieLabel(e.target.value)}
                  placeholder="e.g., 1 Free Cold Coffee / Free Lens Cleaning"
                  className="mt-1.5 w-full rounded-xl border border-ice-slate/15 bg-white px-3.5 py-2 text-xs"
                />
              </div>
            )}

            {/* Step 2: Audience */}
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-cobalt">
                Step 2 · Choose Who Receives It
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {[
                  { id: "single_customer", label: "Single Customer" },
                  { id: "segment", label: "Smart Segment" },
                  { id: "all_opted_in", label: "All Opted-In Customers" },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setTargetMode(m.id as any)}
                    className={`rounded-full px-4 py-1.5 text-xs font-medium ${
                      targetMode === m.id
                        ? "bg-ice-slate text-white"
                        : "border border-ice-slate/15 bg-white text-ice-slate"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {targetMode === "single_customer" && (
                <div className="mt-3 space-y-2">
                  <input
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                    placeholder="Search customer by name or +91 phone..."
                    className="w-full rounded-xl border border-ice-slate/15 bg-white px-3.5 py-2 text-xs"
                  />
                  <select
                    value={selectedCustomerId}
                    onChange={(e) => setSelectedCustomerId(e.target.value)}
                    className="w-full rounded-xl border border-ice-slate/15 bg-white px-3.5 py-2 text-xs"
                  >
                    <option value="">Select a customer...</option>
                    {customerOptions.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.phone}) · {c.visit_count} visits
                      </option>
                    ))}
                  </select>
                  <label className="flex items-center gap-2 text-xs text-ice-slate/75">
                    <input
                      type="checkbox"
                      checked={bypassCooldown}
                      onChange={(e) => setBypassCooldown(e.target.checked)}
                      className="accent-cobalt"
                    />
                    Bypass 14-day cooldown (Personal 1-to-1 Gift Card)
                  </label>
                </div>
              )}

              {targetMode === "segment" && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {SEGMENTS.map((seg) => (
                    <button
                      key={seg.id}
                      type="button"
                      onClick={() => setTargetSegment(seg.id)}
                      className={`rounded-full px-3 py-1.5 text-[11px] font-medium ${
                        targetSegment === seg.id
                          ? "bg-cobalt/15 text-cobalt border border-cobalt/40"
                          : "border border-ice-slate/10 bg-white text-ice-slate/75"
                      }`}
                    >
                      {seg.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Step 3: Copy + AI Magic Assist */}
            <div>
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-cobalt">
                  Step 3 · Write Message + AI Magic Assist
                </p>
                <button
                  type="button"
                  onClick={runAiAssist}
                  disabled={loadingAi}
                  className="inline-flex items-center gap-1.5 rounded-full bg-cobalt/10 px-3.5 py-1.5 text-xs font-semibold text-cobalt hover:bg-cobalt hover:text-white transition"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {loadingAi ? "Writing..." : "✨ AI Write For Me"}
                </button>
              </div>

              <div className="mt-3 space-y-3">
                <input
                  value={headline}
                  onChange={(e) => setHeadline(e.target.value)}
                  placeholder="Headline"
                  className="w-full rounded-xl border border-ice-slate/15 bg-white px-3.5 py-2.5 text-xs"
                />
                <textarea
                  rows={3}
                  value={bodyNote}
                  onChange={(e) => setBodyNote(e.target.value)}
                  placeholder="Write a rough 5-word note or personal gift card message..."
                  className="w-full rounded-xl border border-ice-slate/15 bg-white px-3.5 py-2.5 text-xs"
                />
              </div>

              {aiIdeas.length > 0 && (
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {aiIdeas.map((opt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setHeadline(opt.headline);
                        setBodyNote(opt.body_note);
                      }}
                      className="rounded-xl border border-cobalt/20 bg-cobalt/5 p-3 text-left text-[11px] hover:bg-cobalt/10"
                    >
                      <span className="font-semibold text-cobalt">{opt.label}</span>
                      <p className="mt-1 line-clamp-3 text-ice-slate/75">{opt.body_note}</p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </FrostedGlassCard>

          {/* Right Column: Live Sticky Preview & Anti-Spam Safety Card */}
          <div className="space-y-4 lg:col-span-5">
            {messageType === "gift_card" && (
              <div className="overflow-hidden rounded-[28px] border border-white/80 bg-gradient-to-br from-[#0B7CFF] via-[#389BFF] to-[#7CC4FA] p-6 text-white shadow-cobalt">
                <div className="flex items-center justify-between text-xs uppercase tracking-[0.2em] text-white/85">
                  <span>{settings.name}</span>
                  <span>Digital Gift Card</span>
                </div>
                <div className="mt-5 text-4xl font-light tracking-tight">
                  ₹{flatAmount.toLocaleString("en-IN")}
                </div>
                <p className="mt-1 text-xs text-white/85">
                  {minBill > 0 ? `Valid on min. bill ₹${minBill}` : "No minimum bill required"} · Valid {validityDays} days
                </p>
                <div className="mt-5 inline-block rounded-xl bg-white/20 px-3.5 py-1.5 font-mono text-xs backdrop-blur-md">
                  {preview?.sample_coupon_code || `GIFT-${flatAmount}-K8M4`}
                </div>
              </div>
            )}

            <FrostedGlassCard variant="clear" className="p-6" hoverLift={false}>
              <div className="flex items-center gap-2 text-xs font-medium text-white">
                <MessageSquare className="h-4 w-4" />
                Live WhatsApp Bubble Preview
              </div>
              <div className="mt-4 rounded-[22px] rounded-tl-md bg-white/95 p-4 text-xs leading-relaxed text-ice-slate shadow-lg">
                <p className="mb-1.5 font-semibold text-emerald-700">{settings.name} ✓</p>
                <p className="whitespace-pre-line">
                  {preview?.sample_whatsapp_bubble_text ||
                    `Hi Aarav! ${headline} — ${bodyNote}`}
                </p>
              </div>
            </FrostedGlassCard>

            <FrostedGlassCard variant="white" className="p-6" hoverLift={false}>
              <div className="flex items-center gap-2 text-xs font-semibold text-ice-slate">
                <ShieldCheck className="h-4 w-4 text-cobalt" />
                Anti-Spam &amp; Meta Cost Safety Check
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-ice-top/45 p-3">
                  <p className="text-[10px] text-ice-slate/60">Will Send To</p>
                  <p className="mt-1 text-lg font-semibold text-cobalt">
                    {preview?.eligible_to_send_count ?? 0}
                  </p>
                </div>
                <div className="rounded-xl bg-ice-top/45 p-3">
                  <p className="text-[10px] text-ice-slate/60">Protected Skipped</p>
                  <p className="mt-1 text-lg font-semibold text-ice-slate">
                    {preview?.skipped_antispam_count ?? 0}
                  </p>
                </div>
                <div className="rounded-xl bg-ice-top/45 p-3">
                  <p className="text-[10px] text-ice-slate/60">Est. Meta Cost</p>
                  <p className="mt-1 text-lg font-semibold text-ice-slate">
                    ₹{(preview?.estimated_meta_cost_inr ?? 0).toFixed(2)}
                  </p>
                </div>
              </div>
              {preview?.antispam_explanation && (
                <p className="mt-3 text-[11px] text-ice-slate/65">
                  {preview.antispam_explanation}
                </p>
              )}

              <div className="mt-5">
                <CobaltPillButton
                  onClick={handleSendClick}
                  disabled={sending || (preview && preview.eligible_to_send_count === 0)}
                  className="w-full"
                >
                  <span className="inline-flex items-center gap-2">
                    <Send className="h-4 w-4" />
                    {sending ? "Dispatching..." : "Send Now via WhatsApp"}
                  </span>
                </CobaltPillButton>
              </div>
            </FrostedGlassCard>
          </div>
        </div>
      )}

      {/* TAB 2: AUTOMATIC AI AUTOPILOT */}
      {subTab === "autopilot" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <FrostedGlassCard variant="white" className="space-y-6 p-6 lg:col-span-7" hoverLift={false}>
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-medium text-ice-slate">
                  Smart Automatic AI Autopilot
                </h3>
                <p className="text-xs text-ice-slate/60">
                  Hands-free inactivity &amp; birthday comeback messages with strict anti-spam caps.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAutoEnabled(!autoEnabled)}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                  autoEnabled
                    ? "bg-cobalt text-white shadow-cobalt"
                    : "bg-ice-slate/10 text-ice-slate/65"
                }`}
              >
                {autoEnabled ? "Autopilot ON" : "Autopilot PAUSED"}
              </button>
            </div>

            <div>
              <p className="text-xs font-semibold text-ice-slate">Inactivity Trigger Window</p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {CADENCE_PILLS.map((p) => (
                  <button
                    key={p.days}
                    type="button"
                    onClick={() => setInactivityDays(p.days)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-medium ${
                      inactivityDays === p.days
                        ? "bg-cobalt text-white"
                        : "border border-ice-slate/15 bg-white text-ice-slate"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
                <input
                  type="number"
                  min={5}
                  max={365}
                  value={inactivityDays}
                  onChange={(e) => setInactivityDays(Number(e.target.value))}
                  className="w-24 rounded-full border border-ice-slate/15 bg-white px-3 py-1.5 text-xs"
                />
              </div>
            </div>

            <div className="rounded-2xl border border-cobalt/15 bg-ice-top/35 p-5 space-y-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-ice-slate">
                <ShieldCheck className="h-4 w-4 text-cobalt" />
                Anti-Spam Shield Rules
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="text-xs text-ice-slate/75">
                    Max Automated Messages / Customer / Month
                  </label>
                  <select
                    value={maxAutoMonth}
                    onChange={(e) => setMaxAutoMonth(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-ice-slate/15 bg-white px-3 py-2 text-xs"
                  >
                    <option value={1}>1 message / month (Recommended)</option>
                    <option value={2}>2 messages / month</option>
                  </select>
                </div>

                <div>
                  <label className="flex justify-between text-xs text-ice-slate/75">
                    <span>Min Gap Between Any 2 Promos</span>
                    <span className="font-semibold text-cobalt">{minGapDays} days</span>
                  </label>
                  <input
                    type="range"
                    min={7}
                    max={30}
                    value={minGapDays}
                    onChange={(e) => setMinGapDays(Number(e.target.value))}
                    className="mt-2.5 w-full accent-cobalt"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-ice-slate/75">
                <Moon className="h-4 w-4 text-cobalt" />
                <span>Quiet Hours Shield (IST):</span>
                <input
                  type="number"
                  min={0}
                  max={23}
                  value={quietStart}
                  onChange={(e) => setQuietStart(Number(e.target.value))}
                  className="w-16 rounded-lg border border-ice-slate/15 bg-white px-2 py-1 text-center"
                />
                <span>:00 to</span>
                <input
                  type="number"
                  min={0}
                  max={23}
                  value={quietEnd}
                  onChange={(e) => setQuietEnd(Number(e.target.value))}
                  className="w-16 rounded-lg border border-ice-slate/15 bg-white px-2 py-1 text-center"
                />
                <span>:00 IST</span>
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-ice-slate">AI Brand Voice</label>
              <input
                value={brandVoice}
                onChange={(e) => setBrandVoice(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-ice-slate/15 bg-white px-3.5 py-2.5 text-xs"
              />
            </div>

            <div className="flex justify-end">
              <CobaltPillButton onClick={saveAutopilot} disabled={savingAuto}>
                {savingAuto ? "Saving..." : "Save Autopilot Rules"}
              </CobaltPillButton>
            </div>
          </FrostedGlassCard>

          <FrostedGlassCard variant="clear" className="space-y-4 p-6 lg:col-span-5" hoverLift={false}>
            <h4 className="text-sm font-semibold text-white">
              Non-Repetitive AI Rotation Preview
            </h4>
            <p className="text-xs text-white/80">
              Our scheduler rotates across 4 emotional angles so returning customers never see robotic repeat copy:
            </p>
            {[
              {
                month: "Month 1 · Warm Check-In",
                copy: `Hi Aarav! We've missed seeing you at ${settings.name} over the last ${inactivityDays} days! Show code *COME-08-K4M9* for your special comeback treat.`,
              },
              {
                month: "Month 2 · Value & Seasonal",
                copy: `Hi Aarav! Ready for something fresh at ${settings.name}? Show code *COME-10-P2X8* to unlock your VIP discount before it expires.`,
              },
              {
                month: "Month 3 · VIP Appreciation",
                copy: `Hi Aarav! As one of our regulars at ${settings.name}, we saved a little surprise for you — code *COME-15-J7R4*!`,
              },
            ].map((item) => (
              <div
                key={item.month}
                className="rounded-2xl bg-white/95 p-4 text-xs text-ice-slate shadow"
              >
                <span className="text-[10px] font-semibold uppercase tracking-wider text-cobalt">
                  {item.month}
                </span>
                <p className="mt-1.5 leading-relaxed">{item.copy}</p>
              </div>
            ))}
          </FrostedGlassCard>
        </div>
      )}

      {/* TAB 3: SENT HISTORY */}
      {subTab === "history" && (
        <FrostedGlassCard variant="white" className="p-6" hoverLift={false}>
          <h3 className="text-lg font-medium text-ice-slate">Manual Dispatches &amp; Gift Card Audit</h3>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-ice-slate/10 text-ice-slate/55">
                  <th className="py-2.5 pr-4">Type</th>
                  <th className="py-2.5 pr-4">Headline</th>
                  <th className="py-2.5 pr-4">Audience</th>
                  <th className="py-2.5 pr-4">Sent / Skipped</th>
                  <th className="py-2.5 pr-4">Redeemed</th>
                  <th className="py-2.5">Cost</th>
                </tr>
              </thead>
              <tbody>
                {history.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-ice-slate/55">
                      No manual dispatches yet.
                    </td>
                  </tr>
                )}
                {history.map((h) => (
                  <tr key={h.id} className="border-b border-ice-slate/5">
                    <td className="py-3 pr-4 font-semibold capitalize text-cobalt">
                      {h.message_type.replace("_", " ")}
                    </td>
                    <td className="py-3 pr-4 text-ice-slate">{h.message_headline}</td>
                    <td className="py-3 pr-4 text-ice-slate/65">
                      {h.target_segment || h.target_mode}
                    </td>
                    <td className="py-3 pr-4">
                      <span className="font-semibold text-emerald-700">{h.sent_count}</span> /{" "}
                      <span className="text-ice-slate/55">{h.skipped_antispam_count} skipped</span>
                    </td>
                    <td className="py-3 pr-4 font-semibold text-cobalt">{h.redeemed_count}</td>
                    <td className="py-3 font-mono">₹{Number(h.estimated_cost_inr).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </FrostedGlassCard>
      )}

      {/* Bulk Confirmation Modal (> 10 recipients) */}
      {confirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ice-slate/45 p-4 backdrop-blur-sm">
          <div className="ice-glass-white max-w-md rounded-[28px] p-6">
            <h4 className="text-lg font-semibold text-ice-slate">
              Confirm Bulk WhatsApp Dispatch
            </h4>
            <p className="mt-2 text-xs leading-relaxed text-ice-slate/70">
              You are about to dispatch to{" "}
              <strong>{preview?.eligible_to_send_count}</strong> opted-in customers (estimated Meta
              cost: <strong>₹{preview?.estimated_meta_cost_inr?.toFixed(2)}</strong>). Anti-spam
              automatically protected {preview?.skipped_antispam_count} recent recipients.
            </p>
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmModal(false)}
                className="rounded-full border border-ice-slate/15 bg-white px-4 py-2 text-xs font-medium text-ice-slate"
              >
                Cancel
              </button>
              <CobaltPillButton onClick={executeSend}>Confirm &amp; Send</CobaltPillButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
