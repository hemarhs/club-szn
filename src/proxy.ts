import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { authConfig } from "@/lib/member-auth";

const PUBLIC_ADMIN = ["/admin/login", "/admin/forgot-password", "/admin/reset-password"];

function staffProxy(req: NextRequest) {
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

/** Refresh member credentials before protected pages read the session. */
export async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === "/admin" || request.nextUrl.pathname.startsWith("/admin/"))
    return staffProxy(request);
  const config = authConfig();
  let response = NextResponse.next({ request });
  let signedIn = false;
  if (config && process.env.DATABASE_URL) {
    const client = createServerClient(config.url, config.key, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(values, headers) {
          for (const { name, value } of values) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const c of values) response.cookies.set(c.name, c.value, c.options);
          for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
        },
      },
    });
    const { data } = await client.auth.getClaims();
    signedIn = Boolean(data?.claims.sub);
  }
  if (!signedIn && request.nextUrl.pathname.startsWith("/account")) {
    const login = new URL("/login", request.url);
    login.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
    const target = NextResponse.redirect(login);
    for (const cookie of response.cookies.getAll()) target.cookies.set(cookie);
    target.headers.set("Cache-Control", "private, no-store");
    return target;
  }
  return response;
}
export const config = {
  matcher: [
    "/admin/:path*",
    "/",
    "/about",
    "/contact",
    "/memories/:path*",
    "/events/:path*",
    "/account/:path*",
    "/login",
  ],
};
