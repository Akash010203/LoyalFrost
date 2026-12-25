"use client";
import { Suspense, useEffect, useRef, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import confetti from "canvas-confetti";
import { captureCustomerQr, getPublicStore, PublicStoreInfo } from "@/lib/apiClient";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function CustomerQrCaptureContent() {
  const { slug } = useParams<{ slug: string }>();
  const searchParams = useSearchParams();
  const qrToken = searchParams.get("qr");

  const [store, setStore] = useState<PublicStoreInfo | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [birthMonth, setBirthMonth] = useState("");
  const [birthDay, setBirthDay] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<any>(null);
  const [revealed, setRevealed] = useState(false);
  const [countdown, setCountdown] = useState("10:00");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const scratchingRef = useRef(false);
  const scratchHitsRef = useRef(0);

  useEffect(() => {
    if (!slug) return;
    getPublicStore(slug, qrToken)
      .then(setStore)
      .catch((e) => setError(e.message || "Shop not found."));
  }, [slug, qrToken]);

  useEffect(() => {
    if (!revealed || !result || result.is_better_luck) return;
    const endMs = new Date(result.expires_at).getTime();
    const tick = () => {
      const sec = Math.max(0, Math.floor((endMs - Date.now()) / 1000));
      const mm = String(Math.floor(sec / 60)).padStart(2, "0");
      const ss = String(sec % 60).padStart(2, "0");
      setCountdown(sec > 0 ? `${mm}:${ss}` : "EXPIRED");
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [revealed, result]);

  useEffect(() => {
    if (!result || revealed || !canvasRef.current) return;
    scratchHitsRef.current = 0;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    grad.addColorStop(0, "#0F172A");
    grad.addColorStop(0.6, "#1E293B");
    grad.addColorStop(1, "#0B63F6");
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "600 16px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("SCRATCH HERE TO REVEAL", canvas.width / 2, canvas.height / 2 - 4);
    ctx.fillStyle = "#CBD5E1";
    ctx.font = "400 12px Inter, sans-serif";
    ctx.fillText("Rub foil or tap the button below", canvas.width / 2, canvas.height / 2 + 18);
  }, [result, revealed]);

  const handleReveal = () => {
    setRevealed(true);
    if (result && !result.is_better_luck) {
      confetti({ particleCount: result.is_jackpot ? 80 : 45, spread: 65, origin: { y: 0.6 } });
    }
  };

  const handleScratchAt = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas || revealed) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * canvas.width;
    const y = ((clientY - rect.top) / rect.height) * canvas.height;
    ctx.globalCompositeOperation = "destination-out";
    ctx.beginPath();
    ctx.arc(x, y, 22, 0, Math.PI * 2);
    ctx.fill();
    scratchHitsRef.current += 1;
    if (scratchHitsRef.current >= 14) {
      handleReveal();
    }
  };

  const handlePhoneChange = (val: string) => {
    const digitsOnly = val.replace(/\D/g, "").slice(0, 10);
    setPhone(digitsOnly);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[6-9]\d{9}$/.test(phone)) {
      setError("Please enter a valid 10-digit mobile number starting with 6, 7, 8, or 9.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await captureCustomerQr({
        store_slug: slug,
        qr_token: qrToken,
        name: name.trim(),
        phone,
        birth_month: birthMonth ? Number(birthMonth) : null,
        birth_day: birthDay ? Number(birthDay) : null,
        opted_in: true,
      });
      setResult(res);
      setRevealed(false);
    } catch (err: any) {
      setError(err.message || "Could not unlock reward.");
    } finally {
      setLoading(false);
    }
  };

  // STRICT ISOLATION: Zero login, zero Clerk, zero top navbar or links to Owner / Cashier / Admin
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F6F8FB] px-4 py-8">
      <div className="w-full max-w-md lf-card-elevated rounded-3xl p-6">
        {error && <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">{error}</div>}

        {!store ? (
          <p className="py-10 text-center text-sm text-[#475569]">
            {error ? "Unable to load this shop reward." : "Loading shop reward..."}
          </p>
        ) : store.capture_mode === "cashier_manual" ? (
          <div className="py-6 text-center space-y-2">
            <span className="inline-block rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-[11px] font-semibold text-amber-800">
              {store.name}
            </span>
            <h1 className="text-lg font-bold text-[#0F172A]">Counter-Assisted Mode Active</h1>
            <p className="text-xs text-[#475569]">
              <b>{store.name}</b> uses cashier-assisted entry instead of QR self-scan. Please share your name, 10-digit WhatsApp number, and birthday at the billing desk.
            </p>
          </div>
        ) : !result ? (
          <>
            <div className="text-center">
              <span className="inline-block rounded-full bg-[#EFF6FF] px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#0B63F6]">
                {store.name}
              </span>
              <h1 className="mt-3 text-2xl font-bold text-[#0F172A]">{store.offer_headline}</h1>
              <p className="mt-1 text-xs text-[#475569]">{store.offer_subtext}</p>
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#0F172A]">Full Name</label>
                <input
                  required
                  minLength={2}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Aarav Sharma"
                  className="mt-1.5 h-12 w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-sm outline-none focus:border-[#0B63F6]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-semibold text-[#0F172A]">10-Digit WhatsApp Number</label>
                  <span className={`font-mono text-[11px] ${phone.length === 10 ? "text-emerald-600 font-semibold" : "text-[#64748B]"}`}>
                    {phone.length}/10
                  </span>
                </div>
                <div className="mt-1.5 flex h-12 items-center rounded-xl border border-[#E2E8F0] bg-white px-3.5 focus-within:border-[#0B63F6]">
                  <span className="pr-2 text-sm font-medium text-[#64748B]">+91</span>
                  <input
                    required
                    inputMode="numeric"
                    maxLength={10}
                    pattern="[6-9][0-9]{9}"
                    value={phone}
                    onChange={(e) => handlePhoneChange(e.target.value)}
                    placeholder="9876543210"
                    className="w-full bg-transparent text-sm tracking-wide outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F172A]">Birthday (For Special Birthday Treats)</label>
                <div className="mt-1.5 grid grid-cols-2 gap-3">
                  <select
                    required
                    value={birthMonth}
                    onChange={(e) => setBirthMonth(e.target.value)}
                    className="h-12 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm outline-none focus:border-[#0B63F6]"
                  >
                    <option value="">Birth Month</option>
                    {MONTHS.map((m, i) => (
                      <option key={m} value={i + 1}>{m}</option>
                    ))}
                  </select>
                  <select
                    required
                    value={birthDay}
                    onChange={(e) => setBirthDay(e.target.value)}
                    className="h-12 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm outline-none focus:border-[#0B63F6]"
                  >
                    <option value="">Birth Day</option>
                    {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
              </div>

              <button disabled={loading} type="submit" className="h-12 w-full rounded-xl bg-[#0B63F6] text-sm font-semibold text-white hover:bg-[#0952CC] disabled:opacity-60">
                {loading ? "Unlocking..." : "Reveal My Reward"}
              </button>
              <p className="text-center text-[11px] text-[#64748B]">
                No login required · Instant WhatsApp voucher · Valid 10 minutes
              </p>
            </form>
          </>
        ) : (
          <div className="space-y-4 text-center">
            <div className="relative overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#F6F8FB] p-6">
              <span className="inline-block rounded-full bg-[#EFF6FF] px-3 py-1 text-[11px] font-semibold uppercase text-[#0B63F6]">
                {result.is_jackpot ? "Jackpot Unlocked!" : result.visit_count >= 2 ? `Visit #${result.visit_count} Loyalty Boost` : "Your Reward"}
              </span>
              <div className="mt-3 text-4xl font-bold text-[#0F172A]">
                {result.is_better_luck ? "Better Luck Next Time!" : `${result.discount_percent}% OFF`}
              </div>
              {!result.is_better_luck ? (
                <>
                  <p className="mt-2 text-xs font-semibold text-rose-700">
                    Valid ONLY at {store.name} · Expires in <span className="font-mono font-bold">{countdown}</span>
                  </p>
                  <code className="mt-4 inline-block rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 font-mono text-base font-bold text-[#0F172A]">
                    {result.coupon_code}
                  </code>
                  <p className="mt-3 text-[11px] text-[#475569]">
                    {result.already_claimed
                      ? "Showing your active voucher from this week's scan."
                      : "Sent to your WhatsApp! Show this code at the billing desk."}
                  </p>
                </>
              ) : result.next_visit_coupon_code ? (
                <div className="mt-3 space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-left">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                    Next Time You Can Have It · Guaranteed Next-Visit Gift Pass
                  </p>
                  <p className="text-lg font-bold text-[#0F172A]">
                    {result.next_visit_discount_percent}% OFF on Your Next Visit
                  </p>
                  <code className="inline-block rounded-lg border border-amber-300 bg-white px-3 py-1.5 font-mono text-sm font-bold text-[#0F172A]">
                    {result.next_visit_coupon_code}
                  </code>
                  <p className="text-[11px] text-[#475569]">
                    Valid ONLY at {store.name} · Unlocks after 12 hours on your next visit (valid 30 days). Also saved to your WhatsApp!
                  </p>
                </div>
              ) : (
                <p className="mt-2 text-xs text-[#475569]">
                  Visit #2 guarantees <b>6%–10% OFF</b> with zero Better Luck Next Time!
                </p>
              )}
              {!revealed && (
                <canvas
                  ref={canvasRef}
                  width={360}
                  height={220}
                  onPointerDown={(e) => {
                    scratchingRef.current = true;
                    handleScratchAt(e.clientX, e.clientY);
                  }}
                  onPointerMove={(e) => {
                    if (scratchingRef.current) handleScratchAt(e.clientX, e.clientY);
                  }}
                  onPointerUp={() => {
                    scratchingRef.current = false;
                  }}
                  onPointerCancel={() => {
                    scratchingRef.current = false;
                  }}
                  className="absolute inset-0 h-full w-full cursor-pointer touch-none"
                />
              )}
            </div>
            {!revealed ? (
              <button type="button" onClick={handleReveal} className="h-12 w-full rounded-xl bg-[#0B63F6] text-sm font-semibold text-white">
                Tap to Reveal Voucher
              </button>
            ) : (
              <a
                href={
                  store.google_review_url ||
                  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                    `${store.name} ${store.city || ""}`.trim()
                  )}`
                }
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-11 w-full items-center justify-center rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] text-xs font-semibold text-[#0B63F6] hover:bg-[#0B63F6] hover:text-white transition"
              >
                Love {store.name}? Leave a Quick Google Review →
              </a>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default function CustomerQrCapturePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#F6F8FB] px-4 py-8 text-sm text-[#475569]">
          Loading shop reward...
        </div>
      }
    >
      <CustomerQrCaptureContent />
    </Suspense>
  );
}
