"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { motion, useMotionValue, useSpring } from "framer-motion";
import { ArrowUpRight, ShieldCheck } from "lucide-react";

import { BrandGlassCenterpiece } from "./BrandGlassCenterpiece";
import { CobaltPillButton } from "./CobaltPillButton";
import { FrostedGlassCard } from "./FrostedGlassCard";
import { GlassAvatarPill } from "./GlassAvatarPill";
import { HighlightNotchCard } from "./HighlightNotchCard";

interface EditorialHeroStageProps {
  activeShops: number;
  repeatLiftPct?: number;
  onTryDemo?: () => void;
  onBookSetup?: () => void;
}

export function EditorialHeroStage({
  activeShops,
  repeatLiftPct = 42,
  onTryDemo,
  onBookSetup,
}: EditorialHeroStageProps) {
  const parallaxX = useMotionValue(0);
  const smoothX = useSpring(parallaxX, { stiffness: 120, damping: 24 });
  const [displayPct, setDisplayPct] = useState(0);

  useEffect(() => {
    let frame = 0;
    const totalFrames = 32;
    const timer = setInterval(() => {
      frame += 1;
      const next = Math.round((repeatLiftPct * frame) / totalFrames);
      setDisplayPct(next);
      if (frame >= totalFrames) clearInterval(timer);
    }, 28);
    return () => clearInterval(timer);
  }, [repeatLiftPct]);

  const handleStageMove = (e: React.PointerEvent<HTMLElement>) => {
    const ratio = e.clientX / (window.innerWidth || 1) - 0.5;
    parallaxX.set(ratio * -24);
  };

  return (
    <section
      onPointerMove={handleStageMove}
      className="relative mx-auto max-w-[1380px] px-4 pt-5 pb-12 sm:px-8"
    >
      {/* Framed Editorial Stage Container matching 1.jpg */}
      <div className="relative overflow-hidden rounded-[34px] border border-white/55 bg-gradient-to-b from-[#DCE9F1]/90 via-[#BDD5E4]/85 to-[#8FB1C8]/90 px-5 pt-5 pb-8 shadow-[0_32px_90px_-24px_rgba(20,50,78,0.28)] sm:px-10 sm:pb-10">
        {/* Top Minimal Floating Header */}
        <header className="relative z-30 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/80 text-cobalt shadow-sm">
              <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current" aria-hidden="true">
                <path d="M12 2L4 7v10l8 5 8-5V7l-8-5zm0 2.4L17.6 8 12 11.5 6.4 8 12 4.4zM6 9.8l5 3.1v6.2l-5-3.1V9.8zm12 6.2l-5 3.1v-6.2l5-3.1v6.2z" />
              </svg>
            </span>
            <span className="hidden text-sm font-medium tracking-wide text-ice-nav sm:inline">
              LoyalFrost
            </span>
          </Link>

          <nav className="hidden items-center gap-7 text-[13px] font-normal tracking-wide text-ice-nav/85 md:flex">
            <a href="#top" className="rounded-full bg-white/45 px-3.5 py-1 text-ice-slate">
              home
            </a>
            <a href="#industries" className="transition hover:text-cobalt">
              industries
            </a>
            <a href="#how-it-works" className="transition hover:text-cobalt">
              how it works
            </a>
            <a href="#roi" className="transition hover:text-cobalt">
              roi
            </a>
            <Link href="/c/brewhouse-cafe" className="transition hover:text-cobalt">
              demo
            </Link>
            <Link href="/admin" className="transition hover:text-cobalt">
              agency
            </Link>
          </nav>

          <Link
            href="/dashboard/login"
            className="rounded-full bg-white px-5 py-2 text-xs font-medium text-ice-slate shadow-sm transition hover:bg-white/90"
          >
            Owner Login
          </Link>
        </header>

        {/* 3-LAYER DEPTH HERO STAGE */}
        <div className="relative mt-6 min-h-[560px] sm:mt-8 lg:min-h-[600px]">
          {/* LAYER 1 (BACK): Giant Translucent Serif Watermark */}
          <motion.div
            style={{ x: smoothX }}
            className="pointer-events-none absolute inset-x-0 top-6 z-0 flex justify-center overflow-hidden text-center sm:top-10"
          >
            <span className="editorial-watermark font-serif font-light uppercase whitespace-nowrap">
              LOYALTY
            </span>
          </motion.div>

          {/* LAYER 2 (MIDDLE): Floating Cobalt & Ice Liquid Glass Brand Sculpture */}
          <div className="relative z-10 flex justify-center pt-2 sm:pt-4">
            <BrandGlassCenterpiece />
          </div>

          {/* MID-RIGHT FLOATING AVATAR PILL */}
          <div className="relative z-20 mt-4 flex justify-center lg:absolute lg:right-2 lg:top-[270px] lg:mt-0">
            <GlassAvatarPill activeShops={activeShops} label="Active Shops" />
          </div>

          {/* LAYER 3 (FRONT): Overlapping Asymmetric Left Copy + 3 Floating Glass Cards */}
          <div className="relative z-20 mt-8 grid grid-cols-1 items-end gap-6 lg:-mt-28 lg:grid-cols-12">
            {/* Bottom-Left Editorial Copy Block */}
            <div className="lg:col-span-4 lg:pb-2">
              <h1 className="text-[42px] font-light leading-[1.04] tracking-[-0.03em] text-white sm:text-[50px]">
                Build your
                <span className="block">
                  <span className="font-extralight text-white/50">&amp;</span> grow loyalty
                </span>
              </h1>
              <p className="mt-4 max-w-xs text-[13px] font-light leading-relaxed text-white/85">
                Turn every walk-in bill into a weighted QR reward, automated Meta WhatsApp
                comeback, and digital gift card.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <CobaltPillButton onClick={onTryDemo}>Try Live Demo</CobaltPillButton>
                <button
                  type="button"
                  onClick={onBookSetup}
                  className="rounded-full bg-white px-5 py-2.5 text-sm font-medium text-ice-slate shadow-sm transition hover:bg-white/90"
                >
                  Book Setup
                </button>
              </div>
            </div>

            {/* Bottom 3 Overlapping Glass Cards */}
            <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-3 lg:col-span-8">
              {/* Card 1: Clear Ice Glass */}
              <FrostedGlassCard variant="clear" className="min-h-[172px] p-5">
                <div className="flex h-full flex-col justify-between">
                  <div className="flex items-start justify-between">
                    <span className="ice-glass-pill rounded-full px-3 py-1 text-[11px] font-medium text-white/95">
                      Weighted Rewards
                    </span>
                    <span className="flex h-8 w-8 items-center justify-center rounded-full border border-white/40 bg-white/15 text-white">
                      <ArrowUpRight className="h-4 w-4" />
                    </span>
                  </div>
                  <div className="mt-5 flex items-center gap-3.5">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/60 bg-gradient-to-br from-white/50 to-cobalt/30 shadow-inner">
                      <ShieldCheck className="h-6 w-6 text-white" strokeWidth={1.7} />
                    </div>
                    <p className="text-[15px] font-light leading-snug text-white">
                      AI ensures total repeat visits
                    </p>
                  </div>
                </div>
              </FrostedGlassCard>

              {/* Card 2: Elevated Frosted White Hero Card with Top-Left Notch */}
              <HighlightNotchCard
                title="Integrated AI Agent"
                subtitle="Automated WhatsApp offers & digital gift cards tailored to every local shop."
                onAction={onTryDemo}
                className="sm:-mb-1"
              />

              {/* Card 3: Clear Ice Glass Metric Card */}
              <FrostedGlassCard variant="clear" className="min-h-[172px] p-5">
                <div className="flex h-full flex-col justify-between">
                  <div className="flex items-start justify-between">
                    <div className="text-[48px] font-extralight leading-none tracking-[-0.04em] text-white">
                      {displayPct}
                      <span className="text-2xl font-light text-white/80">%</span>
                    </div>
                    <span className="flex h-8 w-8 items-center justify-center rounded-full border border-white/40 bg-white/15 text-white">
                      <ArrowUpRight className="h-4 w-4" />
                    </span>
                  </div>
                  <p className="mt-4 text-[12px] font-light leading-relaxed text-white/85">
                    Average lift in repeat walk-in customers with automated WhatsApp reminders.
                  </p>
                </div>
              </FrostedGlassCard>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
