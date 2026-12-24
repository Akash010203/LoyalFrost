"use client";

import React, { useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowUpRight, Clock, MessageCircle, Sparkles } from "lucide-react";

import { FrostedGlassCard } from "@/components/glass/FrostedGlassCard";
import { CobaltPillButton } from "@/components/glass/CobaltPillButton";

const INDUSTRIES = [
  {
    id: "cafe",
    label: "Cafes",
    demoSlug: "brewhouse-cafe",
    shopName: "Brewhouse Artisan Cafe",
    cycle: "30-day comeback cycle",
    range: "1%–20% (85% in 1%–10%)",
    avgBill: "₹450",
    whatsapp:
      "Hi Aarav! Your favorite corner table & freshly brewed latte are waiting at Brewhouse Artisan Cafe. Show code *COME-08-K9M4* for *8% OFF* today!",
  },
  {
    id: "optical",
    label: "Optical & Lens Shops",
    demoSlug: "clarity-lens-hub",
    shopName: "Clarity Lens Hub",
    cycle: "180-day eye checkup cycle",
    range: "5%–20% (85% in 5%–10%)",
    avgBill: "₹2,800",
    whatsapp:
      "Hi Priya! Time for a complimentary eye checkup & lens polish at Clarity Lens Hub? Enjoy *10% OFF* new frames with code *COME-10-P4X7*!",
  },
  {
    id: "mobile",
    label: "Mobile Stores",
    demoSlug: "volt-mobile-zone",
    shopName: "Volt Mobile Zone",
    cycle: "75-day accessory cycle",
    range: "2%–20% (85% in 2%–10%)",
    avgBill: "₹1,400",
    whatsapp:
      "Hi Rohan! Need a fresh HD tempered glass or GaN fast charger? Volt Mobile Zone reserved *₹250 Digital Gift Card* (code *GIFT-250-V8R2*) for you!",
  },
  {
    id: "salon",
    label: "Salons",
    demoSlug: "brewhouse-cafe",
    shopName: "Atelier Hair & Glow",
    cycle: "35-day grooming cycle",
    range: "5%–20% (85% in 5%–10%)",
    avgBill: "₹950",
    whatsapp:
      "Hi Meera! Ready for your monthly refresh? Show code *COME-09-S2K8* at Atelier Hair & Glow for *9% OFF* styling this week.",
  },
  {
    id: "gym",
    label: "Gyms & Boutiques",
    demoSlug: "clarity-lens-hub",
    shopName: "Pulse Studio & Boutique",
    cycle: "25–45 day retention cycle",
    range: "5%–20% (85% in 5%–10%)",
    avgBill: "₹2,100",
    whatsapp:
      "🎂 Happy Birthday Vikram! Celebrate with us this week and unlock *16% OFF* (Jackpot VIP!) using code *BDAY-16-M7Q3*.",
  },
];

export function IndustrySwitcher() {
  const [activeId, setActiveId] = useState(INDUSTRIES[0].id);
  const current = INDUSTRIES.find((i) => i.id === activeId) || INDUSTRIES[0];

  return (
    <section id="industries" className="mx-auto max-w-[1380px] px-4 py-12 sm:px-8">
      <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <span className="ice-glass-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-medium text-ice-slate">
            <Sparkles className="h-3.5 w-3.5 text-cobalt" />
            Built for Every Local Business
          </span>
          <h2 className="mt-3 text-3xl font-light tracking-[-0.025em] text-ice-slate sm:text-4xl">
            Smart industry cycles, zero manual chasing
          </h2>
        </div>
        <div className="flex flex-wrap gap-2">
          {INDUSTRIES.map((item) => {
            const active = item.id === activeId;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveId(item.id)}
                className={`rounded-full px-4 py-2 text-xs font-medium transition ${
                  active
                    ? "bg-cobalt text-white shadow-cobalt"
                    : "ice-glass-pill text-ice-slate hover:bg-white/60"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={current.id}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -12 }}
          transition={{ duration: 0.25 }}
          className="grid grid-cols-1 gap-6 lg:grid-cols-12"
        >
          <FrostedGlassCard variant="white" className="p-7 lg:col-span-7" hoverLift={false}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-[0.16em] text-cobalt">
                  {current.label} Preset
                </p>
                <h3 className="mt-1 text-2xl font-medium text-ice-slate">
                  {current.shopName}
                </h3>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-cobalt/10 px-3.5 py-1.5 text-xs font-medium text-cobalt">
                <Clock className="h-3.5 w-3.5" />
                {current.cycle}
              </span>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-ice-slate/10 bg-white/70 p-4">
                <p className="text-[11px] uppercase tracking-wider text-ice-slate/55">
                  Weighted Odds
                </p>
                <p className="mt-1 text-sm font-semibold text-ice-slate">{current.range}</p>
              </div>
              <div className="rounded-2xl border border-ice-slate/10 bg-white/70 p-4">
                <p className="text-[11px] uppercase tracking-wider text-ice-slate/55">
                  Avg Bill Value
                </p>
                <p className="mt-1 text-sm font-semibold text-ice-slate">{current.avgBill}</p>
              </div>
              <div className="rounded-2xl border border-ice-slate/10 bg-white/70 p-4">
                <p className="text-[11px] uppercase tracking-wider text-ice-slate/55">
                  Anti-Spam Cap
                </p>
                <p className="mt-1 text-sm font-semibold text-ice-slate">Max 1 auto / month</p>
              </div>
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link href={`/c/${current.demoSlug}`}>
                <CobaltPillButton>Launch {current.label} QR Demo</CobaltPillButton>
              </Link>
              <Link
                href={`/redeem/${current.demoSlug}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-ice-slate/15 bg-white px-5 py-2.5 text-xs font-medium text-ice-slate transition hover:border-cobalt hover:text-cobalt"
              >
                Cashier Counter (PIN 1234)
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </FrostedGlassCard>

          <FrostedGlassCard variant="clear" className="p-7 lg:col-span-5" hoverLift={false}>
            <div className="flex items-center gap-2 text-xs font-medium text-white/90">
              <MessageCircle className="h-4 w-4" />
              Live Meta Cloud API WhatsApp Preview
            </div>
            <div className="mt-5 rounded-[22px] rounded-tl-md bg-white/95 p-5 text-sm leading-relaxed text-ice-slate shadow-lg">
              <div className="mb-2 flex items-center justify-between text-[11px] text-ice-slate/50">
                <span className="font-semibold text-emerald-700">{current.shopName} ✓</span>
                <span>11:00 AM IST</span>
              </div>
              <p className="whitespace-pre-line">{current.whatsapp}</p>
              <div className="mt-3 flex items-center justify-between border-t border-ice-slate/10 pt-2.5 text-[11px] text-ice-slate/50">
                <span>Official Meta Template</span>
                <span className="font-medium text-cobalt">~₹1.02 incl. GST</span>
              </div>
            </div>
          </FrostedGlassCard>
        </motion.div>
      </AnimatePresence>
    </section>
  );
}
