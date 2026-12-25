import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { ClerkProvider } from "@clerk/nextjs";
import { isClerkConfigured } from "@/lib/clerkConfig";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], weight: ["400", "500", "600", "700"] });

export const metadata: Metadata = {
  title: "LoyalFrost — Local Shop Loyalty & WhatsApp Retention",
  description: "QR-to-WhatsApp loyalty, weighted rewards, and automated retention for local shops.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "LoyalFrost",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: "#F6F8FB",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const configured = isClerkConfigured();

  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.className} min-h-screen bg-[#F6F8FB] text-[#0F172A] antialiased`}>
        {configured ? (
          <ClerkProvider
            signInUrl="/dashboard/login"
            signInFallbackRedirectUrl="/dashboard"
            signUpFallbackRedirectUrl="/dashboard"
            appearance={{
              variables: {
                colorPrimary: "#0B63F6",
                borderRadius: "0.75rem",
              },
              options: {
                logoImageUrl: "/assets/loyalfrost-logo-full.png",
                socialButtonsVariant: "blockButton",
              },
            }}
          >
            {children}
          </ClerkProvider>
        ) : (
          children
        )}
      </body>
    </html>
  );
}
