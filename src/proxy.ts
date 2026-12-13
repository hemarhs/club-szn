import { NextResponse, type NextRequest } from "next/server";

const PUBLIC_ADMIN = ["/admin/login", "/admin/forgot-password", "/admin/reset-password"];

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const res = PUBLIC_ADMIN.some((p) => pathname === p)
    ? NextResponse.next()
    : req.cookies.has("__Host-szn_admin") || req.cookies.has("szn_admin")
      ? NextResponse.next()
      : NextResponse.redirect(new URL("/admin/login", req.url));
  res.headers.set("x-robots-tag", "noindex, nofollow");
  res.headers.set("cache-control", "no-store");
  res.headers.set("x-frame-options", "DENY");
  res.headers.set("referrer-policy", "same-origin");
  return res;
}

export const config = { matcher: ["/admin/:path*"] };
