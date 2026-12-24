"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2, ExternalLink, Plus, Power, ShieldAlert } from "lucide-react";

import { supabase } from "@/lib/supabaseClient";
import { apiClient } from "@/lib/apiClient";
import { FrostedGlassCard } from "@/components/glass/FrostedGlassCard";
import { CobaltPillButton } from "@/components/glass/CobaltPillButton";

const BUSINESS_TYPES = [
  "cafe",
  "restaurant",
  "optical",
  "mobile_shop",
  "salon",
  "gym",
  "bakery",
  "boutique",
  "clinic",
  "other",
];

export default function SuperAdminPage() {
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [overview, setOverview] = useState<any>(null);
  const [stores, setStores] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // 60-second onboarding modal
  const [showModal, setShowModal] = useState(false);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [businessType, setBusinessType] = useState("cafe");
  const [city, setCity] = useState("");
  const [cashierPin, setCashierPin] = useState("1234");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [creating, setCreating] = useState(false);

  const loadAll = async (tok: string) => {
    const [ov, st] = await Promise.all([
      apiClient.adminOverview(tok),
      apiClient.adminListStores(tok),
    ]);
    setOverview(ov);
    setStores(st.items);
  };

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      const tok = data.session?.access_token;
      if (!tok) {
        router.replace("/dashboard/login");
        return;
      }
      setToken(tok);
      try {
        await loadAll(tok);
      } catch (err: any) {
        setError(err.message || "Super-admin access required.");
      } finally {
        setLoading(false);
      }
    });
  }, [router]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setCreating(true);
    try {
      await apiClient.adminCreateStore(
        {
          name,
          slug: slug.toLowerCase().replace(/[^a-z0-9-]/g, "-"),
          business_type: businessType,
          city: city || null,
          cashier_pin: cashierPin,
          owner_email: ownerEmail || null,
          is_demo_mode: true,
        },
        token
      );
      setShowModal(false);
      setName("");
      setSlug("");
      setCity("");
      setOwnerEmail("");
      await loadAll(token);
    } catch (err: any) {
      alert(err.message || "Failed to onboard shop.");
    } finally {
      setCreating(false);
    }
  };

  const toggleActive = async (store: any) => {
    if (!token) return;
    await apiClient.adminUpdateStore(store.id, { is_active: !store.is_active }, token);
    await loadAll(token);
  };

  if (loading) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-5xl items-center justify-center px-4">
        <FrostedGlassCard variant="white" className="px-8 py-6 text-sm text-ice-slate">
          Loading Agency Super-Admin Cockpit...
        </FrostedGlassCard>
      </main>
    );
  }

  if (error) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md items-center justify-center px-4">
        <FrostedGlassCard variant="white" className="p-8 text-center">
          <ShieldAlert className="mx-auto h-8 w-8 text-rose-500" />
          <p className="mt-3 text-sm font-medium text-ice-slate">{error}</p>
          <Link href="/" className="mt-4 inline-block text-xs font-semibold text-cobalt">
            ← Return Home
          </Link>
        </FrostedGlassCard>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-[1380px] px-4 py-8 sm:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cobalt">
            Agency Super-Admin Cockpit
          </p>
          <h1 className="mt-1 text-3xl font-light text-ice-slate">
            Multi-Tenant Client Operations
          </h1>
        </div>
        <CobaltPillButton onClick={() => setShowModal(true)}>
          <span className="inline-flex items-center gap-2">
            <Plus className="h-4 w-4" />
            60-Second Shop Onboarding
          </span>
        </CobaltPillButton>
      </div>

      {/* Global Metrics */}
      {overview && (
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-4">
          <FrostedGlassCard variant="white" className="p-5">
            <p className="text-xs text-ice-slate/60">Active Shops</p>
            <p className="mt-2 text-3xl font-light text-ice-slate">
              {overview.active_stores} / {overview.total_stores}
            </p>
          </FrostedGlassCard>
          <FrostedGlassCard variant="white" className="p-5">
            <p className="text-xs text-ice-slate/60">Total Captured Customers</p>
            <p className="mt-2 text-3xl font-light text-ice-slate">
              {overview.total_customers.toLocaleString("en-IN")}
            </p>
          </FrostedGlassCard>
          <FrostedGlassCard variant="clear" className="p-5">
            <p className="text-xs text-white/80">Monthly WhatsApp Sends</p>
            <p className="mt-2 text-3xl font-light text-white">
              {overview.monthly_messages_sent.toLocaleString("en-IN")}
            </p>
          </FrostedGlassCard>
          <FrostedGlassCard variant="clear" className="p-5">
            <p className="text-xs text-white/80">Est. Agency MRR</p>
            <p className="mt-2 text-3xl font-light text-white">
              ₹{overview.estimated_agency_mrr_inr.toLocaleString("en-IN")}
            </p>
          </FrostedGlassCard>
        </div>
      )}

      {/* Client Table */}
      <FrostedGlassCard variant="white" className="mt-6 p-6" hoverLift={false}>
        <h2 className="text-lg font-medium text-ice-slate">Onboarded Client Shops</h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-ice-slate/10 text-ice-slate/55">
                <th className="py-2.5 pr-4">Shop</th>
                <th className="py-2.5 pr-4">Industry</th>
                <th className="py-2.5 pr-4">Customers</th>
                <th className="py-2.5 pr-4">Monthly Quota</th>
                <th className="py-2.5 pr-4">Quick Links</th>
                <th className="py-2.5">Kill-Switch</th>
              </tr>
            </thead>
            <tbody>
              {stores.map((s) => (
                <tr key={s.id} className="border-b border-ice-slate/5">
                  <td className="py-3 pr-4">
                    <p className="font-semibold text-ice-slate">{s.name}</p>
                    <p className="font-mono text-[11px] text-ice-slate/55">/{s.slug}</p>
                  </td>
                  <td className="py-3 pr-4 capitalize">{s.business_type.replace("_", " ")}</td>
                  <td className="py-3 pr-4 font-semibold text-cobalt">{s.customer_count}</td>
                  <td className="py-3 pr-4">
                    {s.messages_this_month} / {s.monthly_message_cap}
                  </td>
                  <td className="py-3 pr-4">
                    <div className="flex gap-2">
                      <Link
                        href={`/c/${s.slug}`}
                        className="inline-flex items-center gap-1 rounded-full bg-ice-top/60 px-2.5 py-1 text-[11px] font-medium text-ice-slate hover:text-cobalt"
                      >
                        QR <ExternalLink className="h-3 w-3" />
                      </Link>
                      <Link
                        href={`/redeem/${s.slug}`}
                        className="inline-flex items-center gap-1 rounded-full bg-ice-top/60 px-2.5 py-1 text-[11px] font-medium text-ice-slate hover:text-cobalt"
                      >
                        Cashier <ExternalLink className="h-3 w-3" />
                      </Link>
                    </div>
                  </td>
                  <td className="py-3">
                    <button
                      type="button"
                      onClick={() => toggleActive(s)}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                        s.is_active
                          ? "bg-emerald-100 text-emerald-800 hover:bg-rose-100 hover:text-rose-700"
                          : "bg-rose-100 text-rose-700 hover:bg-emerald-100 hover:text-emerald-800"
                      }`}
                    >
                      <Power className="h-3 w-3" />
                      {s.is_active ? "Active" : "Paused"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </FrostedGlassCard>

      {/* 60-Second Onboarding Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ice-slate/45 p-4 backdrop-blur-sm">
          <div className="ice-glass-white w-full max-w-md rounded-[28px] p-6">
            <div className="flex items-center gap-2 text-base font-semibold text-ice-slate">
              <Building2 className="h-5 w-5 text-cobalt" />
              Onboard New Local Shop
            </div>
            <form onSubmit={handleCreate} className="mt-4 space-y-3 text-xs">
              <input
                required
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (!slug) {
                    setSlug(
                      e.target.value
                        .toLowerCase()
                        .replace(/[^a-z0-9]+/g, "-")
                        .replace(/(^-|-$)/g, "")
                    );
                  }
                }}
                placeholder="Shop Name (e.g., Aroma Coffee Roasters)"
                className="w-full rounded-xl border border-ice-slate/15 bg-white px-3.5 py-2.5"
              />
              <input
                required
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="URL Slug (e.g., aroma-roasters)"
                className="w-full rounded-xl border border-ice-slate/15 bg-white px-3.5 py-2.5 font-mono"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={businessType}
                  onChange={(e) => setBusinessType(e.target.value)}
                  className="rounded-xl border border-ice-slate/15 bg-white px-3 py-2.5"
                >
                  {BUSINESS_TYPES.map((bt) => (
                    <option key={bt} value={bt}>
                      {bt.replace("_", " ")}
                    </option>
                  ))}
                </select>
                <input
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="City"
                  className="rounded-xl border border-ice-slate/15 bg-white px-3.5 py-2.5"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  required
                  pattern="\d{4,6}"
                  value={cashierPin}
                  onChange={(e) => setCashierPin(e.target.value)}
                  placeholder="Cashier PIN (1234)"
                  className="rounded-xl border border-ice-slate/15 bg-white px-3.5 py-2.5"
                />
                <input
                  type="email"
                  value={ownerEmail}
                  onChange={(e) => setOwnerEmail(e.target.value)}
                  placeholder="Owner Email (optional invite)"
                  className="rounded-xl border border-ice-slate/15 bg-white px-3.5 py-2.5"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-full border border-ice-slate/15 bg-white px-4 py-2 font-medium text-ice-slate"
                >
                  Cancel
                </button>
                <CobaltPillButton type="submit" disabled={creating}>
                  {creating ? "Creating..." : "Create Shop"}
                </CobaltPillButton>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
