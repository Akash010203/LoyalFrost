"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BarChart3,
  Gift,
  LogOut,
  MessageSquareText,
  QrCode,
  Settings,
  Sliders,
  Sparkles,
  Users,
} from "lucide-react";

import { supabase } from "@/lib/supabaseClient";
import { apiClient, StoreSettings } from "@/lib/apiClient";
import { FrostedGlassCard } from "@/components/glass/FrostedGlassCard";
import { CobaltPillButton } from "@/components/glass/CobaltPillButton";
import { KpiGlassRow } from "@/components/dashboard/KpiGlassRow";
import { WeightedDiscountConfigurator } from "@/components/dashboard/WeightedDiscountConfigurator";
import { AiCampaignStudio } from "@/components/dashboard/AiCampaignStudio";
import { MessagingGiftCardStudio } from "@/components/dashboard/MessagingGiftCardStudio";
import { QrStandeeGenerator } from "@/components/dashboard/QrStandeeGenerator";
import { CustomerCrmTable } from "@/components/dashboard/CustomerCrmTable";

type TabId =
  | "overview"
  | "rewards"
  | "messaging"
  | "campaigns"
  | "standee"
  | "customers"
  | "logs"
  | "settings";

export default function OwnerDashboardPage() {
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [analytics, setAnalytics] = useState<any>(null);
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [logs, setLogs] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<TabId>("overview");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Settings form state
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState<string | null>(null);
  const [cashierPin, setCashierPin] = useState("");
  const [waToken, setWaToken] = useState("");

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      const accessToken = data.session?.access_token;
      if (!accessToken) {
        router.replace("/dashboard/login");
        return;
      }
      setToken(accessToken);
      try {
        const [an, st] = await Promise.all([
          apiClient.getAnalytics(accessToken),
          apiClient.getSettings(accessToken),
        ]);
        setAnalytics(an);
        setSettings(st);
      } catch (err: any) {
        setError(err.message || "Unable to load dashboard.");
      } finally {
        setLoading(false);
      }
    });
  }, [router]);

  useEffect(() => {
    if (activeTab === "logs" && token) {
      apiClient
        .getLogs(token)
        .then((res) => setLogs(res.items))
        .catch(() => {});
    }
  }, [activeTab, token]);

  const signOut = async () => {
    await supabase.auth.signOut();
    router.push("/dashboard/login");
  };

  const handleSaveGeneralSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !settings) return;
    setSavingSettings(true);
    setSettingsMsg(null);
    try {
      const payload: Record<string, any> = {
        name: settings.name,
        city: settings.city,
        address: settings.address,
        google_review_url: settings.google_review_url,
        offer_headline: settings.offer_headline,
        offer_subtext: settings.offer_subtext,
        avg_bill_value_inr: settings.avg_bill_value_inr,
        coupon_validity_days: settings.coupon_validity_days,
        whatsapp_phone_id: settings.whatsapp_phone_id,
        whatsapp_waba_id: settings.whatsapp_waba_id,
        is_demo_mode: settings.is_demo_mode,
      };
      if (cashierPin.trim()) payload.cashier_pin = cashierPin.trim();
      if (waToken.trim()) payload.whatsapp_access_token = waToken.trim();
      const updated = await apiClient.updateSettings(payload, token);
      setSettings(updated);
      setCashierPin("");
      setWaToken("");
      setSettingsMsg("Store settings updated successfully.");
    } catch (err: any) {
      setSettingsMsg(err.message || "Update failed.");
    } finally {
      setSavingSettings(false);
    }
  };

  if (loading) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-6xl items-center justify-center px-4">
        <FrostedGlassCard variant="white" className="px-8 py-6 text-sm text-ice-slate">
          Loading Store Owner Portal...
        </FrostedGlassCard>
      </main>
    );
  }

  if (error || !settings || !token) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-lg items-center justify-center px-4">
        <FrostedGlassCard variant="white" className="p-8 text-center">
          <p className="text-sm font-medium text-rose-600">{error || "Store not found."}</p>
          <div className="mt-4 flex justify-center gap-3">
            <Link href="/dashboard/login" className="text-xs font-semibold text-cobalt">
              Switch Account
            </Link>
            <Link href="/" className="text-xs text-ice-slate/65">
              Home
            </Link>
          </div>
        </FrostedGlassCard>
      </main>
    );
  }

  const tabs: { id: TabId; label: string; icon: any }[] = [
    { id: "overview", label: "Overview", icon: BarChart3 },
    { id: "messaging", label: "Messaging & Gift Cards", icon: Gift },
    { id: "rewards", label: "Rewards & Rules", icon: Sliders },
    { id: "campaigns", label: "AI Campaigns", icon: Sparkles },
    { id: "standee", label: "QR Standee", icon: QrCode },
    { id: "customers", label: "Customers", icon: Users },
    { id: "logs", label: "WhatsApp Logs", icon: MessageSquareText },
    { id: "settings", label: "Settings", icon: Settings },
  ];

  return (
    <main className="mx-auto max-w-[1380px] px-4 py-6 sm:px-8">
      {/* Top Glass Header */}
      <div className="ice-glass-white flex flex-wrap items-center justify-between gap-4 rounded-[28px] px-6 py-4 no-print">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-lg font-semibold text-ice-slate">{settings.name}</span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                settings.is_demo_mode
                  ? "bg-amber-100 text-amber-800"
                  : "bg-emerald-100 text-emerald-800"
              }`}
            >
              {settings.is_demo_mode ? "Demo Mode" : "Live Meta API"}
            </span>
          </div>
          <p className="text-xs text-ice-slate/60">
            QR Link: <span className="font-mono text-cobalt">/c/{settings.slug}</span> · Cashier:{" "}
            <Link href={`/redeem/${settings.slug}`} className="font-mono text-cobalt underline">
              /redeem/{settings.slug}
            </Link>
          </p>
        </div>

        <button
          type="button"
          onClick={signOut}
          className="inline-flex items-center gap-1.5 rounded-full border border-ice-slate/15 bg-white px-4 py-2 text-xs font-medium text-ice-slate hover:text-rose-600"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </div>

      {/* Horizontal Tab Bar */}
      <div className="mt-5 flex flex-wrap gap-2 no-print">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium transition ${
                active
                  ? "bg-cobalt text-white shadow-cobalt"
                  : "ice-glass-pill text-ice-slate hover:bg-white/70"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <div className="mt-6">
        {activeTab === "overview" && analytics && (
          <div className="space-y-6">
            <KpiGlassRow kpis={analytics.kpis} />

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <FrostedGlassCard variant="white" className="p-6 lg:col-span-7" hoverLift={false}>
                <h3 className="text-base font-medium text-ice-slate">
                  30-Day Customer Capture Momentum
                </h3>
                <div className="mt-4 flex h-40 items-end gap-1">
                  {analytics.capture_series_30d.map((pt: any) => {
                    const maxVal = Math.max(
                      1,
                      ...analytics.capture_series_30d.map((p: any) => p.captures)
                    );
                    const hPct = Math.max(8, Math.round((pt.captures / maxVal) * 100));
                    return (
                      <div
                        key={pt.date}
                        title={`${pt.date}: ${pt.captures} captures`}
                        className="flex-1 rounded-t-md bg-gradient-to-t from-cobalt to-sky-300 opacity-85 transition hover:opacity-100"
                        style={{ height: `${hPct}%` }}
                      />
                    );
                  })}
                </div>
                <div className="mt-4 flex items-center justify-between text-xs text-ice-slate/60">
                  <span>Safe Rolls: {analytics.discount_distribution.safe_pct}%</span>
                  <span>Jackpot Rolls: {analytics.discount_distribution.jackpot_pct}%</span>
                </div>
              </FrostedGlassCard>

              <FrostedGlassCard variant="white" className="p-6 lg:col-span-5" hoverLift={false}>
                <h3 className="text-base font-medium text-ice-slate">
                  Upcoming 7-Day Birthdays
                </h3>
                <div className="mt-4 space-y-2.5">
                  {analytics.upcoming_birthdays.length === 0 && (
                    <p className="py-6 text-center text-xs text-ice-slate/55">
                      No upcoming customer birthdays in the next 7 days.
                    </p>
                  )}
                  {analytics.upcoming_birthdays.map((b: any) => (
                    <div
                      key={b.id}
                      className="flex items-center justify-between rounded-2xl bg-ice-top/40 px-4 py-2.5 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-ice-slate">{b.name}</p>
                        <p className="font-mono text-[11px] text-ice-slate/60">
                          {b.masked_phone}
                        </p>
                      </div>
                      <span className="rounded-full bg-cobalt/10 px-3 py-1 font-medium text-cobalt">
                        🎂 {b.birth_day}/{b.birth_month}
                      </span>
                    </div>
                  ))}
                </div>
              </FrostedGlassCard>
            </div>
          </div>
        )}

        {activeTab === "messaging" && (
          <MessagingGiftCardStudio
            settings={settings}
            token={token}
            onSettingsUpdated={setSettings}
          />
        )}

        {activeTab === "rewards" && (
          <WeightedDiscountConfigurator
            settings={settings}
            token={token}
            onUpdated={setSettings}
          />
        )}

        {activeTab === "campaigns" && <AiCampaignStudio token={token} />}

        {activeTab === "standee" && <QrStandeeGenerator settings={settings} />}

        {activeTab === "customers" && <CustomerCrmTable token={token} />}

        {activeTab === "logs" && (
          <FrostedGlassCard variant="white" className="p-6" hoverLift={false}>
            <h3 className="text-lg font-medium text-ice-slate">WhatsApp Delivery &amp; Cost Logs</h3>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-ice-slate/10 text-ice-slate/55">
                    <th className="py-2 pr-4">Customer</th>
                    <th className="py-2 pr-4">Template</th>
                    <th className="py-2 pr-4">Trigger</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2 pr-4">Cost</th>
                    <th className="py-2">Sent At</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-ice-slate/55">
                        No WhatsApp messages logged yet.
                      </td>
                    </tr>
                  )}
                  {logs.map((l) => (
                    <tr key={l.id} className="border-b border-ice-slate/5">
                      <td className="py-3 pr-4">
                        <p className="font-medium text-ice-slate">{l.customer_name}</p>
                        <p className="font-mono text-[10px] text-ice-slate/55">
                          {l.masked_phone}
                        </p>
                      </td>
                      <td className="py-3 pr-4 font-mono text-[11px]">{l.template_name}</td>
                      <td className="py-3 pr-4 capitalize">{l.trigger_type.replace("_", " ")}</td>
                      <td className="py-3 pr-4">
                        <span className="rounded-full bg-cobalt/10 px-2.5 py-0.5 text-[11px] font-medium text-cobalt">
                          {l.status}
                        </span>
                      </td>
                      <td className="py-3 pr-4 font-mono">₹{Number(l.estimated_cost_inr).toFixed(2)}</td>
                      <td className="py-3 text-ice-slate/60">
                        {new Date(l.sent_at).toLocaleString("en-IN")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </FrostedGlassCard>
        )}

        {activeTab === "settings" && (
          <FrostedGlassCard variant="white" className="p-6 sm:p-8" hoverLift={false}>
            <h3 className="text-lg font-medium text-ice-slate">
              Branding, Cashier PIN &amp; Meta Cloud API Credentials
            </h3>
            <form
              onSubmit={handleSaveGeneralSettings}
              className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2"
            >
              <div>
                <label className="text-xs font-medium text-ice-slate">Store Name</label>
                <input
                  value={settings.name}
                  onChange={(e) => setSettings({ ...settings, name: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-ice-slate/15 bg-white px-3.5 py-2.5 text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-ice-slate">City</label>
                <input
                  value={settings.city || ""}
                  onChange={(e) => setSettings({ ...settings, city: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-ice-slate/15 bg-white px-3.5 py-2.5 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs font-medium text-ice-slate">Offer Headline</label>
                <input
                  value={settings.offer_headline}
                  onChange={(e) => setSettings({ ...settings, offer_headline: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-ice-slate/15 bg-white px-3.5 py-2.5 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs font-medium text-ice-slate">Google Review URL</label>
                <input
                  value={settings.google_review_url || ""}
                  onChange={(e) =>
                    setSettings({ ...settings, google_review_url: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-ice-slate/15 bg-white px-3.5 py-2.5 text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-ice-slate">
                  Update Cashier PIN (4–6 digits)
                </label>
                <input
                  type="password"
                  value={cashierPin}
                  onChange={(e) => setCashierPin(e.target.value)}
                  placeholder="Leave blank to keep current PIN"
                  className="mt-1 w-full rounded-xl border border-ice-slate/15 bg-white px-3.5 py-2.5 text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-ice-slate">Avg Bill Value (INR)</label>
                <input
                  type="number"
                  value={settings.avg_bill_value_inr}
                  onChange={(e) =>
                    setSettings({ ...settings, avg_bill_value_inr: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-xl border border-ice-slate/15 bg-white px-3.5 py-2.5 text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-ice-slate">
                  Meta WhatsApp Phone Number ID
                </label>
                <input
                  value={settings.whatsapp_phone_id || ""}
                  onChange={(e) =>
                    setSettings({ ...settings, whatsapp_phone_id: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-ice-slate/15 bg-white px-3.5 py-2.5 text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-ice-slate">
                  Meta Permanent Access Token {settings.has_whatsapp_token ? "(Saved ✓)" : ""}
                </label>
                <input
                  type="password"
                  value={waToken}
                  onChange={(e) => setWaToken(e.target.value)}
                  placeholder="EAAG..."
                  className="mt-1 w-full rounded-xl border border-ice-slate/15 bg-white px-3.5 py-2.5 text-xs"
                />
              </div>

              <div className="sm:col-span-2 flex items-center justify-between pt-2">
                <label className="flex items-center gap-2 text-xs font-medium text-ice-slate">
                  <input
                    type="checkbox"
                    checked={settings.is_demo_mode}
                    onChange={(e) =>
                      setSettings({ ...settings, is_demo_mode: e.target.checked })
                    }
                    className="h-4 w-4 accent-cobalt"
                  />
                  Demo Simulation Mode (zero Meta spend for sales walk-ins)
                </label>
                <CobaltPillButton type="submit" disabled={savingSettings}>
                  {savingSettings ? "Saving..." : "Save Settings"}
                </CobaltPillButton>
              </div>
            </form>
            {settingsMsg && (
              <p className="mt-4 text-xs font-medium text-cobalt">{settingsMsg}</p>
            )}
          </FrostedGlassCard>
        )}
      </div>
    </main>
  );
}
