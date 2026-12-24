import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

// Public isolated routes: Home, 1-Day Demo, Customer QR Capture (/c/...), Cashier PIN (/redeem/...)
const isPublicRoute = createRouteMatcher([
  "/",
  "/demo(.*)",
  "/c/(.*)",
  "/redeem/(.*)",
  "/dashboard/login(.*)",
]);

const hasConfiguredClerkKeys = () => {
  const pk = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || "";
  const sk = process.env.CLERK_SECRET_KEY || "";
  return (
    Boolean(pk && sk) &&
    !pk.includes("replace_me") &&
    !sk.includes("replace_me") &&
    !pk.includes("Y2xlcmsuZXhhbXBsZS5jb20")
  );
};

// Only protect /dashboard and /admin via Clerk; keep public & counter routes completely free of Clerk redirects
const clerkHandler = clerkMiddleware(async (auth, req) => {
  if (!isPublicRoute(req)) {
    await auth.protect();
  }
});

export default function middleware(req: any, event: any) {
  if (!hasConfiguredClerkKeys()) {
    return NextResponse.next();
  }
  return clerkHandler(req, event);
}

export const config = {
  matcher: ["/dashboard(.*)", "/admin(.*)"],
};
