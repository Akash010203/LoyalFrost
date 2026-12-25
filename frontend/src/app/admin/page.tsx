"use client";
import { ReactNode, Suspense, useCallback, useEffect, useState } from "react";
import { useAuth, useUser, UserButton, SignIn } from "@clerk/nextjs";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { QrCodeCanvas } from "@/components/QrCodeCanvas";
import { ClerkSetupNotice } from "@/components/ClerkSetupNotice";
import {
  createAdminStore,
  deleteAdminStore,
  getAdminOverview,
  listAdminStores,
  sendAdminOwnerInvite,
  updateAdminStore,
} from "@/lib/apiClient";
import { isClerkConfigured, isSuperAdminEmail } from "@/lib/clerkConfig";

const ShopMapPicker = dynamic(() => import("@/components/ShopMapPicker").then((m) => m.ShopMapPicker), { ssr: false });

export default function SuperAdminPage() {
  if (!isClerkConfigured()) {
    return <ClerkSetupNotice title="Super Admin sign-in must be configured" />;
  }
  return <SuperAdminWithClerk />;
}

function SuperAdminWithClerk() {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const { isLoaded: userLoaded, user } = useUser();
  const stableGetToken = useCallback(() => getToken(), [getToken]);

  if (!isLoaded || !userLoaded) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F8FB] text-sm text-[#475569]">
        Loading...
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

  const userEmail = (user?.primaryEmailAddress?.emailAddress || "").trim().toLowerCase();
  const isAllowedAdmin = isSuperAdminEmail(userEmail);

  if (!isAllowedAdmin) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F6F8FB] px-4 py-8">
        <div className="w-full max-w-md lf-card-elevated rounded-3xl p-6 text-center space-y-4">
          <h1 className="text-3xl font-bold text-[#0F172A]">404</h1>
          <p className="text-sm font-semibold text-[#475569]">Page Not Found</p>
          <div className="flex gap-2 pt-2">
            <Link href="/dashboard" className="flex-1 inline-flex h-11 items-center justify-center rounded-xl bg-[#0B63F6] text-xs font-semibold text-white hover:bg-[#0952CC]">
              Go to Owner Portal
            </Link>
            <Link href="/" className="flex-1 inline-flex h-11 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold text-[#0F172A]">
              Home
            </Link>
          </div>
        </div>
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
  const [drafts, setDrafts] = useState<Record<string, Record<string, any>>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [openForm, setOpenForm] = useState(false);
  const [qrModalStore, setQrModalStore] = useState<any>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [btype, setBtype] = useState("cafe");
  const [customType, setCustomType] = useState("");
  const [days, setDays] = useState(30);
  const [city, setCity] = useState("Bhopal");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [cashierPin, setCashierPin] = useState("1234");
  const [sendClerkInvite, setSendClerkInvite] = useState(true);
  const [ownerPhone, setOwnerPhone] = useState("");
  const [waSender, setWaSender] = useState("");
  const [waPhoneId, setWaPhoneId] = useState("");
  const [googleReviewUrl, setGoogleReviewUrl] = useState("");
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
        cashier_pin: cashierPin || "1234",
        send_clerk_invite: sendClerkInvite,
        owner_phone_e164: ownerPhone || null,
        whatsapp_sender_phone: waSender || null,
        whatsapp_phone_number_id: waPhoneId || null,
        google_review_url: googleReviewUrl.trim() || null,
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
      setToast(
        created.owner_invite_detail || `Created ${created.name} with unique QR & ${captureMode} mode.`
      );
    } catch (err: any) {
      setToast(err.message || "Could not create shop.");
    }
  };

  const stageStoreChange = (s: any, patch: Record<string, any>) => {
    setDrafts((prev) => {
      const merged = { ...(prev[s.id] || {}), ...patch };
      const cleaned: Record<string, any> = {};
      for (const [k, v] of Object.entries(merged)) {
        if ((s[k] ?? "") !== (v ?? "")) {
          cleaned[k] = v;
        }
      }
      if (Object.keys(cleaned).length === 0) {
        const next = { ...prev };
        delete next[s.id];
        return next;
      }
      return { ...prev, [s.id]: cleaned };
    });
  };

  const handleSaveStore = async (s: any) => {
    const pending = drafts[s.id];
    if (!pending || Object.keys(pending).length === 0) return;
    const token = await getAuthToken();
    if (!token) return;
    setSavingId(s.id);
    try {
      const updated = await updateAdminStore(token, s.id, pending);
      setStores((prev) => prev.map((x) => (x.id === s.id ? { ...x, ...updated } : x)));
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[s.id];
        return next;
      });
      setToast(`Saved changes for ${s.name}.`);
    } catch (err: any) {
      setToast(err.message || "Could not save changes.");
    } finally {
      setSavingId(null);
    }
  };

  const handleUndoStore = (s: any) => {
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[s.id];
      return next;
    });
    setToast(`Undid unsaved changes for ${s.name}.`);
  };

  const toggleMode = (s: any) => {
    const current = drafts[s.id]?.capture_mode ?? s.capture_mode;
    const next = current === "qr_scan" ? "cashier_manual" : "qr_scan";
    stageStoreChange(s, { capture_mode: next });
  };

  const changeGiftMode = (
    s: any,
    nextMode: "better_luck_next_visit" | "weighted_custom" | "standard_current"
  ) => {
    stageStoreChange(s, { gift_reward_mode: nextMode });
  };

  const toggleActive = (s: any) => {
    const current = drafts[s.id]?.is_active ?? s.is_active;
    stageStoreChange(s, { is_active: !current });
  };

  const toggleDemo = (s: any) => {
    const current = drafts[s.id]?.is_demo_mode ?? s.is_demo_mode;
    stageStoreChange(s, { is_demo_mode: !current });
  };

  const updateSubDate = (s: any, nextDate: string) => {
    stageStoreChange(s, { subscription_end_date: nextDate });
  };

  const handleSendInvite = async (s: any) => {
    const token = await getAuthToken();
    if (!token) return;
    try {
      const res = await sendAdminOwnerInvite(token, s.id);
      setToast(res.detail);
    } catch (err: any) {
      setToast(err.message || "Could not send owner invite.");
    }
  };

  const handleDeleteStore = async (s: any) => {
    if (typeof window !== "undefined" && !window.confirm(`Delete "${s.name}" (/${s.slug}) permanently?`)) {
      return;
    }
    const token = await getAuthToken();
    if (!token) return;
    try {
      await deleteAdminStore(token, s.id);
      setStores((prev) => prev.filter((x) => x.id !== s.id));
      setToast(`Deleted ${s.name}.`);
    } catch (err: any) {
      setToast(err.message || "Could not delete shop.");
    }
  };

  const origin = typeof window !== "undefined" ? window.location.origin : "https://app.loyalfrost.in";

  return (
    <div className="min-h-screen bg-[#F6F8FB] pb-16">
      <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/">
            <Image src="/assets/loyalfrost-logo-full.png" alt="LoyalFrost" width={140} height={32} className="h-7 w-auto" />
          </Link>
          <nav className="hidden md:flex items-center gap-1 rounded-lg bg-[#F6F8FB] p-1 border border-[#E2E8F0] text-xs font-medium text-[#475569]">
            <Link href="/" className="rounded-md px-3 py-1.5 hover:text-[#0F172A]">Home</Link>
            <Link href="/admin" className="rounded-md bg-white px-3 py-1.5 font-semibold text-[#0F172A] shadow-sm">Agency Admin</Link>
            <Link href="/dashboard" className="rounded-md px-3 py-1.5 hover:text-[#0F172A]">Owner Portal</Link>
            <Link href="/redeem" className="rounded-md px-3 py-1.5 hover:text-[#0F172A]">Cashier</Link>
          </nav>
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
              <input value={googleReviewUrl} onChange={(e) => setGoogleReviewUrl(e.target.value)} placeholder="Google Review Link (optional)" className="h-11 rounded-xl border border-[#E2E8F0] px-3.5 text-sm sm:col-span-2 lg:col-span-3" />
            </div>
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF]/40 p-3 sm:grid-cols-3 items-center">
              <div>
                <label className="block text-[11px] font-semibold text-[#0F172A]">Initial Cashier PIN (4–6 digits)</label>
                <input
                  required
                  minLength={4}
                  maxLength={6}
                  pattern="[0-9]{4,6}"
                  inputMode="numeric"
                  value={cashierPin}
                  onChange={(e) => setCashierPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="1234"
                  className="mt-1 h-10 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 font-mono text-sm font-bold tracking-widest"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold text-[#0F172A] cursor-pointer sm:col-span-2">
                <input
                  type="checkbox"
                  checked={sendClerkInvite}
                  onChange={(e) => setSendClerkInvite(e.target.checked)}
                />
                <span>
                  Auto-send Clerk Onboarding Invite to Owner Email (locks 1 email = 1 shop; cashier logs in at <code className="font-mono text-[#0B63F6]">/redeem</code> with Owner Email + PIN)
                </span>
              </label>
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
            {stores.map((s) => {
              const draft = drafts[s.id];
              const view = draft ? { ...s, ...draft } : s;
              const isDirty = Boolean(draft && Object.keys(draft).length > 0);
              return (
              <div
                key={s.id}
                className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 text-xs transition ${
                  isDirty ? "border-[#0B63F6] bg-[#EFF6FF]/40" : "border-[#E2E8F0] bg-[#F6F8FB]"
                }`}
              >
                <div className="space-y-1">
                  <p className="font-bold text-[#0F172A]">
                    {view.name} <span className="font-mono text-[11px] text-[#64748B]">/{view.slug}</span>
                    {view.is_trial_demo && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] text-amber-800">1-Day Trial</span>}
                    {isDirty && <span className="ml-2 rounded-full bg-[#0B63F6] px-2 py-0.5 text-[10px] font-semibold text-white">Unsaved changes</span>}
                  </p>
                  <p className="text-[#475569]">
                    {view.custom_business_type || view.business_type} · {view.reminder_days || 30}d cycle · {view.customer_count ?? 0} customers
                  </p>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#64748B]">
                    <span>Owner: {view.owner_email || "—"}</span>
                    {view.owner_email && (
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${view.clerk_user_id ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>
                        {view.clerk_user_id ? "Clerk Linked" : "Clerk Invite Pending"}
                      </span>
                    )}
                    <span>· Sub End:</span>
                    <input
                      type="date"
                      value={view.subscription_end_date || ""}
                      onChange={(e) => updateSubDate(s, e.target.value)}
                      className="rounded border border-[#E2E8F0] bg-white px-1.5 py-0.5 text-[11px]"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => toggleActive(s)} className={`rounded-lg px-3 py-1.5 font-semibold ${view.is_active ? "bg-emerald-600 text-white" : "bg-rose-600 text-white"}`}>
                    {view.is_active ? "Active" : "Paused"}
                  </button>
                  <button type="button" onClick={() => toggleDemo(s)} className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 font-semibold">
                    {view.is_demo_mode ? "Demo" : "Live WA"}
                  </button>
                  <button type="button" onClick={() => toggleMode(s)} className="max-w-full rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1.5 text-left font-semibold text-[#0B63F6]">
                    {view.capture_mode === "cashier_manual" ? "System: Cashier Manual (No Gift Card)" : "System: Scanner (QR + Gift Cards)"}
                  </button>
                  <select
                    value={view.gift_reward_mode || "weighted_custom"}
                    onChange={(e) => changeGiftMode(s, e.target.value as any)}
                    className="max-w-full rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 font-semibold text-amber-900"
                    title="Select 1 of 3 Gift Card / Reward Modes for this shop"
                  >
                    <option value="better_luck_next_visit">Gift 1: Better Luck + Next Visit</option>
                    <option value="weighted_custom">Gift 2: 95/5 + Custom Odds</option>
                    <option value="standard_current">Gift 3: Standard 95/5 Instant</option>
                  </select>
                  {isDirty && (
                    <>
                      <button
                        type="button"
                        disabled={savingId === s.id}
                        onClick={() => handleSaveStore(s)}
                        className="rounded-lg bg-[#0B63F6] px-3.5 py-1.5 font-semibold text-white hover:bg-[#0952CC] disabled:opacity-50"
                      >
                        {savingId === s.id ? "Saving..." : "Save"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleUndoStore(s)}
                        className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 font-semibold text-[#0F172A] hover:bg-slate-100"
                      >
                        Undo
                      </button>
                    </>
                  )}
                  <button type="button" onClick={() => setQrModalStore(view)} className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 font-semibold">
                    Share QR
                  </button>
                  {view.owner_email && (
                    <button type="button" onClick={() => handleSendInvite(view)} className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 font-semibold text-emerald-800">
                      Email Owner Invite
                    </button>
                  )}
                  <Link href={`/dashboard?storeId=${view.id}`} className="rounded-lg bg-[#0F172A] px-3 py-1.5 font-semibold text-white hover:bg-slate-800">Owner Portal</Link>
                  <Link href={`/c/${view.slug}?qr=${view.unique_qr_token || ""}`} className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 font-semibold">Open QR</Link>
                  <Link href={`/redeem/${view.slug}`} className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 font-semibold">Cashier</Link>
                  <button type="button" onClick={() => handleDeleteStore(view)} className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 font-semibold text-rose-700 hover:bg-rose-100">
                    Delete
                  </button>
                </div>
              </div>
              );
            })}
          </div>
        </div>
      </main>

      <nav className="pb-safe fixed inset-x-3 bottom-2 z-40 flex items-center justify-around rounded-2xl border border-white/75 bg-gradient-to-r from-white/80 via-[#EFF6FF]/75 to-white/80 px-2 pt-1.5 backdrop-blur-2xl shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_12px_32px_-8px_rgba(15,23,42,0.16)] md:hidden text-[11px] font-medium">
        <Link href="/" className="flex flex-col items-center justify-center rounded-xl px-3.5 py-1.5 text-[#475569] transition hover:bg-white/60 hover:text-[#0F172A]">Home</Link>
        <Link href="/dashboard" className="flex flex-col items-center justify-center rounded-xl px-3.5 py-1.5 text-[#475569] transition hover:bg-white/60 hover:text-[#0F172A]">Portal</Link>
        <Link href="/redeem" className="flex flex-col items-center justify-center rounded-xl px-3.5 py-1.5 text-[#475569] transition hover:bg-white/60 hover:text-[#0F172A]">Cashier</Link>
        <Link href="/admin" className="flex flex-col items-center justify-center rounded-xl border border-[#BFDBFE]/80 bg-gradient-to-b from-white to-[#EFF6FF] px-3.5 py-1.5 font-semibold text-[#0B63F6] shadow-[inset_0_1px_0_rgba(255,255,255,1),0_4px_10px_-4px_rgba(11,99,246,0.28)]">Admin</Link>
      </nav>
    </div>
  );
}
