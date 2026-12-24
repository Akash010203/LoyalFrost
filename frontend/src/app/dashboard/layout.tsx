import { ClerkProvider } from "@clerk/nextjs";
import { isClerkConfigured } from "@/lib/clerkConfig";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  if (!isClerkConfigured()) {
    return <>{children}</>;
  }
  return <ClerkProvider>{children}</ClerkProvider>;
}
