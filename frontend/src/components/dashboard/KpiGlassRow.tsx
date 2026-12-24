"use client";

import React from "react";
import { IndianRupee, MessageCircle, Repeat, Users } from "lucide-react";

import { FrostedGlassCard } from "@/components/glass/FrostedGlassCard";

interface KpiGlassRowProps {
  kpis: {
    total_customers: number;
    repeat_customers: number;
    coupons_redeemed: number;
    redemption_rate_pct: number;
    repeat_revenue_inr: number;
    monthly_messages_sent: number;
    monthly_message_cap: number;
    meta_spend_inr: number;
  };
}

export function KpiGlassRow({ kpis }: KpiGlassRowProps) {
  const cards = [
    {
      label: "Captured Customers",
      value: kpis.total_customers.toLocaleString("en-IN"),
      sub: `${kpis.repeat_customers} repeat visitors`,
      icon: Users,
      variant: "white" as const,
    },
    {
      label: "Repeat Revenue",
      value: `₹${Math.round(kpis.repeat_revenue_inr).toLocaleString("en-IN")}`,
      sub: `${kpis.coupons_redeemed} coupons redeemed`,
      icon: IndianRupee,
      variant: "white" as const,
    },
    {
      label: "Redemption Rate",
      value: `${kpis.redemption_rate_pct}%`,
      sub: "Verified counter scans",
      icon: Repeat,
      variant: "clear" as const,
    },
    {
      label: "Monthly WhatsApp Quota",
      value: `${kpis.monthly_messages_sent} / ${kpis.monthly_message_cap}`,
      sub: `Meta spend: ₹${kpis.meta_spend_inr.toFixed(2)}`,
      icon: MessageCircle,
      variant: "clear" as const,
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map((card) => {
        const Icon = card.icon;
        const isWhite = card.variant === "white";
        return (
          <FrostedGlassCard key={card.label} variant={card.variant} className="p-5">
            <div className="flex items-start justify-between">
              <p
                className={`text-xs font-medium ${
                  isWhite ? "text-ice-slate/60" : "text-white/80"
                }`}
              >
                {card.label}
              </p>
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-full ${
                  isWhite ? "bg-cobalt/10 text-cobalt" : "bg-white/20 text-white"
                }`}
              >
                <Icon className="h-4 w-4" />
              </span>
            </div>
            <p
              className={`mt-3 text-3xl font-light tracking-tight ${
                isWhite ? "text-ice-slate" : "text-white"
              }`}
            >
              {card.value}
            </p>
            <p
              className={`mt-1.5 text-xs ${
                isWhite ? "text-ice-slate/55" : "text-white/75"
              }`}
            >
              {card.sub}
            </p>
          </FrostedGlassCard>
        );
      })}
    </div>
  );
}
