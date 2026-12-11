/** Public-key configuration shared with the session refresh proxy. */
export function authConfig() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY;
  return url && key ? { url, key } : null;
}

export function memberNext(value: unknown) {
  if (
    typeof value !== "string" ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    /[\\\u0000-\u001f]/.test(value)
  )
    return "/account";
  const base = "https://club.invalid";
  const url = new URL(value, base);
  // These are the public destinations that can initiate a member sign-in.
  if (
    url.origin !== base ||
    !/^\/(?:account(?:\/(?:tickets|bookings|profile))?|events(?:\/[a-z0-9-]+)?)\/?$/.test(url.pathname)
  )
    return "/account";
  return url.pathname + url.search + url.hash;
}
