import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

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

// Protect /dashboard and /admin via Clerk; keep /, /demo, /c/..., /redeem/..., and /dashboard/login public
const clerkHandler = clerkMiddleware(async (auth, req) => {
  const pathname = req.nextUrl.pathname;
  if (
    pathname.startsWith("/admin") ||
    (pathname.startsWith("/dashboard") && !pathname.startsWith("/dashboard/login"))
  ) {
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
  matcher: [
    "/dashboard",
    "/dashboard/((?!login).*)",
    "/admin(.*)",
    "/__clerk/:path*",
  ],
};
