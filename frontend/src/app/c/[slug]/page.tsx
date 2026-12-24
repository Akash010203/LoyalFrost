"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, MessageCircle, Star, Store } from "lucide-react";

import {
  apiClient,
  CustomerCaptureResponse,
  StorePublic,
} from "@/lib/apiClient";
import { CobaltPillButton } from "@/components/glass/CobaltPillButton";
import { FrostedGlassCard } from "@/components/glass/FrostedGlassCard";
import { ScratchRevealGlass } from "@/components/glass/ScratchRevealGlass";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export default function CustomerCapturePage() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug || "brewhouse-cafe";

  const [store, setStore] = useState<StorePublic | null>(null);
  const [loadingStore, setLoadingStore] = useState(true);
  const [storeError, setStoreError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [birthMonth, setBirthMonth] = useState<string>("");
  const [birthDay, setBirthDay] = useState<string>("");
  const [optedIn, setOptedIn] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [result, setResult] = useState<CustomerCaptureResponse | null>(null);
  const [showDemoToast, setShowDemoToast] = useState(false);

  useEffect(() => {
    setLoadingStore(true);
    apiClient
      .getPublicStore(slug)
      .then((data) => {
        setStore(data);
        setStoreError(null);
      })
      .catch((err: any) => {
        setStoreError(err.message || "Unable to load store.");
      })
      .finally(() => setLoadingStore(false));
  }, [slug]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFormError(null);
    try {
      const res = await apiClient.captureCustomer({
        store_slug: slug,
        name: name.trim(),
        phone: phone.trim(),
        birth_month: birthMonth ? Number(birthMonth) : null,
        birth_day: birthDay ? Number(birthDay) : null,
        opted_in: optedIn,
      });
      setResult(res);
    } catch (err: any) {
      setFormError(err.message || "Could not claim reward. Check your +91 number.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="relative mx-auto flex min-h-dvh max-w-md flex-col justify-between px-4 py-7">
      {/* Animated iOS-Style Demo WhatsApp Notification Banner */}
      <AnimatePresence>
        {showDemoToast && result && result.is_demo_mode && (
          <motion.div
            initial={{ opacity: 0, y: -40, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -40 }}
            transition={{ type: "spring", stiffness: 320, damping: 28 }}
            className="fixed inset-x-4 top-4 z-50 mx-auto max-w-md rounded-3xl border border-white/90 bg-white/95 p-4 shadow-2xl backdrop-blur-xl"
          >
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-emerald-500 text-white">
                <MessageCircle className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-ice-slate">
                    WhatsApp · {result.store_name}
                  </span>
                  <span className="text-[10px] text-ice-slate/50">Demo Preview</span>
                </div>
                <p className="mt-1 line-clamp-3 text-ice-slate/75">
                  {result.whatsapp_preview}
                </p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="space-y-5">
        {/* Giant subtle watermark */}
        <p className="text-center font-serif text-4xl font-light uppercase tracking-[0.2em] text-white/45">
          VIP REWARD
        </p>

        {loadingStore && (
          <FrostedGlassCard variant="white" className="p-8 text-center text-sm text-ice-slate/70">
            Loading store experience...
          </FrostedGlassCard>
        )}

        {storeError && !loadingStore && (
          <FrostedGlassCard variant="white" className="p-8 text-center">
            <p className="text-sm font-medium text-rose-600">{storeError}</p>
          </FrostedGlassCard>
        )}

        {store && !result && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: "spring", stiffness: 280, damping: 26 }}
          >
            <FrostedGlassCard variant="white" className="p-6 sm:p-7" hoverLift={false}>
              <div className="text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-cobalt to-sky-400 text-white shadow-cobalt">
                  {store.logo_url ? (
                    <img
                      src={store.logo_url}
                      alt={store.name}
                      className="h-full w-full rounded-2xl object-cover"
                    />
                  ) : (
                    <Store className="h-7 w-7" />
                  )}
                </div>
                <p className="mt-3 text-xs font-semibold uppercase tracking-[0.18em] text-cobalt">
                  {store.name}
                </p>
                <h1 className="mt-1.5 text-2xl font-semibold leading-tight text-ice-slate">
                  {store.offer_headline}
                </h1>
                <p className="mt-1.5 text-xs text-ice-slate/65">{store.offer_subtext}</p>
              </div>

              <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                <div>
                  <label className="text-xs font-medium text-ice-slate">Full Name</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Aarav Sharma"
                    className="mt-1 w-full rounded-2xl border border-ice-slate/15 bg-white px-4 py-3 text-sm outline-none focus:border-cobalt"
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-ice-slate">
                    WhatsApp Number (+91)
                  </label>
                  <div className="mt-1 flex items-center rounded-2xl border border-ice-slate/15 bg-white px-3.5 focus-within:border-cobalt">
                    <span className="pr-2 text-sm font-medium text-ice-slate/55">+91</span>
                    <input
                      type="tel"
                      required
                      inputMode="numeric"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="98765 43210"
                      className="w-full bg-transparent py-3 text-sm outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium text-ice-slate">
                      Birth Month (VIP treat)
                    </label>
                    <select
                      value={birthMonth}
                      onChange={(e) => setBirthMonth(e.target.value)}
                      className="mt-1 w-full rounded-2xl border border-ice-slate/15 bg-white px-3 py-3 text-xs outline-none focus:border-cobalt"
                    >
                      <option value="">Optional</option>
                      {MONTHS.map((m, idx) => (
                        <option key={m} value={idx + 1}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-ice-slate">Birth Day</label>
                    <select
                      value={birthDay}
                      onChange={(e) => setBirthDay(e.target.value)}
                      className="mt-1 w-full rounded-2xl border border-ice-slate/15 bg-white px-3 py-3 text-xs outline-none focus:border-cobalt"
                    >
                      <option value="">Day</option>
                      {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <label className="flex items-start gap-2.5 pt-1 text-[11px] leading-relaxed text-ice-slate/70">
                  <input
                    type="checkbox"
                    checked={optedIn}
                    onChange={(e) => setOptedIn(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-cobalt"
                  />
                  <span>
                    Send my instant voucher &amp; occasional birthday/VIP offers on WhatsApp. Reply STOP anytime.
                  </span>
                </label>

                {formError && (
                  <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-600">
                    {formError}
                  </p>
                )}

                <CobaltPillButton
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5"
                >
                  {submitting ? "Unlocking Your Reward..." : "Reveal My Instant Discount"}
                </CobaltPillButton>
              </form>
            </FrostedGlassCard>
          </motion.div>
        )}

        {result && (
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ type: "spring", stiffness: 320, damping: 28 }}
            className="space-y-4"
          >
            {result.already_claimed && (
              <div className="rounded-2xl border border-amber-300/70 bg-amber-50/90 px-4 py-2.5 text-center text-xs font-medium text-amber-800">
                You already unlocked your welcome reward this week — here is your active code!
              </div>
            )}

            <ScratchRevealGlass
              discountPercent={result.discount_percent}
              isJackpot={result.is_jackpot}
              couponCode={result.coupon_code}
              expiresAt={result.expires_at}
              alreadyClaimed={result.already_claimed}
              onRevealed={() => {
                if (result.is_demo_mode) {
                  setShowDemoToast(true);
                  setTimeout(() => setShowDemoToast(false), 6500);
                }
              }}
            />

            <FrostedGlassCard variant="clear" className="p-4 text-xs text-white" hoverLift={false}>
              <div className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="h-4 w-4 text-emerald-300" />
                {result.is_demo_mode
                  ? "Demo Mode: WhatsApp Preview Ready"
                  : "Sent to your WhatsApp via Official Meta Cloud API"}
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-white/85">
                {result.whatsapp_preview}
              </p>
            </FrostedGlassCard>

            {result.google_review_url && (
              <a
                href={result.google_review_url}
                target="_blank"
                rel="noreferrer"
                className="ice-glass-white flex items-center justify-center gap-2 rounded-full py-3 text-xs font-semibold text-ice-slate transition hover:text-cobalt"
              >
                <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                Loved {result.store_name}? Leave a quick Google Review
              </a>
            )}
          </motion.div>
        )}
      </div>

      <p className="mt-8 text-center text-[11px] text-white/75">
        Powered by LoyalFrost · Official Meta WhatsApp Cloud API
      </p>
    </main>
  );
}
