import { SignIn } from "@clerk/nextjs";
import Image from "next/image";
import Link from "next/link";

export default function OwnerLoginPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F6F8FB] px-4 py-8">
      <Link href="/" className="mb-6">
        <Image src="/assets/loyalfrost-logo-full.png" alt="LoyalFrost" width={160} height={36} className="h-8 w-auto" />
      </Link>
      <SignIn routing="hash" forceRedirectUrl="/dashboard" />
    </div>
  );
}
