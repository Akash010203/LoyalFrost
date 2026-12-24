"use client";

import React, { useRef, useState } from "react";
import { motion } from "framer-motion";

interface FrostedGlassCardProps {
  children: React.ReactNode;
  variant?: "clear" | "white";
  className?: string;
  onClick?: () => void;
  hoverLift?: boolean;
}

export function FrostedGlassCard({
  children,
  variant = "clear",
  className = "",
  onClick,
  hoverLift = true,
}: FrostedGlassCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [glare, setGlare] = useState({ x: 50, y: 20, opacity: 0 });

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = cardRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setGlare({ x, y, opacity: 1 });
  };

  const handlePointerLeave = () => {
    setGlare((prev) => ({ ...prev, opacity: 0 }));
  };

  return (
    <motion.div
      ref={cardRef}
      onClick={onClick}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      whileHover={hoverLift ? { y: -3 } : undefined}
      transition={{ type: "spring", stiffness: 320, damping: 28 }}
      className={`relative overflow-hidden rounded-[26px] ${
        variant === "white" ? "ice-glass-white text-ice-slate" : "ice-glass-clear text-white"
      } ${className}`}
    >
      {/* Pointer-tracking specular glare */}
      <div
        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
        style={{
          opacity: glare.opacity,
          background: `radial-gradient(280px circle at ${glare.x}% ${glare.y}%, rgba(255,255,255,0.42), rgba(255,255,255,0) 70%)`,
        }}
      />
      <div className="relative z-10 h-full">{children}</div>
    </motion.div>
  );
}
