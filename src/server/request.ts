import "server-only";
import { headers } from "next/headers";
import { db } from "./db";

export async function requestMeta() {
  const h = await headers();
  const fwd = h.get("x-forwarded-for");
  const ip = (fwd ? fwd.split(",")[0] : h.get("x-real-ip"))?.trim() || "unknown";
  return { ip, userAgent: (h.get("user-agent") || "").slice(0, 300) };
}

/** Fixed-window limiter stored in Postgres (works across serverless instances). */
export async function rateLimit(key: string, limit: number, windowSeconds: number) {
  const [row] = await db()<{ count: number }[]>`
    insert into rate_limits (key, window_start, count) values (${key}, now(), 1)
    on conflict (key) do update set
      count = case when rate_limits.window_start < now() - make_interval(secs => ${windowSeconds})
                   then 1 else rate_limits.count + 1 end,
      window_start = case when rate_limits.window_start < now() - make_interval(secs => ${windowSeconds})
                   then now() else rate_limits.window_start end
    returning count`;
  return { allowed: row.count <= limit, count: row.count };
}

/** Base URL for links in emails and tickets. */
export function siteUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
}
