"use client";

import React from "react";
import { motion } from "framer-motion";

interface GlassAvatarPillProps {
  activeShops: number;
  label?: string;
}

const AVATARS = [
  { initials: "BH", bg: "from-sky-400 to-cobalt" },
  { initials: "CL", bg: "from-cyan-400 to-blue-600" },
  { initials: "VM", bg: "from-indigo-400 to-cobalt-deep" },
  { initials: "AS", bg: "from-blue-300 to-sky-600" },
];

export function GlassAvatarPill({
  activeShops,
  label = "Active Shops",
}: GlassAvatarPillProps) {
  return (
    <motion.div
      initial={{ opacity: 0, x: 14 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.65, ease: "easeOut" }}
      className="ice-glass-pill inline-flex items-center gap-3 rounded-full py-1.5 pl-2 pr-4"
    >
      <div className="flex -space-x-2.5">
        {AVATARS.map((av, idx) => (
          <div
            key={av.initials}
            style={{ zIndex: 4 - idx }}
            className={`flex h-8 w-8 items-center justify-center rounded-full border-2 border-white/85 bg-gradient-to-br ${av.bg} text-[10px] font-semibold text-white shadow-sm`}
          >
            {av.initials}
          </div>
        ))}
      </div>
      <div className="flex items-baseline gap-1.5 text-xs">
        <span className="font-light text-white/90">{label}</span>
        <span className="font-semibold tracking-tight text-white">
          +{activeShops}
        </span>
      </div>
    </motion.div>
  );
}
