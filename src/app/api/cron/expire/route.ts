import { NextResponse } from "next/server";
import { db, isDbConfigured } from "@/server/db";
import { expireStaleHolds } from "@/server/bookings";
import { deliver } from "@/server/notify";
import { cronConfigured } from "@/server/production-config";
import { safeEqual } from "@/server/crypto";

export const dynamic = "force-dynamic";

/**
 * Housekeeping job. Holds are also expired on every booking/payment page load, so this is a
 * safety net for quiet periods: it releases expired holds and retries notifications that were
 * queued but never processed (e.g. the function was cut off right after a commit).
 * Vercel Cron sends `Authorization: Bearer $CRON_SECRET`.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !cronConfigured()) return NextResponse.json({ error: "CRON_SECRET is not configured" }, { status: 503 });
  const header = req.headers.get("authorization") ?? "";
  if (!safeEqual(header, `Bearer ${secret}`)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isDbConfigured()) return NextResponse.json({ error: "Database not configured" }, { status: 503 });

  const expired = await expireStaleHolds();
  const stuck = await db()<{ id: string }[]>`
    select id from notifications
     where status = 'pending' and channel <> 'dashboard'
       and created_at < now() - interval '2 minutes' and created_at > now() - interval '2 days'
     order by created_at limit 100`;
  await deliver(stuck.map((r) => r.id));
  await db()`delete from rate_limits where window_start < now() - interval '1 day'`;
  return NextResponse.json({ expired, retried: stuck.length });
}
