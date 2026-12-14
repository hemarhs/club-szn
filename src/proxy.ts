import { NextResponse, type NextRequest } from "next/server";

const PUBLIC_ADMIN = ["/admin/login", "/admin/forgot-password", "/admin/reset-password"];

function httpsOrigin(value?: string) {
  if (!value) return "";
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.origin : "";
  } catch {
    return "";
  }
}

function pagePolicy(nonce: string, enforce: boolean, https: boolean) {
  const dev = process.env.NODE_ENV === "development";
  const storage = httpsOrigin(process.env.SUPABASE_URL);
  const contact = httpsOrigin(process.env.NEXT_PUBLIC_CONTACT_ENDPOINT);
  const media = [storage, ...(process.env.CSP_MEDIA_ORIGINS || "").split(",").map(httpsOrigin)]
    .filter(Boolean).join(" ");
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://www.instagram.com${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${media}`,
    `media-src 'self' blob: ${media}`,
    `connect-src 'self' ${storage} ${contact}${dev ? " ws: wss:" : ""}`,
    "frame-src https://www.instagram.com",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    enforce && https && !dev && "upgrade-insecure-requests",
  ].filter(Boolean).join("; ");
}

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const admin = pathname === "/admin" || pathname.startsWith("/admin/");
  const redirect = admin && !PUBLIC_ADMIN.includes(pathname) &&
    !req.cookies.has("__Host-szn_admin") && !req.cookies.has("szn_admin");
  const enforce = process.env.CSP_MODE === "enforce";
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const policy = pagePolicy(nonce, enforce, req.nextUrl.protocol === "https:");

  // Next reads the request policy to nonce framework scripts, even when
  // browsers receive only the report-only response header during rollout.
  const headers = new Headers(req.headers);
  headers.set("x-nonce", nonce);
  headers.set("content-security-policy", policy);
  headers.delete("content-security-policy-report-only");
  const res = redirect
    ? NextResponse.redirect(new URL("/admin/login", req.url))
    : NextResponse.next({ request: { headers } });
  res.headers.set(enforce ? "content-security-policy" : "content-security-policy-report-only", policy);
  if (admin) {
    res.headers.set("x-robots-tag", "noindex, nofollow");
    res.headers.set("cache-control", "no-store");
    res.headers.set("referrer-policy", "same-origin");
  }
  return res;
}

export const config = {
  matcher: ["/((?!api/|_next/|assets/|favicon.ico|icon.svg|robots.txt|sitemap.xml|opengraph-image).*)"],
};
