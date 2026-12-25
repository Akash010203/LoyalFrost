"use client";
import { ReactNode, Suspense, useCallback, useEffect, useState } from "react";
import { useAuth, UserButton, SignIn } from "@clerk/nextjs";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { QrCodeCanvas } from "@/components/QrCodeCanvas";
import {
  adminDemoAuth,
  createAdminStore,
  getAdminOverview,
  listAdminStores,
  updateAdminStore,
} from "@/lib/apiClient";
import { isClerkConfigured } from "@/lib/clerkConfig";

const ShopMapPicker = dynamic(() => import("@/components/ShopMapPicker").then((m) => m.ShopMapPicker), { ssr: false });

export default function SuperAdminPage() {
  if (!isClerkConfigured()) {
    return <SuperAdminDemoGate />;
  }
  return <SuperAdminWithClerk />;
}

function SuperAdminWithClerk() {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const stableGetToken = useCallback(() => getToken(), [getToken]);

  if (!isLoaded) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F8FB] text-sm text-[#475569]">
        Loading Clerk session...
      </div>
    );
  }

  if (!isSignedIn) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F6F8FB] px-4 py-8">
        <Suspense fallback={<div className="text-xs text-[#475569]">Loading sign-in...</div>}>
          <SignIn routing="hash" fallbackRedirectUrl="/admin" />
        </Suspense>
      </div>
    );
  }

  return (
    <SuperAdminView
      getAuthToken={stableGetToken}
      badgeLabel="Super Admin"
      authControl={<UserButton />}
    />
  );
}

function SuperAdminDemoGate() {
  const [demoToken, setDemoToken] = useState<string | null>(null);
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const saved = sessionStorage.getItem("lf_demo_admin_token");
    if (saved) setDemoToken(saved);
  }, []);

  const unlockWithPin = async (pinValue: string) => {
    if (pinValue.length !== 4) return;
    setLoading(true);
    setError(null);
    try {
      const res = await adminDemoAuth(pinValue);
      sessionStorage.setItem("lf_demo_admin_token", res.access_token);
      setDemoToken(res.access_token);
    } catch (err: any) {
      setError(err.message || "Incorrect 4-digit Admin Demo PIN.");
      setPin("");
    } finally {
      setLoading(false);
    }
  };

  const handlePinDigit = (digit: string) => {
    setError(null);
    const next = (pin + digit).slice(0, 4);
    setPin(next);
    if (next.length === 4) {
      unlockWithPin(next);
    }
  };

  const getDemoToken = useCallback(async () => demoToken, [demoToken]);

  if (!demoToken) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F6F8FB] px-4 py-8">
        <Link href="/" className="mb-6">
          <Image src="/assets/loyalfrost-logo-full.png" alt="LoyalFrost" width={160} height={36} className="h-8 w-auto" />
        </Link>
        <div className="w-full max-w-sm lf-card-elevated rounded-3xl p-6 text-center space-y-4">
          <div>
            <span className="inline-block rounded-full bg-[#0F172A] px-3 py-1 text-[11px] font-semibold text-white">
              Super Admin Demo Mode (Clerk Pending)
            </span>
            <h1 className="mt-2 text-xl font-bold text-[#0F172A]">Agency Admin 4-Digit PIN</h1>
            <p className="mt-1 text-xs text-[#475569]">
              Demo 4-Digit Admin PIN: <code className="rounded bg-[#EFF6FF] px-1.5 py-0.5 font-mono font-bold text-[#0B63F6]">1234</code>
            </p>
          </div>
          {error && <p className="rounded-lg bg-rose-50 p-2 text-xs font-medium text-rose-700">{error}</p>}
          <div className="flex justify-center gap-3 py-1">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className={`h-3.5 w-3.5 rounded-full border-2 ${
                  pin.length > i ? "border-[#0B63F6] bg-[#0B63F6]" : "border-slate-300 bg-white"
                }`}
              />
            ))}
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            {["1","2","3","4","5","6","7","8","9","clr","0","del"].map((k, idx) =>
              k === "clr" ? (
                <button key={idx} type="button" onClick={() => setPin("")} className="h-14 rounded-xl border border-[#E2E8F0] bg-[#F6F8FB] text-xs font-semibold text-[#475569]">Clear</button>
              ) : k === "del" ? (
                <button key={idx} type="button" onClick={() => setPin((p) => p.slice(0, -1))} className="h-14 rounded-xl border border-[#E2E8F0] bg-[#F6F8FB] text-sm font-semibold">⌫</button>
              ) : (
                <button key={idx} type="button" onClick={() => handlePinDigit(k)} className="h-14 rounded-xl border border-[#E2E8F0] bg-white text-lg font-semibold hover:border-[#0B63F6]">{k}</button>
              )
            )}
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() => unlockWithPin("1234")}
            className="h-11 w-full rounded-xl bg-[#0F172A] text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {loading ? "Unlocking..." : "Quick Unlock with Demo PIN (1234)"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <SuperAdminView
      getAuthToken={getDemoToken}
      badgeLabel="Super Admin Demo (PIN: 1234)"
      authControl={
        <button
          type="button"
          onClick={() => {
            sessionStorage.removeItem("lf_demo_admin_token");
            setDemoToken(null);
            setPin("");
          }}
          className="rounded-lg border border-[#E2E8F0] bg-[#F6F8FB] px-3 py-1.5 text-xs font-semibold text-[#0F172A]"
        >
          Lock Demo
        </button>
      }
    />
  );
}

function SuperAdminView({
  getAuthToken,
  badgeLabel,
  authControl,
}: {
  getAuthToken: () => Promise<string | null>;
  badgeLabel: string;
  authControl: ReactNode;
}) {
  const [overview, setOverview] = useState<any>(null);
  const [stores, setStores] = useState<any[]>([]);
  const [openForm, setOpenForm] = useState(false);
  const [qrModalStore, setQrModalStore] = useState<any>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [btype, setBtype] = useState("cafe");
  const [customType, setCustomType] = useState("");
  const [days, setDays] = useState(30);
  const [city, setCity] = useState("Bhopal");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [ownerPhone, setOwnerPhone] = useState("");
  const [waSender, setWaSender] = useState("");
  const [waPhoneId, setWaPhoneId] = useState("");
  const [captureMode, setCaptureMode] = useState<"qr_scan" | "cashier_manual">("qr_scan");
  const [giftRewardMode, setGiftRewardMode] = useState<"better_luck_next_visit" | "weighted_custom" | "standard_current">("weighted_custom");
  const [nextVisitPct, setNextVisitPct] = useState(8);
  const [subEnd, setSubEnd] = useState("2027-01-24");
  const [lat, setLat] = useState(23.2599);
  const [lng, setLng] = useState(77.4126);

  useEffect(() => {
    (async () => {
      const token = await getAuthToken();
      if (!token) return;
      try {
        const [ov, list] = await Promise.all([getAdminOverview(token), listAdminStores(token)]);
        setOverview(ov);
        setStores(list.items || []);
      } catch (e: any) {
        setToast(e.message || "Admin access requires super-admin Clerk email.");
      }
    })();
  }, [getAuthToken]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = await getAuthToken();
    if (!token) return;
    try {
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "new-shop";
      const created = await createAdminStore(token, {
        name,
        slug,
        business_type: btype === "custom" ? "other" : btype,
        custom_business_type: btype === "custom" ? customType : null,
        reminder_days: days,
        city,
        lat,
        lng,
        owner_email: ownerEmail,
        owner_phone_e164: ownerPhone || null,
        whatsapp_sender_phone: waSender || null,
        whatsapp_phone_number_id: waPhoneId || null,
        capture_mode: captureMode,
        gift_reward_mode: giftRewardMode,
        next_visit_reward_percent: nextVisitPct,
        subscription_end_date: subEnd || null,
      });
      setStores((prev) => [created, ...prev]);
      setOpenForm(false);
      setName("");
      setOwnerEmail("");
      setOwnerPhone("");
      setToast(`Created ${created.name} with unique QR & ${captureMode} mode.`);
    } catch (err: any) {
      setToast(err.message || "Could not create shop.");
    }
  };

  const toggleMode = async (s: any) => {
    const token = await getAuthToken();
    if (!token) return;
    const next = s.capture_mode === "qr_scan" ? "cashier_manual" : "qr_scan";
    await updateAdminStore(token, s.id, { capture_mode: next });
    setStores(stores.map((x) => (x.id === s.id ? { ...x, capture_mode: next } : x)));
    setToast(`${s.name} switched to ${next === "qr_scan" ? "QR Scan ONLY" : "Cashier Manual ONLY"}.`);
  };

  const changeGiftMode = async (
    s: any,
    nextMode: "better_luck_next_visit" | "weighted_custom" | "standard_current"
  ) => {
    const token = await getAuthToken();
    if (!token) return;
    await updateAdminStore(token, s.id, { gift_reward_mode: nextMode });
    setStores(stores.map((x) => (x.id === s.id ? { ...x, gift_reward_mode: nextMode } : x)));
    const labels: Record<string, string> = {
      better_luck_next_visit: "Option 1: Better Luck + Next-Visit Pass",
      weighted_custom: "Option 2: 95/5 Mandatory + Custom Outcomes",
      standard_current: "Option 3: Standard 95/5 Instant Rewards",
    };
    setToast(`${s.name} gift mode set to ${labels[nextMode]}.`);
  };

  const toggleActive = async (s: any) => {
    const token = await getAuthToken();
    if (!token) return;
    const next = !s.is_active;
    await updateAdminStore(token, s.id, { is_active: next });
    setStores(stores.map((x) => (x.id === s.id ? { ...x, is_active: next } : x)));
    setToast(`${s.name} is now ${next ? "ACTIVE" : "PAUSED"}.`);
  };

  const toggleDemo = async (s: any) => {
    const token = await getAuthToken();
    if (!token) return;
    const next = !s.is_demo_mode;
    await updateAdminStore(token, s.id, { is_demo_mode: next });
    setStores(stores.map((x) => (x.id === s.id ? { ...x, is_demo_mode: next } : x)));
    setToast(`${s.name} switched to ${next ? "Demo Mode" : "Live Meta WhatsApp"}.`);
  };

  const updateSubDate = async (s: any, nextDate: string) => {
    const token = await getAuthToken();
    if (!token) return;
    await updateAdminStore(token, s.id, { subscription_end_date: nextDate });
    setStores(stores.map((x) => (x.id === s.id ? { ...x, subscription_end_date: nextDate } : x)));
    setToast(`Updated ${s.name} subscription end date to ${nextDate}.`);
  };

  const origin = typeof window !== "undefined" ? window.location.origin : "https://app.loyalfrost.in";

  return (
    <div className="min-h-screen bg-[#F6F8FB] pb-16">
      <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/">
            <Image src="/assets/loyalfrost-logo-full.png" alt="LoyalFrost" width={140} height={32} className="h-7 w-auto" />
          </Link>
          <div className="flex items-center gap-3">
            <span className="rounded-full bg-[#0F172A] px-3 py-1 text-[11px] font-semibold text-white">{badgeLabel}</span>
            {authControl}
          </div>
        </div>
      </header>

      {qrModalStore && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-[#E2E8F0] bg-white p-6 text-center space-y-3 shadow-2xl">
            <h3 className="text-base font-bold text-[#0F172A]">{qrModalStore.name} — Unique QR</h3>
            <QrCodeCanvas
              value={`${origin}/c/${qrModalStore.slug}?qr=${qrModalStore.unique_qr_token || ""}`}
              downloadName={`${qrModalStore.slug}-unique-qr`}
            />
            <p className="font-mono text-[11px] text-[#64748B] break-all">
              {`${origin}/c/${qrModalStore.slug}?qr=${qrModalStore.unique_qr_token || ""}`}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(`${origin}/c/${qrModalStore.slug}?qr=${qrModalStore.unique_qr_token || ""}`);
                  setToast("Unique QR link copied!");
                }}
                className="h-10 flex-1 rounded-xl border border-[#E2E8F0] text-xs font-semibold"
              >
                Copy Link
              </button>
              <button type="button" onClick={() => setQrModalStore(null)} className="h-10 flex-1 rounded-xl bg-[#0F172A] text-xs font-semibold text-white">Close</button>
            </div>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6">
        {toast && <div className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-3 text-xs font-semibold text-[#0B63F6]">{toast}</div>}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#0F172A]">Agency Super-Admin</h1>
            <p className="text-xs text-[#475569]">Onboard shops, assign unique QR &amp; WhatsApp sender, toggle mutually exclusive capture modes, kill-switches, and subscriptions.</p>
          </div>
          <button type="button" onClick={() => setOpenForm(!openForm)} className="rounded-xl bg-[#0B63F6] px-4 py-2.5 text-xs font-semibold text-white">
            {openForm ? "Close Form" : "+ Onboard Shop"}
          </button>
        </div>

        {openForm && (
          <form onSubmit={handleCreate} className="lf-card rounded-2xl p-5 space-y-4 text-xs">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Shop Name" className="h-11 rounded-xl border border-[#E2E8F0] px-3.5 text-sm" />
              <select value={btype} onChange={(e) => setBtype(e.target.value)} className="h-11 rounded-xl border border-[#E2E8F0] px-3 text-sm">
                <option value="cafe">Cafe</option>
                <option value="restaurant">Restaurant</option>
                <option value="salon">Salon</option>
                <option value="optical">Optical</option>
                <option value="mobile_shop">Mobile Shop</option>
                <option value="gym">Gym</option>
                <option value="bakery">Bakery</option>
                <option value="clinic">Clinic</option>
                <option value="boutique">Boutique</option>
                <option value="custom">Other (Type Manually)</option>
              </select>
              <input type="number" min={1} max={365} required value={days} onChange={(e) => setDays(Number(e.target.value))} placeholder="Comeback Days (1-365)" className="h-11 rounded-xl border border-[#E2E8F0] px-3.5 text-sm" />
              <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="City" className="h-11 rounded-xl border border-[#E2E8F0] px-3.5 text-sm" />
            </div>
            {btype === "custom" && (
              <input required value={customType} onChange={(e) => setCustomType(e.target.value)} placeholder="Type custom shop category (e.g., Pet Store)" className="h-11 w-full max-w-md rounded-xl border border-[#BFDBFE] bg-[#EFF6FF]/40 px-3.5 text-sm" />
            )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <input type="email" required value={ownerEmail} onChange={(e) => setOwnerEmail(e.target.value)} placeholder="Owner Email (Clerk 1-Email)" className="h-11 rounded-xl border border-[#E2E8F0] px-3.5 text-sm" />
              <input value={ownerPhone} onChange={(e) => setOwnerPhone(e.target.value)} placeholder="Owner WhatsApp (+91...)" className="h-11 rounded-xl border border-[#E2E8F0] px-3.5 text-sm" />
              <input value={waSender} onChange={(e) => setWaSender(e.target.value)} placeholder="Shop WA Sender (+91...)" className="h-11 rounded-xl border border-[#E2E8F0] px-3.5 text-sm" />
              <select value={captureMode} onChange={(e) => setCaptureMode(e.target.value as any)} className="h-11 rounded-xl border border-[#E2E8F0] px-3 text-sm">
                <option value="qr_scan">System 1: Scanner (QR + Rewards &amp; Gift Cards)</option>
                <option value="cashier_manual">System 2: Cashier Manual (No Gift Card)</option>
              </select>
              <input type="date" value={subEnd} onChange={(e) => setSubEnd(e.target.value)} className="h-11 rounded-xl border border-[#E2E8F0] px-3 text-sm" />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <select value={giftRewardMode} onChange={(e) => setGiftRewardMode(e.target.value as any)} className="h-11 rounded-xl border border-[#E2E8F0] px-3 text-sm">
                <option value="better_luck_next_visit">Gift Option 1: Better Luck + Next Time You Can Have It</option>
                <option value="weighted_custom">Gift Option 2: 95/5 Mandatory + Owner Custom Outcomes</option>
                <option value="standard_current">Gift Option 3: Standard 95/5 Instant Discounts &amp; Gift Cards</option>
              </select>
              {giftRewardMode === "better_luck_next_visit" && (
                <input type="number" min={1} max={50} value={nextVisitPct} onChange={(e) => setNextVisitPct(Number(e.target.value))} placeholder="Next-Visit Reward % (e.g. 8)" className="h-11 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF]/40 px-3.5 text-sm" />
              )}
              <input value={waPhoneId} onChange={(e) => setWaPhoneId(e.target.value)} placeholder="Optional Meta Phone Number ID" className="h-11 rounded-xl border border-[#E2E8F0] px-3.5 text-sm" />
            </div>
            <ShopMapPicker lat={lat} lng={lng} onChange={(la, ln, c) => { setLat(la); setLng(ln); if (c) setCity(c); }} />
            <button type="submit" className="h-11 rounded-xl bg-[#0F172A] px-6 font-semibold text-white">Create Shop</button>
          </form>
        )}

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="lf-card rounded-2xl p-5"><p className="text-xs text-[#475569]">Active Shops</p><p className="mt-2 text-3xl font-bold">{overview?.active_stores ?? stores.length}</p></div>
          <div className="lf-card rounded-2xl p-5"><p className="text-xs text-[#475569]">Total Customers</p><p className="mt-2 text-3xl font-bold">{overview?.total_customers ?? 0}</p></div>
          <div className="lf-card rounded-2xl p-5"><p className="text-xs text-[#475569]">Monthly Sends</p><p className="mt-2 text-3xl font-bold">{overview?.monthly_messages_sent ?? 0}</p></div>
          <div className="lf-card rounded-2xl p-5"><p className="text-xs text-[#475569]">Est. Agency MRR</p><p className="mt-2 text-3xl font-bold text-[#0B63F6]">₹{(overview?.estimated_agency_mrr_inr ?? 0).toLocaleString("en-IN")}</p></div>
        </div>

        <div className="lf-card rounded-2xl p-5">
          <h2 className="text-base font-bold">Client Shops</h2>
          <div className="mt-4 space-y-2.5">
            {stores.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F6F8FB] p-4 text-xs">
                <div className="space-y-1">
                  <p className="font-bold text-[#0F172A]">
                    {s.name} <span className="font-mono text-[11px] text-[#64748B]">/{s.slug}</span>
                    {s.is_trial_demo && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] text-amber-800">1-Day Trial</span>}
                  </p>
                  <p className="text-[#475569]">
                    {s.custom_business_type || s.business_type} · {s.reminder_days || 30}d cycle · {s.customer_count ?? 0} customers
                  </p>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#64748B]">
                    <span>Owner: {s.owner_email || "—"}</span>
                    <span>· Sub End:</span>
                    <input
                      type="date"
                      value={s.subscription_end_date || ""}
                      onChange={(e) => updateSubDate(s, e.target.value)}
                      className="rounded border border-[#E2E8F0] bg-white px-1.5 py-0.5 text-[11px]"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => toggleActive(s)} className={`rounded-lg px-3 py-1.5 font-semibold ${s.is_active ? "bg-emerald-600 text-white" : "bg-rose-600 text-white"}`}>
                    {s.is_active ? "Active" : "Paused"}
                  </button>
                  <button type="button" onClick={() => toggleDemo(s)} className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 font-semibold">
                    {s.is_demo_mode ? "Demo" : "Live WA"}
                  </button>
                  <button type="button" onClick={() => toggleMode(s)} className="rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1.5 font-semibold text-[#0B63F6]">
                    {s.capture_mode === "cashier_manual" ? "System: Cashier Manual (No Gift Card)" : "System: Scanner (QR + Gift Cards)"}
                  </button>
                  <select
                    value={s.gift_reward_mode || "weighted_custom"}
                    onChange={(e) => changeGiftMode(s, e.target.value as any)}
                    className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 font-semibold text-amber-900"
                    title="Select 1 of 3 Gift Card / Reward Modes for this shop"
                  >
                    <option value="better_luck_next_visit">Gift 1: Better Luck + Next Visit</option>
                    <option value="weighted_custom">Gift 2: 95/5 + Custom Odds</option>
                    <option value="standard_current">Gift 3: Standard 95/5 Instant</option>
                  </select>
                  <button type="button" onClick={() => setQrModalStore(s)} className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 font-semibold">
                    Share QR
                  </button>
                  <Link href={`/c/${s.slug}?qr=${s.unique_qr_token || ""}`} className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 font-semibold">Open QR</Link>
                  <Link href={`/redeem/${s.slug}`} className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 font-semibold">Cashier</Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
