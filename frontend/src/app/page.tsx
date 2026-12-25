import Link from "next/link";
import Image from "next/image";
import { AdminNavLink, LandingAuthControls } from "@/components/LandingAuthControls";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#F6F8FB] text-[#0F172A]">
      {/* Sticky Apple Liquid Glass Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-white/60 bg-gradient-to-r from-white/80 via-[#EFF6FF]/75 to-white/80 backdrop-blur-2xl shadow-[inset_0_-1px_0_rgba(191,219,254,0.45),0_8px_24px_-12px_rgba(15,23,42,0.08)]">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center">
            <Image
              src="/assets/loyalfrost-logo-full.png"
              alt="LoyalFrost"
              width={152}
              height={34}
              priority
              className="h-7 sm:h-8 w-auto object-contain"
            />
          </Link>

          <nav className="hidden md:flex items-center gap-1 rounded-xl border border-white/80 bg-gradient-to-b from-white/75 to-[#EFF6FF]/65 p-1 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_2px_8px_-4px_rgba(11,99,246,0.15)] text-xs font-medium text-[#475569]">
            <Link href="/" className="rounded-lg bg-gradient-to-b from-white to-[#EFF6FF] px-3 py-1.5 font-semibold text-[#0F172A] shadow-[0_1px_3px_rgba(15,23,42,0.08),inset_0_1px_0_rgba(255,255,255,1)]">Home</Link>
            <Link href="/dashboard" className="rounded-lg px-3 py-1.5 transition hover:bg-white/60 hover:text-[#0F172A]">Owner Portal</Link>
            <Link href="/redeem" className="rounded-lg px-3 py-1.5 transition hover:bg-white/60 hover:text-[#0F172A]">Cashier PIN</Link>
            <AdminNavLink />
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <LandingAuthControls />
            <Link
              href="/dashboard/login"
              className="lf-glass-shine whitespace-nowrap shrink-0 rounded-xl border border-white/30 bg-gradient-to-b from-[#2B7FFF] via-[#0B63F6] to-[#084FC7] px-3.5 py-2 text-xs font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_6px_16px_-6px_rgba(11,99,246,0.5)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.6),0_10px_20px_-6px_rgba(11,99,246,0.6)] active:scale-[0.98]"
            >
              Owner Portal
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-10 pb-24 md:pb-12">
        <section className="lf-card-elevated rounded-3xl p-6 sm:p-10">
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <h1 className="text-3xl font-bold tracking-tight text-[#0F172A] sm:text-5xl leading-[1.08]">
                Turn walk-in customers into repeat WhatsApp regulars.
              </h1>
              <p className="mt-4 max-w-xl text-sm leading-relaxed text-[#475569] sm:text-base">
                Customers scan your counter QR, unlock a margin-safe weighted discount, and automatically receive birthday treats, comeback reminders, and digital gift cards on WhatsApp.
              </p>

              <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                <Link
                  href="/c/brewhouse-cafe"
                  className="lf-glass-shine inline-flex h-12 items-center justify-center whitespace-nowrap rounded-2xl border border-white/25 bg-gradient-to-b from-[#2B7FFF] via-[#0B63F6] to-[#084FC7] px-5 text-sm font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_10px_24px_-8px_rgba(11,99,246,0.55)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.6),0_14px_30px_-8px_rgba(11,99,246,0.65)] active:scale-[0.98]"
                >
                  Customer QR Form
                </Link>
                <Link
                  href="/dashboard/login"
                  className="lf-glass-shine inline-flex h-12 items-center justify-center whitespace-nowrap rounded-2xl border border-[#BFDBFE]/90 bg-gradient-to-b from-white/95 via-[#EFF6FF]/90 to-[#DBEAFE]/80 px-5 text-sm font-semibold text-[#0952CC] backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_8px_20px_-10px_rgba(11,99,246,0.22)] transition-all duration-300 hover:-translate-y-0.5 hover:border-[#93C5FD] hover:shadow-[inset_0_1px_0_rgba(255,255,255,1),0_12px_26px_-10px_rgba(11,99,246,0.32)] active:scale-[0.98]"
                >
                  Owner Portal
                </Link>
                <Link
                  href="/redeem"
                  className="lf-glass-shine inline-flex h-12 items-center justify-center whitespace-nowrap rounded-2xl border border-slate-200/90 bg-gradient-to-b from-white/95 to-[#F1F5F9]/85 px-5 text-sm font-semibold text-[#0F172A] backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_8px_20px_-10px_rgba(15,23,42,0.12)] transition-all duration-300 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-[inset_0_1px_0_rgba(255,255,255,1),0_12px_24px_-10px_rgba(15,23,42,0.18)] active:scale-[0.98]"
                >
                  Cashier Counter
                </Link>
              </div>
            </div>

            <div className="lg:col-span-5">
              <Link
                href="/c/brewhouse-cafe"
                className="group mx-auto block w-full max-w-xs sm:max-w-sm rounded-3xl border border-[#E2E8F0] bg-white p-5 sm:p-6 text-center shadow-lg transition hover:-translate-y-0.5 hover:border-[#BFDBFE] hover:shadow-xl"
              >
                <div className="overflow-hidden rounded-2xl bg-white p-2">
                  <Image
                    src="/assets/loyalfrost-hero-qr.png"
                    alt="LoyalFrost Branded QR Code"
                    width={280}
                    height={280}
                    className="mx-auto aspect-square w-full max-w-[260px] object-contain transition duration-300 group-hover:scale-[1.02]"
                  />
                </div>
                <p className="mt-3 text-xs font-semibold text-[#0F172A]">Tap to Open Customer QR Form</p>
                <p className="mt-0.5 text-[11px] text-[#64748B]">Instant WhatsApp voucher · Google Review · Zero login</p>
              </Link>
            </div>
          </div>
        </section>

        {/* How It Works — 2 Systems Offered Per Shop */}
        <section className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="lf-card rounded-2xl p-6 flex flex-col justify-between">
            <div>
              <span className="inline-flex items-center rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#0B63F6]">
                System 1 · Scanner Mode
              </span>
              <h2 className="mt-3 text-lg font-bold text-[#0F172A]">Counter QR + Scratch Gift Cards</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[#475569]">
                Customers scan the counter QR, fill in Name, 10-digit WhatsApp number &amp; Birthday (no login), scratch to reveal a margin-safe discount, leave a Google Review, and redeem at billing with the Cashier 4-digit PIN.
              </p>
            </div>
            <div className="mt-4">
              <Link
                href="/c/brewhouse-cafe"
                className="inline-flex h-10 items-center justify-center rounded-xl bg-[#0B63F6] px-4 text-xs font-semibold text-white hover:bg-[#0952CC] transition"
              >
                View Customer QR Form →
              </Link>
            </div>
          </div>

          <div className="lf-card rounded-2xl p-6 flex flex-col justify-between">
            <div>
              <span className="inline-flex items-center rounded-full border border-[#E2E8F0] bg-[#F6F8FB] px-2.5 py-0.5 text-[11px] font-semibold text-[#0F172A]">
                System 2 · Cashier Manual Mode
              </span>
              <h2 className="mt-3 text-lg font-bold text-[#0F172A]">Staff Manual Entry (No Gift Card)</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[#475569]">
                For shops that prefer counter-assisted capture: the cashier asks for Name, 10-digit WhatsApp number &amp; Birthday and logs the customer directly at billing without issuing scratch gift cards.
              </p>
            </div>
            <div className="mt-4">
              <Link
                href="/redeem"
                className="inline-flex h-10 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white px-4 text-xs font-semibold text-[#0F172A] hover:bg-[#F6F8FB] transition"
              >
                Open Cashier Counter →
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* Fixed Apple Liquid Glass Mobile Bottom Dock */}
      <nav className="pb-safe fixed inset-x-3 bottom-2 z-40 flex items-center justify-around rounded-2xl border border-white/75 bg-gradient-to-r from-white/80 via-[#EFF6FF]/75 to-white/80 px-2 pt-1.5 backdrop-blur-2xl shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_12px_32px_-8px_rgba(15,23,42,0.16)] md:hidden text-[11px] font-medium">
        <Link href="/" className="flex flex-col items-center justify-center rounded-xl border border-[#BFDBFE]/80 bg-gradient-to-b from-white to-[#EFF6FF] px-3.5 py-1.5 font-semibold text-[#0B63F6] shadow-[inset_0_1px_0_rgba(255,255,255,1),0_4px_10px_-4px_rgba(11,99,246,0.28)]">Home</Link>
        <Link href="/dashboard" className="flex flex-col items-center justify-center rounded-xl px-3.5 py-1.5 text-[#475569] transition hover:bg-white/60 hover:text-[#0F172A]">Portal</Link>
        <Link href="/redeem" className="flex flex-col items-center justify-center rounded-xl px-3.5 py-1.5 text-[#475569] transition hover:bg-white/60 hover:text-[#0F172A]">Cashier</Link>
        <AdminNavLink mobile />
      </nav>
    </div>
  );
}
