import Link from "next/link";
import Image from "next/image";
import { LandingAuthControls } from "@/components/LandingAuthControls";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#F6F8FB] text-[#0F172A]">
      {/* Sticky Minimal Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white/95 backdrop-blur">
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

          <nav className="hidden md:flex items-center gap-1 rounded-lg bg-[#F6F8FB] p-1 border border-[#E2E8F0] text-xs font-medium text-[#475569]">
            <Link href="/" className="rounded-md bg-white px-3 py-1.5 font-semibold text-[#0F172A] shadow-sm">Home</Link>
            <Link href="/c/brewhouse-cafe" className="rounded-md px-3 py-1.5 hover:text-[#0F172A]">Customer QR</Link>
            <Link href="/dashboard" className="rounded-md px-3 py-1.5 hover:text-[#0F172A]">Owner Portal</Link>
            <Link href="/redeem/brewhouse-cafe" className="rounded-md px-3 py-1.5 hover:text-[#0F172A]">Cashier PIN</Link>
            <Link href="/admin" className="rounded-md px-3 py-1.5 hover:text-[#0F172A]">Agency Admin</Link>
          </nav>

          <div className="flex items-center gap-2">
            <LandingAuthControls />
            <Link
              href="/c/brewhouse-cafe"
              className="rounded-lg bg-[#0B63F6] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0952CC] transition"
            >
              Try QR Demo
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-10 pb-24 md:pb-12">
        <section className="lf-card-elevated rounded-3xl p-6 sm:p-10">
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#0B63F6]">
                <span className="h-2 w-2 rounded-full bg-[#0B63F6]" />
                Official Meta WhatsApp Cloud API
              </div>
              <h1 className="mt-4 text-3xl font-bold tracking-tight text-[#0F172A] sm:text-5xl leading-[1.08]">
                Turn walk-in customers into repeat WhatsApp regulars.
              </h1>
              <p className="mt-4 max-w-xl text-sm leading-relaxed text-[#475569] sm:text-base">
                Customers scan your counter QR, unlock a margin-safe weighted discount, and automatically receive birthday treats, comeback reminders, and digital gift cards on WhatsApp.
              </p>

              <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                <Link
                  href="/c/brewhouse-cafe"
                  className="inline-flex h-12 items-center justify-center rounded-xl bg-[#0B63F6] px-6 text-sm font-semibold text-white hover:bg-[#0952CC] transition"
                >
                  Try Live QR Demo
                </Link>
                <Link
                  href="/demo"
                  className="inline-flex h-12 items-center justify-center rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-6 text-sm font-semibold text-[#0B63F6] hover:bg-[#0B63F6] hover:text-white transition"
                >
                  Start 1-Day Owner Demo
                </Link>
              </div>

              <div className="mt-8 grid grid-cols-3 gap-4 border-t border-[#E2E8F0] pt-6">
                <div>
                  <p className="text-2xl font-bold text-[#0F172A]">+42%</p>
                  <p className="text-xs text-[#64748B]">Avg repeat visits</p>
                </div>
                <div>
                  <p className="text-2xl font-bold text-[#0F172A]">85%</p>
                  <p className="text-xs text-[#64748B]">Safe margin rolls</p>
                </div>
                <div>
                  <p className="text-2xl font-bold text-[#0F172A]">₹1.02</p>
                  <p className="text-xs text-[#64748B]">Meta msg cost</p>
                </div>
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
                <p className="mt-3 text-xs font-semibold text-[#0F172A]">Scan or tap to try the live QR reward</p>
                <p className="mt-0.5 text-[11px] text-[#64748B]">Instant WhatsApp voucher · Zero app download</p>
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* Fixed Phone-First Bottom Navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-[#E2E8F0] bg-white/95 px-1 pb-2 pt-1.5 backdrop-blur md:hidden text-[11px] font-medium">
        <Link href="/" className="flex flex-col items-center gap-0.5 rounded-lg bg-[#EFF6FF] py-1.5 font-semibold text-[#0B63F6]">Home</Link>
        <Link href="/c/brewhouse-cafe" className="flex flex-col items-center gap-0.5 rounded-lg py-1.5 text-[#475569]">QR</Link>
        <Link href="/dashboard" className="flex flex-col items-center gap-0.5 rounded-lg py-1.5 text-[#475569]">Portal</Link>
        <Link href="/redeem/brewhouse-cafe" className="flex flex-col items-center gap-0.5 rounded-lg py-1.5 text-[#475569]">Cashier</Link>
        <Link href="/admin" className="flex flex-col items-center gap-0.5 rounded-lg py-1.5 text-[#475569]">Admin</Link>
      </nav>
    </div>
  );
}
