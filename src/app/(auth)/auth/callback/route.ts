import { NextResponse } from "next/server";
import { memberAuth, memberAuthReady, finishLogin } from "@/server/member-auth";
import { memberNext } from "@/lib/member-auth";
import { siteUrl } from "@/server/request";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const next = memberNext(url.searchParams.get("next"));
  let destination = "/login?error=callback&next=" + encodeURIComponent(next);
  const code = url.searchParams.get("code");
  if (memberAuthReady() && code) {
    try {
      const client = await memberAuth();
      const { data, error } = await client.auth.exchangeCodeForSession(code);
      if (!error && data.user) destination = await finishLogin(data.user, next);
    } catch {
      /* Keep the retry link available if the provider or profile is unavailable. */
    }
  }
  return NextResponse.redirect(new URL(destination, siteUrl()), {
    headers: { "Cache-Control": "private, no-store" },
  });
}
