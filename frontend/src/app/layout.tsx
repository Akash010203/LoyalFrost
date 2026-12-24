import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], weight: ["400", "500", "600", "700"] });

export const metadata: Metadata = {
  title: "LoyalFrost — Local Shop Loyalty & WhatsApp Retention",
  description: "QR-to-WhatsApp loyalty, weighted rewards, and automated retention for local shops.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.className} min-h-screen bg-[#F6F8FB] text-[#0F172A] antialiased`}>
        {children}
      </body>
    </html>
  );
}
