import "server-only";
import { db } from "./db";

export type RangeKey = "today" | "7d" | "30d" | "month" | "custom";
export type Range = { key: RangeKey; from: Date; to: Date; fromDate: string; toDate: string; label: string };

const istToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
const addDays = (d: string, n: number) => {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};
const istStart = (d: string) => new Date(`${d}T00:00:00+05:30`);

/** Date filters are whole IST calendar days. `to` is exclusive. */
export function parseRange(sp: { range?: string; from?: string; to?: string }): Range {
  const today = istToday();
  const valid = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  let key = (["today", "7d", "30d", "month", "custom"].includes(sp.range ?? "") ? sp.range : "30d") as RangeKey;
  let fromDate: string;
  let toDate: string; // inclusive
  if (key === "custom" && valid(sp.from) && valid(sp.to) && sp.from! <= sp.to!) {
    fromDate = sp.from!;
    toDate = sp.to!;
    if ((istStart(toDate).getTime() - istStart(fromDate).getTime()) / 86400000 > 366) fromDate = addDays(toDate, -366);
  } else {
    if (key === "custom") key = "30d";
    toDate = today;
    fromDate = key === "today" ? today : key === "7d" ? addDays(today, -6) : key === "month" ? `${today.slice(0, 8)}01` : addDays(today, -29);
  }
  const labels: Record<RangeKey, string> = {
    today: "Today",
    "7d": "Last 7 days",
    "30d": "Last 30 days",
    month: "This month",
    custom: `${fromDate} → ${toDate}`,
  };
  return { key, from: istStart(fromDate), to: istStart(addDays(toDate, 1)), fromDate, toDate, label: labels[key] };
}

export type Point = { day: string; value: number };

/** Every IST calendar day in the range, inclusive. */
function dayList(r: Range) {
  const out: string[] = [];
  for (let d = r.fromDate; d <= r.toDate && out.length < 400; d = addDays(d, 1)) out.push(d);
  return out;
}

function fill(days: string[], rows: { day: string; value: number | string }[]): Point[] {
  const m = new Map(rows.map((x) => [x.day, Number(x.value)]));
  return days.map((day) => ({ day, value: m.get(day) ?? 0 }));
}

/**
 * Runs one dashboard query. A slow or failing query (statement timeout, dropped connection)
 * must not take the whole dashboard down: it is logged, and the caller shows a fallback.
 */
async function safe<T>(name: string, run: () => Promise<T>, fallback: T, failed: string[]): Promise<T> {
  try {
    return await run();
  } catch (e) {
    const err = e as { code?: string; message?: string };
    console.error(`[overview] ${name} failed:`, err?.code ?? "", err?.message ?? e);
    failed.push(name);
    return fallback;
  }
}

const EMPTY_KPI = {
  revenue: 0,
  bookings: 0,
  confirmed: 0,
  pending: 0,
  expired: 0,
  cancelled: 0,
  customers_total: 0,
  customers_new: 0,
  events_published: 0,
  events_upcoming: 0,
  tickets_sold: 0,
  tickets_sold_all: 0,
  capacity_left: 0,
  to_verify: 0,
  late: 0,
  refunds_pending: 0,
};
export type Kpi = typeof EMPTY_KPI;

export async function getOverview(r: Range) {
  const sql = db();
  const failed: string[] = [];
  const days = dayList(r);

  const kpiQ = safe(
    "summary",
    async () => {
      const [k] = await sql<Record<keyof Kpi, number | string>[]>`
    select
      (select coalesce(sum(amount_paise), 0)::bigint from payments
        where status = 'verified' and verified_at >= ${r.from} and verified_at < ${r.to}) as revenue,
      (select count(*)::int from bookings where created_at >= ${r.from} and created_at < ${r.to}) as bookings,
      (select count(*)::int from bookings where status = 'confirmed' and created_at >= ${r.from} and created_at < ${r.to}) as confirmed,
      (select count(*)::int from bookings where status in ('awaiting_payment', 'payment_submitted')) as pending,
      (select count(*)::int from bookings where status = 'expired' and created_at >= ${r.from} and created_at < ${r.to}) as expired,
      (select count(*)::int from bookings where status = 'cancelled' and created_at >= ${r.from} and created_at < ${r.to}) as cancelled,
      (select count(*)::int from customers) as customers_total,
      (select count(*)::int from customers where created_at >= ${r.from} and created_at < ${r.to}) as customers_new,
      (select count(*)::int from events where status = 'published') as events_published,
      (select count(*)::int from events where status = 'published'
          and coalesce(phase_override, case when coalesce(ends_at, starts_at + interval '12 hours') < now() then 'past' else 'upcoming' end) = 'upcoming') as events_upcoming,
      (select count(*)::int from tickets where status <> 'cancelled' and created_at >= ${r.from} and created_at < ${r.to}) as tickets_sold,
      (select count(*)::int from tickets where status <> 'cancelled') as tickets_sold_all,
      (select coalesce(sum(greatest(c.capacity - c.reserved - c.sold, 0)), 0)::int from ticket_categories c
          join events e on e.id = c.event_id
         where c.is_active and e.status = 'published' and e.booking_mode = 'tickets'
           and coalesce(e.ends_at, e.starts_at + interval '12 hours', now() + interval '1 day') > now()) as capacity_left,
      (select count(*)::int from payments where status = 'verification_pending') as to_verify,
      (select count(*)::int from payments where status = 'payment_submitted') as late,
      (select count(*)::int from payments where status = 'refund_pending') as refunds_pending`;
      return Object.fromEntries(Object.entries(k).map(([key, v]) => [key, Number(v)])) as Kpi;
    },
    EMPTY_KPI,
    failed,
  );

  // One round trip for the three daily series. Each part filters on the raw timestamp
  // (index-friendly) and only then groups by IST day; missing days are filled in below.
  const dailyQ = safe(
    "daily",
    async () => [...(await sql<{ kind: "revenue" | "bookings" | "customers"; day: string; value: string }[]>`
      select 'revenue' as kind, to_char((verified_at at time zone 'Asia/Kolkata')::date, 'YYYY-MM-DD') as day, sum(amount_paise)::text as value
        from payments where status = 'verified' and verified_at >= ${r.from} and verified_at < ${r.to} group by 2
      union all
      select 'bookings', to_char((created_at at time zone 'Asia/Kolkata')::date, 'YYYY-MM-DD'), count(*)::text
        from bookings where created_at >= ${r.from} and created_at < ${r.to} group by 2
      union all
      select 'customers', to_char((created_at at time zone 'Asia/Kolkata')::date, 'YYYY-MM-DD'), count(*)::text
        from customers where created_at >= ${r.from} and created_at < ${r.to} group by 2`)],
    [],
    failed,
  );

  const byEventQ = safe(
    "tickets by event",
    async () => [...(await sql<{ label: string; value: number }[]>`
      select e.title as label, count(t.id)::int as value
        from tickets t join events e on e.id = t.event_id
       where t.status <> 'cancelled' and t.created_at >= ${r.from} and t.created_at < ${r.to}
       group by e.title order by value desc limit 8`)],
    [],
    failed,
  );

  const byStatusQ = safe(
    "payment status",
    async () => [...(await sql<{ status: string; value: number }[]>`
      select status, count(*)::int as value from payments
       where created_at >= ${r.from} and created_at < ${r.to} group by status order by value desc`)],
    [],
    failed,
  );

  const [kpi, daily, byEvent, byStatus] = await Promise.all([kpiQ, dailyQ, byEventQ, byStatusQ]);
  const part = (k: string) => daily.filter((x) => x.kind === k);

  return {
    kpi,
    revenue: fill(days, part("revenue")),
    bookingsByDay: fill(days, part("bookings")),
    registrations: fill(days, part("customers")),
    byEvent: [...byEvent],
    byStatus: [...byStatus],
    failed,
  };
}

export async function getRecent(limit = 8) {
  const sql = db();
  const failed: string[] = [];
  const [bookings, payments, activity] = await Promise.all([
    safe(
      "recent bookings",
      async () => [...(await sql<{ id: string; code: string; status: string; amount_paise: number; quantity: number; created_at: Date; name: string; title: string }[]>`
      select b.id, b.code, b.status, b.amount_paise, b.quantity, b.created_at, c.name, e.title
        from bookings b join customers c on c.id = b.customer_id join events e on e.id = b.event_id
       order by b.created_at desc limit ${limit}`)],
      [],
      failed,
    ),
    safe(
      "recent payments",
      async () => [...(await sql<{ id: string; code: string; status: string; amount_paise: number; utr: string | null; at: Date; name: string }[]>`
      select p.id, b.code, p.status, p.amount_paise, p.utr, greatest(p.updated_at, p.created_at) as at, c.name
        from payments p join bookings b on b.id = p.booking_id join customers c on c.id = b.customer_id
       where p.status <> 'awaiting_payment'
       order by greatest(p.updated_at, p.created_at) desc limit ${limit}`)],
      [],
      failed,
    ),
    safe(
      "recent activity",
      async () => [...(await sql<{ id: number; actor: string; action: string; summary: string | null; created_at: Date }[]>`
      select id, actor, action, summary, created_at from audit_logs
       where actor <> 'customer' order by created_at desc limit ${limit}`)],
      [],
      failed,
    ),
  ]);
  return { bookings: [...bookings], payments: [...payments], activity: [...activity], failed };
}
