"use client";
import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { startOneDayTrial } from "@/lib/apiClient";

export default function OneDayDemoPage() {
  const [shopName, setShopName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [businessType, setBusinessType] = useState("cafe");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<any>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await startOneDayTrial({
        shop_name: shopName,
        owner_email: email,
        owner_phone: phone,
        business_type: businessType,
      });
      setCreated(res);
    } catch (err: any) {
      setError(err.message || "Could not create 1-day demo.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8FB] px-4 py-8">
      <div className="mx-auto max-w-md space-y-6">
        <div className="flex items-center justify-between">
          <Link href="/">
            <Image src="/assets/loyalfrost-logo-full.png" alt="LoyalFrost" width={140} height={32} className="h-7 w-auto" />
          </Link>
          <Link href="/" className="text-xs font-semibold text-[#475569] hover:text-[#0F172A]">← Back Home</Link>
        </div>

        <div className="lf-card-elevated rounded-3xl p-6">
          <span className="inline-block rounded-full bg-[#EFF6FF] px-3 py-1 text-[11px] font-semibold text-[#0B63F6]">
            6-Hour Full Owner Trial
          </span>
          <h1 className="mt-2 text-2xl font-bold text-[#0F172A]">Start Your 6-Hour Free Trial</h1>
          <p className="mt-1 text-xs text-[#475569]">
            Sign up with 1 unique email (Clerk-verified lead) to test every paid feature — Owner Portal, AI Messaging, Auto AI Retention, 95/5 rewards, Unique QR, and Cashier PIN — for 6 hours.
          </p>

          {error && <div className="mt-4 rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs font-medium text-rose-700">{error}</div>}

          {!created ? (
            <form onSubmit={handleSubmit} className="mt-5 space-y-3.5 text-xs">
              <div>
                <label className="font-semibold text-[#0F172A]">Cafe / Shop Name</label>
                <input required value={shopName} onChange={(e) => setShopName(e.target.value)} placeholder="e.g., Aroma Roasters" className="mt-1 h-11 w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-sm outline-none focus:border-[#0B63F6]" />
              </div>
              <div>
                <label className="font-semibold text-[#0F172A]">Owner Email (1 Email = 1 Shop)</label>
                <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="owner@yourcafe.com" className="mt-1 h-11 w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-sm outline-none focus:border-[#0B63F6]" />
              </div>
              <div>
                <label className="font-semibold text-[#0F172A]">Owner WhatsApp Number</label>
                <input required inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="10-digit mobile number" className="mt-1 h-11 w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-sm outline-none focus:border-[#0B63F6]" />
              </div>
              <div>
                <label className="font-semibold text-[#0F172A]">Shop Type</label>
                <select value={businessType} onChange={(e) => setBusinessType(e.target.value)} className="mt-1 h-11 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm">
                  <option value="cafe">Cafe</option>
                  <option value="restaurant">Restaurant</option>
                  <option value="salon">Salon</option>
                  <option value="optical">Optical &amp; Lens</option>
                  <option value="mobile_shop">Mobile Shop</option>
                  <option value="gym">Gym</option>
                  <option value="bakery">Bakery</option>
                </select>
              </div>
              <button disabled={loading} type="submit" className="h-12 w-full rounded-xl bg-[#0B63F6] text-sm font-semibold text-white hover:bg-[#0952CC] disabled:opacity-60">
                {loading ? "Creating 6-Hour Trial..." : "Launch 6-Hour Owner Trial"}
              </button>
            </form>
          ) : (
            <div className="mt-5 space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs">
              <p className="font-bold text-emerald-900">Your 6-Hour Full Trial is Live!</p>
              <p className="text-emerald-800">Shop: <b>{created.shop_name}</b> · Default Cashier PIN: <code className="font-mono font-bold">{created.default_cashier_pin}</code></p>
              <p className="font-mono text-[11px] text-emerald-700">Unique QR Token: {created.unique_qr_token}</p>
              <div className="flex flex-col gap-2">
                <Link href="/dashboard/login" className="flex h-11 items-center justify-center rounded-xl bg-[#0B63F6] font-semibold text-white">Sign In with Clerk Email →</Link>
                <Link href={`/c/${created.slug}`} className="flex h-11 items-center justify-center rounded-xl border border-emerald-300 bg-white font-semibold text-emerald-900">Open Customer QR Page</Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
