"use client";

import React, { useState } from "react";
import { Calculator } from "lucide-react";

import { FrostedGlassCard } from "@/components/glass/FrostedGlassCard";

export function LiveRoiCalculator() {
  const [dailyWalkins, setDailyWalkins] = useState(45);
  const [scanRate, setScanRate] = useState(35);
  const [avgBill, setAvgBill] = useState(750);

  const monthlyCaptures = Math.round(dailyWalkins * 30 * (scanRate / 100));
  const repeatVisits = Math.round(monthlyCaptures * 0.28);
  const repeatRevenue = repeatVisits * avgBill;
  const metaCost = Math.round(monthlyCaptures * 1.35 * 1.02);
  const roiMultiple = metaCost > 0 ? (repeatRevenue / metaCost).toFixed(1) : "0";

  return (
    <section id="roi" className="mx-auto max-w-[1380px] px-4 py-12 sm:px-8">
      <FrostedGlassCard variant="white" className="p-7 sm:p-10" hoverLift={false}>
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-cobalt/10 px-3.5 py-1 text-xs font-medium text-cobalt">
              <Calculator className="h-3.5 w-3.5" />
              Live Indian Retail ROI Calculator
            </span>
            <h2 className="mt-3 text-3xl font-light tracking-[-0.025em] text-ice-slate">
              See how fast WhatsApp loyalty pays for itself
            </h2>

            <div className="mt-7 space-y-6">
              <div>
                <div className="flex justify-between text-xs font-medium text-ice-slate">
                  <span>Daily Walk-In Customers</span>
                  <span className="text-cobalt">{dailyWalkins} / day</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={250}
                  value={dailyWalkins}
                  onChange={(e) => setDailyWalkins(Number(e.target.value))}
                  className="mt-2 w-full accent-cobalt"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs font-medium text-ice-slate">
                  <span>Counter QR Scan Conversion</span>
                  <span className="text-cobalt">{scanRate}%</span>
                </div>
                <input
                  type="range"
                  min={15}
                  max={70}
                  value={scanRate}
                  onChange={(e) => setScanRate(Number(e.target.value))}
                  className="mt-2 w-full accent-cobalt"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs font-medium text-ice-slate">
                  <span>Average Bill Value (INR)</span>
                  <span className="text-cobalt">₹{avgBill.toLocaleString("en-IN")}</span>
                </div>
                <input
                  type="range"
                  min={200}
                  max={5000}
                  step={50}
                  value={avgBill}
                  onChange={(e) => setAvgBill(Number(e.target.value))}
                  className="mt-2 w-full accent-cobalt"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 lg:col-span-6">
            <div className="rounded-[24px] bg-gradient-to-br from-cobalt to-cobalt-deep p-6 text-white shadow-cobalt">
              <p className="text-xs font-light text-white/80">Est. Monthly Repeat Revenue</p>
              <p className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
                ₹{repeatRevenue.toLocaleString("en-IN")}
              </p>
              <p className="mt-2 text-xs text-white/75">
                ~{repeatVisits} repeat visits/mo unlocked
              </p>
            </div>

            <div className="rounded-[24px] border border-ice-slate/10 bg-ice-top/45 p-6">
              <p className="text-xs text-ice-slate/65">Monthly Opted-In Database</p>
              <p className="mt-3 text-3xl font-light text-ice-slate sm:text-4xl">
                +{monthlyCaptures}
              </p>
              <p className="mt-2 text-xs text-ice-slate/60">Verified +91 WhatsApp profiles</p>
            </div>

            <div className="rounded-[24px] border border-ice-slate/10 bg-ice-top/45 p-6">
              <p className="text-xs text-ice-slate/65">Est. Meta WhatsApp Cost</p>
              <p className="mt-3 text-3xl font-light text-ice-slate sm:text-4xl">
                ₹{metaCost.toLocaleString("en-IN")}
              </p>
              <p className="mt-2 text-xs text-ice-slate/60">~₹1.02/msg incl. 18% GST</p>
            </div>

            <div className="rounded-[24px] border border-cobalt/20 bg-cobalt/5 p-6">
              <p className="text-xs text-ice-slate/65">Projected Return Multiple</p>
              <p className="mt-3 text-3xl font-semibold text-cobalt sm:text-4xl">
                {roiMultiple}x
              </p>
              <p className="mt-2 text-xs text-ice-slate/60">Revenue per ₹1 Meta spend</p>
            </div>
          </div>
        </div>
      </FrostedGlassCard>
    </section>
  );
}
