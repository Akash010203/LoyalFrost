"use client";

import React from "react";
import { motion } from "framer-motion";
import { ArrowUpRight } from "lucide-react";

interface HighlightNotchCardProps {
  title: string;
  subtitle: string;
  onAction?: () => void;
  className?: string;
}

export function HighlightNotchCard({
  title,
  subtitle,
  onAction,
  className = "",
}: HighlightNotchCardProps) {
  return (
    <motion.div
      whileHover={{ y: -5 }}
      transition={{ type: "spring", stiffness: 300, damping: 26 }}
      onClick={onAction}
      className={`relative cursor-pointer select-none ${className}`}
    >
      {/* Curved Top-Left Inset Notch holding Swirling Cobalt Glass Orb */}
      <div className="relative z-20 flex items-end">
        <div className="ice-glass-white relative flex h-16 w-20 items-center justify-center rounded-t-[26px] border-b-0 pb-1">
          {/* Swirling glossy cobalt orb */}
          <div className="relative h-11 w-11 rounded-full cobalt-swirl-orb overflow-hidden">
            <div
              className="animate-orb-swirl absolute inset-0 opacity-80"
              style={{
                background:
                  "conic-gradient(from 40deg, rgba(255,255,255,0.85), rgba(11,124,255,0.2), rgba(130,210,255,0.9), rgba(0,70,185,0.4), rgba(255,255,255,0.85))",
              }}
            />
            <div className="absolute left-2 top-1.5 h-3 w-4 rounded-full bg-white/75 blur-[1.5px]" />
          </div>
          {/* Smooth curved bridge into lower card body */}
          <svg
            viewBox="0 0 28 28"
            className="pointer-events-none absolute -right-[27px] bottom-0 h-7 w-7 fill-white/90"
            aria-hidden="true"
          >
            <path d="M0 0 C0 16, 12 28, 28 28 L0 28 Z" />
          </svg>
        </div>
      </div>

      {/* Main Elevated Frosted White Body */}
      <div className="ice-glass-white relative -mt-[1px] rounded-b-[26px] rounded-tr-[26px] p-5 pt-4 text-ice-slate">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-[19px] font-medium leading-tight tracking-[-0.015em] text-ice-slate">
            {title}
          </h3>
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-ice-slate/10 bg-white/80 text-ice-slate/70 transition hover:bg-cobalt hover:text-white">
            <ArrowUpRight className="h-4 w-4" />
          </span>
        </div>
        <p className="mt-2.5 text-[13px] leading-relaxed text-ice-slate/65">
          {subtitle}
        </p>
      </div>
    </motion.div>
  );
}
