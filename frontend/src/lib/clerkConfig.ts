export function isClerkConfigured(): boolean {
  const pk = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || "";
  return (
    pk.startsWith("pk_") &&
    !pk.includes("replace_me") &&
    !pk.includes("Y2xlcmsuZXhhbXBsZS5jb20")
  );
}
