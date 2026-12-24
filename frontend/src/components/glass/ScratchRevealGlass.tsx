"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import confetti from "canvas-confetti";
import { Check, Copy, Sparkles } from "lucide-react";

interface ScratchRevealGlassProps {
  discountPercent: number;
  isJackpot: boolean;
  couponCode: string;
  expiresAt: string;
  alreadyClaimed?: boolean;
  onRevealed?: () => void;
}

export function ScratchRevealGlass({
  discountPercent,
  isJackpot,
  couponCode,
  expiresAt,
  alreadyClaimed = false,
  onRevealed,
}: ScratchRevealGlassProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [revealed, setRevealed] = useState(alreadyClaimed);
  const [isScratching, setIsScratching] = useState(false);
  const [copied, setCopied] = useState(false);
  const scratchedPoints = useRef(0);

  useEffect(() => {
    if (revealed) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;

    // Frosted ice-blue liquid glass foil gradient
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, "#DCE9F1");
    grad.addColorStop(0.45, "#9BC4E2");
    grad.addColorStop(0.75, "#0B7CFF");
    grad.addColorStop(1, "#BDD5E4");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Specular silver-white sheen bands
    ctx.fillStyle = "rgba(255, 255, 255, 0.32)";
    ctx.beginPath();
    ctx.ellipse(w * 0.25, h * 0.28, 120, 45, -0.35, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
    ctx.font = "600 15px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("SCRATCH ICE GLASS TO REVEAL", w / 2, h / 2 - 6);
    ctx.font = "400 12px sans-serif";
    ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
    ctx.fillText("or tap the dissolve button below", w / 2, h / 2 + 18);
  }, [revealed]);

  const triggerReveal = () => {
    if (revealed) return;
    setRevealed(true);
    confetti({
      particleCount: isJackpot ? 95 : 55,
      spread: 72,
      origin: { y: 0.62 },
      colors: isJackpot
        ? ["#0B7CFF", "#38BDF8", "#FACC15", "#FFFFFF"]
        : ["#0B7CFF", "#7DD3FC", "#DCE9F1", "#FFFFFF"],
    });
    onRevealed?.();
  };

  const scratchAt = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas || revealed) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const x = (clientX - rect.left) * scaleX;
    const y = (clientY - rect.top) * scaleY;

    ctx.globalCompositeOperation = "destination-out";
    ctx.beginPath();
    ctx.arc(x, y, 26, 0, Math.PI * 2);
    ctx.fill();

    scratchedPoints.current += 1;
    if (scratchedPoints.current > 18) {
      triggerReveal();
    }
  };

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(couponCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const formattedExpiry = new Date(expiresAt).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-[28px] border border-white/90 bg-gradient-to-b from-white/95 to-[#EBF4FA]/90 p-6 text-center shadow-ice-white">
        {/* Underlying Reward */}
        <motion.div
          initial={false}
          animate={{ scale: revealed ? 1 : 0.94, opacity: revealed ? 1 : 0.65 }}
          transition={{ type: "spring", stiffness: 320, damping: 28 }}
          className="py-3"
        >
          {isJackpot ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-cobalt to-amber-500 px-3.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-white shadow">
              <Sparkles className="h-3.5 w-3.5" />
              JACKPOT REWARD UNLOCKED
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-cobalt/10 px-3.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-cobalt">
              INSTANT VIP REWARD
            </span>
          )}

          <div
            className={`mt-3 text-6xl font-light tracking-[-0.04em] ${
              isJackpot ? "text-cobalt" : "text-ice-slate"
            }`}
          >
            {discountPercent}% <span className="text-2xl font-medium">OFF</span>
          </div>

          <div className="mt-4 flex items-center justify-center gap-2">
            <code className="rounded-xl border border-cobalt/20 bg-cobalt/5 px-4 py-2 font-mono text-base font-semibold tracking-wider text-ice-slate">
              {couponCode}
            </code>
            <button
              type="button"
              onClick={copyCode}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-ice-slate/10 bg-white text-ice-slate transition hover:border-cobalt hover:text-cobalt"
              title="Copy coupon code"
            >
              {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
            </button>
          </div>

          <p className="mt-3 text-xs text-ice-slate/60">
            Show this code at billing · Valid till <span className="font-medium">{formattedExpiry}</span>
          </p>
        </motion.div>

        {/* Scratchable Frosted Ice Overlay */}
        <AnimatePresence>
          {!revealed && (
            <motion.div
              exit={{ opacity: 0, scale: 1.08, filter: "blur(14px)" }}
              transition={{ type: "spring", stiffness: 320, damping: 28 }}
              className="absolute inset-0 z-20 cursor-pointer touch-none"
            >
              <canvas
                ref={canvasRef}
                width={380}
                height={230}
                className="h-full w-full"
                onPointerDown={(e) => {
                  setIsScratching(true);
                  scratchAt(e.clientX, e.clientY);
                }}
                onPointerMove={(e) => {
                  if (isScratching) scratchAt(e.clientX, e.clientY);
                }}
                onPointerUp={() => setIsScratching(false)}
                onPointerLeave={() => setIsScratching(false)}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {!revealed && (
        <button
          type="button"
          onClick={triggerReveal}
          className="w-full rounded-full bg-cobalt py-3 text-sm font-medium text-white shadow-cobalt transition hover:bg-cobalt-hover"
        >
          Tap to Dissolve Ice Glass
        </button>
      )}
    </div>
  );
}
