"use client";
import { useEffect, useState } from "react";
import { useAuth, UserButton } from "@clerk/nextjs";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { QrCodeCanvas } from "@/components/QrCodeCanvas";
import { createAdminStore, getAdminOverview, listAdminStores, updateAdminStore } from "@/lib/apiClient";

import { ClerkSetupNotice } from "@/components/ClerkSetupNotice";
import { isClerkConfigured } from "@/lib/clerkConfig";

const ShopMapPicker = dynamic(() => import("@/components/ShopMapPicker").then((m) => m.ShopMapPicker), { ssr: false });

export default function SuperAdminPage() {
  if (!isClerkConfigured()) {
    return <ClerkSetupNotice title="Agency Super-Admin (Clerk)" />;
  }
  return <SuperAdminWithClerk />;
}

function SuperAdminWithClerk() {
  const { getToken } = useAuth();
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
  const [subEnd, setSubEnd] = useState("2027-01-24");
  const [lat, setLat] = useState(23.2599);
  const [lng, setLng] = useState(77.4126);

  useEffect(() => {
    (async () => {
      const token = await getToken();
      if (!token) return;
      try {
        const [ov, list] = await Promise.all([getAdminOverview(token), listAdminStores(token)]);
        setOverview(ov);
        setStores(list.items || []);
      } catch (e: any) {
        setToast(e.message || "Admin access requires super-admin Clerk email.");
      }
    })();
  }, [getToken]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = await getToken();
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
    const token = await getToken();
    if (!token) return;
    const next = s.capture_mode === "qr_scan" ? "cashier_manual" : "qr_scan";
    await updateAdminStore(token, s.id, { capture_mode: next });
    setStores(stores.map((x) => (x.id === s.id ? { ...x, capture_mode: next } : x)));
    setToast(`${s.name} switched to ${next === "qr_scan" ? "QR Scan ONLY" : "Cashier Manual ONLY"}.`);
  };

  const toggleActive = async (s: any) => {
    const token = await getToken();
    if (!token) return;
    const next = !s.is_active;
    await updateAdminStore(token, s.id, { is_active: next });
    setStores(stores.map((x) => (x.id === s.id ? { ...x, is_active: next } : x)));
    setToast(`${s.name} is now ${next ? "ACTIVE" : "PAUSED"}.`);
  };

  const toggleDemo = async (s: any) => {
    const token = await getToken();
    if (!token) return;
    const next = !s.is_demo_mode;
    await updateAdminStore(token, s.id, { is_demo_mode: next });
    setStores(stores.map((x) => (x.id === s.id ? { ...x, is_demo_mode: next } : x)));
    setToast(`${s.name} switched to ${next ? "Demo Mode" : "Live Meta WhatsApp"}.`);
  };

  const updateSubDate = async (s: any, nextDate: string) => {
    const token = await getToken();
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
            <span className="rounded-full bg-[#0F172A] px-3 py-1 text-[11px] font-semibold text-white">Super Admin</span>
            <UserButton />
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
                <option value="qr_scan">QR Scan ONLY</option>
                <option value="cashier_manual">Cashier Manual ONLY</option>
              </select>
              <input type="date" value={subEnd} onChange={(e) => setSubEnd(e.target.value)} className="h-11 rounded-xl border border-[#E2E8F0] px-3 text-sm" />
            </div>
            <input value={waPhoneId} onChange={(e) => setWaPhoneId(e.target.value)} placeholder="Optional Meta Phone Number ID" className="h-11 w-full max-w-md rounded-xl border border-[#E2E8F0] px-3.5 text-sm" />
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
                    {s.capture_mode === "cashier_manual" ? "Mode: Cashier" : "Mode: QR"}
                  </button>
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
