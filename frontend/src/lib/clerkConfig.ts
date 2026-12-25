export function isClerkConfigured(): boolean {
  const pk = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || "";
  return (
    pk.startsWith("pk_") &&
    !pk.includes("replace_me") &&
    !pk.includes("Y2xlcmsuZXhhbXBsZS5jb20")
  );
}

const SUPER_ADMIN_EMAILS = (
  process.env.NEXT_PUBLIC_SUPER_ADMIN_EMAILS ||
  "akashupadhyay0303@gmail.com,akashupadhyay010203@gmail.com"
)
  .split(",")
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

export function isSuperAdminEmail(email?: string | null): boolean {
  const clean = (email || "").trim().toLowerCase();
  return Boolean(clean && SUPER_ADMIN_EMAILS.includes(clean));
}
