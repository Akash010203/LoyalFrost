"use client";

import React from "react";
import { motion } from "framer-motion";
import { ChevronRight } from "lucide-react";

interface CobaltPillButtonProps {
  children: React.ReactNode;
  onClick?: () => void;
  type?: "button" | "submit" | "reset";
  disabled?: boolean;
  className?: string;
  showChevron?: boolean;
}

export function CobaltPillButton({
  children,
  onClick,
  type = "button",
  disabled = false,
  className = "",
  showChevron = true,
}: CobaltPillButtonProps) {
  return (
    <motion.button
      type={type}
      disabled={disabled}
      onClick={onClick}
      whileHover={disabled ? undefined : { scale: 1.02 }}
      whileTap={disabled ? undefined : { scale: 0.98 }}
      className={`group inline-flex items-center justify-between gap-3 rounded-full bg-cobalt py-2 pl-5 pr-2 text-sm font-medium text-white shadow-cobalt transition-colors hover:bg-cobalt-hover disabled:cursor-not-allowed disabled:opacity-55 ${className}`}
    >
      <span className="whitespace-nowrap">{children}</span>
      {showChevron && (
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-cobalt transition-transform group-hover:translate-x-0.5">
          <ChevronRight className="h-4 w-4 stroke-[2.5]" />
        </span>
      )}
    </motion.button>
  );
}
