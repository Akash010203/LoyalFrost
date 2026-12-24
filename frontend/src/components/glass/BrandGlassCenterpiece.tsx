"use client";

import React from "react";
import { motion, useMotionValue, useSpring, useTransform } from "framer-motion";
import { Gift, MessageCircle, QrCode, Sparkles } from "lucide-react";

export function BrandGlassCenterpiece() {
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);

  const rotateY = useSpring(useTransform(mouseX, [-180, 180], [-14, 14]), {
    stiffness: 180,
    damping: 22,
  });
  const rotateX = useSpring(useTransform(mouseY, [-180, 180], [14, -14]), {
    stiffness: 180,
    damping: 22,
  });

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    mouseX.set(e.clientX - (rect.left + rect.width / 2));
    mouseY.set(e.clientY - (rect.top + rect.height / 2));
  };

  const handlePointerLeave = () => {
    mouseX.set(0);
    mouseY.set(0);
  };

  return (
    <div
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className="relative mx-auto flex h-[340px] w-[320px] items-center justify-center sm:h-[410px] sm:w-[400px]"
      style={{ perspective: 1100 }}
    >
      {/* Soft atmospheric halo behind sculpture */}
      <div className="pointer-events-none absolute h-64 w-64 rounded-full bg-cobalt/25 blur-[64px]" />
      <div className="pointer-events-none absolute h-52 w-52 rounded-full bg-white/55 blur-[42px]" />

      {/* Levitating 3D Liquid Glass Sculpture */}
      <motion.div
        animate={{ y: [0, -14, 0] }}
        transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
        style={{ rotateX, rotateY, transformStyle: "preserve-3d" }}
        className="relative flex h-64 w-64 items-center justify-center sm:h-72 sm:w-72"
      >
        {/* Back tilted frosted crystal facet */}
        <div
          style={{ transform: "translateZ(-28px) rotate(-12deg)" }}
          className="ice-glass-clear absolute h-52 w-52 rounded-[40px] border-white/60 bg-white/20"
        />

        {/* Secondary specular diamond glass plane */}
        <div
          style={{ transform: "translateZ(8px) rotate(14deg)" }}
          className="ice-glass-clear absolute h-48 w-48 rounded-[36px] border-white/70 bg-gradient-to-br from-white/45 via-sky-200/20 to-cobalt/20"
        />

        {/* Luminous Spinning Cobalt-Blue Refractive Liquid Orb */}
        <div
          style={{ transform: "translateZ(26px)" }}
          className="relative flex h-40 w-40 items-center justify-center rounded-full cobalt-swirl-orb overflow-hidden"
        >
          <div
            className="animate-orb-swirl absolute -inset-4 opacity-80"
            style={{
              background:
                "conic-gradient(from 0deg, rgba(255,255,255,0.85), rgba(11,124,255,0.15), rgba(160,225,255,0.92), rgba(0,75,181,0.55), rgba(255,255,255,0.85))",
            }}
          />
          {/* Inner Frosted QR Crystal Prism */}
          <div className="relative z-10 flex h-24 w-24 flex-col items-center justify-center rounded-[24px] border border-white/80 bg-white/30 backdrop-blur-xl shadow-inner">
            <QrCode className="h-12 w-12 text-white drop-shadow" strokeWidth={1.6} />
            <span className="mt-1 text-[9px] font-semibold uppercase tracking-[0.2em] text-white/95">
              SCAN VIP
            </span>
          </div>
          {/* Specular gloss highlight */}
          <div className="pointer-events-none absolute left-5 top-4 h-7 w-14 -rotate-12 rounded-full bg-white/65 blur-[3px]" />
        </div>

        {/* Orbiting Micro Glass Badge 1 — 20% OFF */}
        <motion.div
          animate={{ y: [0, -8, 0], x: [0, 4, 0] }}
          transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut" }}
          style={{ transform: "translateZ(52px)" }}
          className="ice-glass-white absolute -left-8 top-6 flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-ice-slate"
        >
          <Sparkles className="h-3.5 w-3.5 text-cobalt" />
          <span>20% OFF</span>
        </motion.div>

        {/* Orbiting Micro Glass Badge 2 — WhatsApp Sent */}
        <motion.div
          animate={{ y: [0, 9, 0], x: [0, -4, 0] }}
          transition={{ duration: 5.2, repeat: Infinity, ease: "easeInOut", delay: 0.6 }}
          style={{ transform: "translateZ(56px)" }}
          className="ice-glass-clear absolute -right-10 top-14 flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium text-white"
        >
          <MessageCircle className="h-3.5 w-3.5 text-white" />
          <span>WhatsApp Sent</span>
        </motion.div>

        {/* Orbiting Micro Glass Badge 3 — Birthday VIP */}
        <motion.div
          animate={{ y: [0, -6, 0] }}
          transition={{ duration: 4.8, repeat: Infinity, ease: "easeInOut", delay: 1.1 }}
          style={{ transform: "translateZ(48px)" }}
          className="ice-glass-white absolute -right-6 bottom-6 flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium text-ice-slate"
        >
          <Gift className="h-3.5 w-3.5 text-cobalt" />
          <span>Birthday VIP</span>
        </motion.div>
      </motion.div>
    </div>
  );
}
