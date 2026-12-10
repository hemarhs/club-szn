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

async function series(query: Promise<{ day: string; value: number }[]>) {
  return (await query).map((r) => ({ day: r.day, value: Number(r.value) }));
}

export async function getOverview(r: Range) {
  const sql = db();
  const days = sql`select d::date as day from generate_series(${r.fromDate}::date, ${r.toDate}::date, interval '1 day') d`;
  const [kpi] = await sql<
    {
      revenue: number;
      bookings: number;
      confirmed: number;
      pending: number;
      expired: number;
      cancelled: number;
      customers_total: number;
      customers_new: number;
      events_published: number;
      events_upcoming: number;
      tickets_sold: number;
      tickets_sold_all: number;
      capacity_left: number;
      to_verify: number;
      late: number;
      refunds_pending: number;
    }[]
  >`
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

  const [revenue, bookingsByDay, registrations, byEvent, byStatus] = await Promise.all([
    series(sql<Point[]>`
      with d as (${days})
      select to_char(d.day, 'YYYY-MM-DD') as day, coalesce(sum(p.amount_paise), 0)::bigint as value
        from d left join payments p on p.status = 'verified' and (p.verified_at at time zone 'Asia/Kolkata')::date = d.day
       group by d.day order by d.day`),
    series(sql<Point[]>`
      with d as (${days})
      select to_char(d.day, 'YYYY-MM-DD') as day, count(b.id)::int as value
        from d left join bookings b on (b.created_at at time zone 'Asia/Kolkata')::date = d.day
       group by d.day order by d.day`),
    series(sql<Point[]>`
      with d as (${days})
      select to_char(d.day, 'YYYY-MM-DD') as day, count(c.id)::int as value
        from d left join customers c on (c.created_at at time zone 'Asia/Kolkata')::date = d.day
       group by d.day order by d.day`),
    sql<{ label: string; value: number }[]>`
      select e.title as label, count(t.id)::int as value
        from tickets t join events e on e.id = t.event_id
       where t.status <> 'cancelled' and t.created_at >= ${r.from} and t.created_at < ${r.to}
       group by e.title order by value desc limit 8`,
    sql<{ status: string; value: number }[]>`
      select status, count(*)::int as value from payments
       where created_at >= ${r.from} and created_at < ${r.to} group by status order by value desc`,
  ]);

  return { kpi: { ...kpi, revenue: Number(kpi.revenue) }, revenue, bookingsByDay, registrations, byEvent, byStatus };
}

export async function getRecent(limit = 8) {
  const sql = db();
  const [bookings, payments, activity] = await Promise.all([
    sql<{ id: string; code: string; status: string; amount_paise: number; quantity: number; created_at: Date; name: string; title: string }[]>`
      select b.id, b.code, b.status, b.amount_paise, b.quantity, b.created_at, c.name, e.title
        from bookings b join customers c on c.id = b.customer_id join events e on e.id = b.event_id
       order by b.created_at desc limit ${limit}`,
    sql<{ id: string; code: string; status: string; amount_paise: number; utr: string | null; at: Date; name: string }[]>`
      select p.id, b.code, p.status, p.amount_paise, p.utr, greatest(p.updated_at, p.created_at) as at, c.name
        from payments p join bookings b on b.id = p.booking_id join customers c on c.id = b.customer_id
       where p.status <> 'awaiting_payment'
       order by greatest(p.updated_at, p.created_at) desc limit ${limit}`,
    sql<{ id: number; actor: string; action: string; summary: string | null; created_at: Date }[]>`
      select id, actor, action, summary, created_at from audit_logs
       where actor <> 'customer' order by created_at desc limit ${limit}`,
  ]);
  return { bookings, payments, activity };
}
