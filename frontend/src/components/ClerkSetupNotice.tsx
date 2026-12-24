import Image from "next/image";
import Link from "next/link";

export function ClerkSetupNotice({ title }: { title: string }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F6F8FB] px-4 py-10">
      <Link href="/" className="mb-6">
        <Image src="/assets/loyalfrost-logo-full.png" alt="LoyalFrost" width={160} height={36} className="h-8 w-auto" />
      </Link>
      <div className="w-full max-w-lg lf-card-elevated rounded-3xl p-6 sm:p-8 space-y-4">
        <span className="inline-block rounded-full bg-[#EFF6FF] px-3 py-1 text-[11px] font-semibold text-[#0B63F6]">
          Clerk Auth Integration Pending
        </span>
        <h1 className="text-xl font-bold text-[#0F172A]">{title}</h1>
        <p className="text-xs leading-relaxed text-[#475569]">
          Clerk authentication is required for <b>Owner Portal</b> and <b>Super Admin</b> (customers on{" "}
          <code className="font-mono font-semibold">/c/[slug]</code> never log in). Add your Clerk keys to{" "}
          <code className="font-mono font-semibold">frontend/.env.local</code> and{" "}
          <code className="font-mono font-semibold">backend/.env</code> when ready:
        </p>
        <pre className="overflow-x-auto rounded-xl border border-[#E2E8F0] bg-[#F6F8FB] p-3 font-mono text-[11px] text-[#0F172A]">
{`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...`}
        </pre>
        <div className="flex flex-wrap gap-2 pt-2">
          <Link href="/" className="inline-flex h-10 items-center rounded-xl bg-[#0B63F6] px-4 text-xs font-semibold text-white">
            ← Back to Home
          </Link>
          <Link href="/c/brewhouse-cafe" className="inline-flex h-10 items-center rounded-xl border border-[#E2E8F0] bg-white px-4 text-xs font-semibold text-[#0F172A]">
            Open Customer QR Form (No Login)
          </Link>
        </div>
      </div>
    </div>
  );
}
