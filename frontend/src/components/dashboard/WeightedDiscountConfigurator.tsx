"use client";

import React, { useState } from "react";
import { Dices, Save, Sparkles } from "lucide-react";

import { apiClient, SimulationStats, StoreSettings } from "@/lib/apiClient";
import { FrostedGlassCard } from "@/components/glass/FrostedGlassCard";
import { CobaltPillButton } from "@/components/glass/CobaltPillButton";

interface Props {
  settings: StoreSettings;
  token: string;
  onUpdated: (s: StoreSettings) => void;
}

export function WeightedDiscountConfigurator({ settings, token, onUpdated }: Props) {
  const [minPct, setMinPct] = useState(settings.min_discount);
  const [safeCap, setSafeCap] = useState(settings.safe_cap);
  const [maxPct, setMaxPct] = useState(settings.max_discount);
  const [safeWeightPct, setSafeWeightPct] = useState(Math.round(settings.safe_weight * 100));
  const [sim, setSim] = useState<SimulationStats | null>(null);
  const [loadingSim, setLoadingSim] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const runSimulation = async () => {
    setLoadingSim(true);
    setNotice(null);
    try {
      const res = await apiClient.simulateDiscount(
        {
          min_discount: minPct,
          max_discount: maxPct,
          safe_cap: safeCap,
          safe_weight: safeWeightPct / 100,
          trials: 1000,
        },
        token
      );
      setSim(res);
    } catch (err: any) {
      setNotice(err.message || "Simulation failed.");
    } finally {
      setLoadingSim(false);
    }
  };

  const saveConfig = async () => {
    setSaving(true);
    setNotice(null);
    try {
      const updated = await apiClient.updateSettings(
        {
          min_discount: minPct,
          max_discount: maxPct,
          safe_cap: safeCap,
          safe_weight: Number((safeWeightPct / 100).toFixed(3)),
        },
        token
      );
      onUpdated(updated);
      setNotice("Weighted discount rules saved!");
    } catch (err: any) {
      setNotice(err.message || "Unable to save settings.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <FrostedGlassCard variant="white" className="p-6 sm:p-8" hoverLift={false}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-xl font-medium text-ice-slate">
            Weighted Discount Margin Engine
          </h3>
          <p className="mt-1 text-xs text-ice-slate/60">
            Cryptographically secure server-side rolls protect your margins while keeping jackpots exciting.
          </p>
        </div>
        <button
          type="button"
          onClick={runSimulation}
          disabled={loadingSim}
          className="inline-flex items-center gap-2 rounded-full border border-cobalt/30 bg-cobalt/10 px-4 py-2 text-xs font-semibold text-cobalt transition hover:bg-cobalt hover:text-white"
        >
          <Dices className="h-4 w-4" />
          {loadingSim ? "Simulating..." : "Test 10 Sample Rolls"}
        </button>
      </div>

      {/* Visual Probability Bar */}
      <div className="mt-6">
        <div className="mb-2 flex justify-between text-xs font-medium">
          <span className="text-cobalt">
            Safe Zone ({minPct}%–{safeCap}%): {safeWeightPct}% chance
          </span>
          <span className="text-amber-600">
            Jackpot Zone ({Math.min(safeCap + 1, maxPct)}%–{maxPct}%): {100 - safeWeightPct}% chance
          </span>
        </div>
        <div className="flex h-3.5 overflow-hidden rounded-full bg-ice-top">
          <div
            className="bg-cobalt transition-all"
            style={{ width: `${safeWeightPct}%` }}
          />
          <div
            className="bg-gradient-to-r from-amber-400 to-orange-500 transition-all"
            style={{ width: `${100 - safeWeightPct}%` }}
          />
        </div>
      </div>

      {/* Sliders */}
      <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div>
          <label className="flex justify-between text-xs font-medium text-ice-slate">
            <span>Min Discount %</span>
            <span className="text-cobalt">{minPct}%</span>
          </label>
          <input
            type="range"
            min={1}
            max={Math.min(safeCap, 30)}
            value={minPct}
            onChange={(e) => setMinPct(Number(e.target.value))}
            className="mt-2 w-full accent-cobalt"
          />
        </div>

        <div>
          <label className="flex justify-between text-xs font-medium text-ice-slate">
            <span>Safe Cap %</span>
            <span className="text-cobalt">{safeCap}%</span>
          </label>
          <input
            type="range"
            min={minPct}
            max={maxPct}
            value={safeCap}
            onChange={(e) => setSafeCap(Number(e.target.value))}
            className="mt-2 w-full accent-cobalt"
          />
        </div>

        <div>
          <label className="flex justify-between text-xs font-medium text-ice-slate">
            <span>Max Jackpot Discount %</span>
            <span className="text-amber-600">{maxPct}%</span>
          </label>
          <input
            type="range"
            min={safeCap}
            max={50}
            value={maxPct}
            onChange={(e) => setMaxPct(Number(e.target.value))}
            className="mt-2 w-full accent-cobalt"
          />
        </div>

        <div>
          <label className="flex justify-between text-xs font-medium text-ice-slate">
            <span>Safe Zone Probability</span>
            <span className="text-cobalt">{safeWeightPct}%</span>
          </label>
          <input
            type="range"
            min={50}
            max={98}
            value={safeWeightPct}
            onChange={(e) => setSafeWeightPct(Number(e.target.value))}
            className="mt-2 w-full accent-cobalt"
          />
        </div>
      </div>

      {/* Live 10 Sample Rolls */}
      {sim && (
        <div className="mt-6 rounded-2xl border border-cobalt/15 bg-ice-top/40 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-ice-slate">
              1,000-Trial Expected Avg Discount: {sim.expected_avg_discount}%
            </span>
            <span className="text-ice-slate/65">
              Safe: {sim.safe_zone_pct}% · Jackpot: {sim.jackpot_zone_pct}%
            </span>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {sim.sample_10_rolls.map((r, idx) => (
              <span
                key={idx}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold ${
                  r.is_jackpot
                    ? "bg-gradient-to-r from-cobalt to-amber-500 text-white"
                    : "bg-white text-ice-slate border border-ice-slate/10"
                }`}
              >
                {r.is_jackpot && <Sparkles className="h-3 w-3" />}
                {r.discount_percent}%
              </span>
            ))}
          </div>
        </div>
      )}

      {notice && <p className="mt-4 text-xs font-medium text-cobalt">{notice}</p>}

      <div className="mt-6 flex justify-end">
        <CobaltPillButton onClick={saveConfig} disabled={saving}>
          <span className="inline-flex items-center gap-2">
            <Save className="h-4 w-4" />
            {saving ? "Saving..." : "Save Weighted Rules"}
          </span>
        </CobaltPillButton>
      </div>
    </FrostedGlassCard>
  );
}
