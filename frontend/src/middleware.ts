import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

// Public isolated routes: Home, 1-Day Demo, Customer QR Capture (/c/...), Cashier PIN (/redeem/...)
const isPublicRoute = createRouteMatcher([
  "/",
  "/demo(.*)",
  "/c/(.*)",
  "/redeem/(.*)",
  "/dashboard/login(.*)",
]);

// Owner Dashboard (/dashboard) & Super Admin (/admin) require Clerk authentication
export default clerkMiddleware(async (auth, req) => {
  if (!isPublicRoute(req)) {
    await auth.protect();
  }
});

export const config = {
  matcher: ["/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)", "/(api|trpc)(.*)"],
};
