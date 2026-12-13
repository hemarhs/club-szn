import "server-only";
import { db } from "./db";

export type BookingFilters = {
  q?: string;
  event?: string;
  status?: string;
  payment?: string;
  from?: string;
  to?: string;
  sort?: string;
  page?: string;
  customer?: string;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
export const PAGE_SIZE = 25;

export type BookingRow = {
  id: string;
  code: string;
  status: string;
  quantity: number;
  amount_paise: number;
  refund_status: string;
  late_payment: boolean;
  created_at: Date;
  confirmed_at: Date | null;
  name: string;
  email: string;
  phone: string;
  event_title: string;
  category: string;
  payment_status: string | null;
  utr: string | null;
  verified_at: Date | null;
  tickets_issued: number;
  tickets_checked_in: number;
};

/** One filter implementation shared by the bookings table and its CSV export. */
export function bookingWhere(f: BookingFilters) {
  const sql = db();
  const q = (f.q ?? "").trim().slice(0, 80);
  const like = `%${q.replace(/[%_\\]/g, (m) => `\\${m}`)}%`;
  const digits = q.replace(/\D/g, "");
  const conds = [sql`true`];
  if (q) {
    conds.push(sql`(b.code ilike ${like} or coalesce(b.extra->>'Buyer name', c.name) ilike ${like} or coalesce(b.receipt_email, c.email) ilike ${like}
      ${digits.length >= 4 ? sql`or coalesce(b.extra->>'Buyer phone', c.phone) like ${"%" + digits + "%"}` : sql``} or p.utr ilike ${like})`);
  }
  if (f.event && UUID.test(f.event)) conds.push(sql`b.event_id = ${f.event}`);
  if (f.customer && UUID.test(f.customer)) conds.push(sql`b.customer_id = ${f.customer}`);
  if (f.status === "pending") conds.push(sql`b.status in ('awaiting_payment', 'payment_submitted')`);
  else if (f.status === "refund") conds.push(sql`b.refund_status <> 'none'`);
  else if (["awaiting_payment", "payment_submitted", "confirmed", "expired", "cancelled", "rejected"].includes(f.status ?? "")) {
    conds.push(sql`b.status = ${f.status!}`);
  }
  if (f.payment && /^[a-z_]+$/.test(f.payment)) conds.push(sql`p.status = ${f.payment}`);
  if (f.from && DAY.test(f.from)) conds.push(sql`b.created_at >= ${`${f.from}T00:00:00+05:30`}::timestamptz`);
  if (f.to && DAY.test(f.to)) conds.push(sql`b.created_at < (${`${f.to}T00:00:00+05:30`}::timestamptz + interval '1 day')`);
  return conds.reduce((acc, c, i) => (i === 0 ? c : sql`${acc} and ${c}`));
}

export async function listBookings(f: BookingFilters, opts: { all?: boolean } = {}) {
  const sql = db();
  const where = bookingWhere(f);
  const page = Math.max(1, Number(f.page) || 1);
  const order = f.sort === "oldest" ? sql`b.created_at asc` : sql`b.created_at desc`;
  const from = sql`
    from bookings b
    join customers c on c.id = b.customer_id
    join events e on e.id = b.event_id
    join ticket_categories t on t.id = b.ticket_category_id
    left join lateral (select status, utr, verified_at from payments where booking_id = b.id order by created_at desc limit 1) p on true
    where ${where}`;
  const rows = await sql<BookingRow[]>`
    select b.id, b.code, b.status, b.quantity, b.amount_paise, b.refund_status, b.late_payment, b.created_at, b.confirmed_at,
           coalesce(b.extra->>'Buyer name', c.name) as name, coalesce(b.receipt_email, c.email) as email, coalesce(b.extra->>'Buyer phone', c.phone) as phone, e.title as event_title, t.name as category,
           p.status as payment_status, p.utr, p.verified_at,
           (select count(*)::int from tickets x where x.booking_id = b.id and x.status <> 'cancelled') as tickets_issued,
           (select count(*)::int from tickets x where x.booking_id = b.id and x.status = 'checked_in') as tickets_checked_in
      ${from}
     order by ${order}
     ${opts.all ? sql`limit 20000` : sql`limit ${PAGE_SIZE} offset ${(page - 1) * PAGE_SIZE}`}`;
  const [{ n }] = opts.all ? [{ n: rows.length }] : await sql<{ n: number }[]>`select count(*)::int as n ${from}`;
  return { rows, total: n, page };
}

export async function eventOptions() {
  return db()<{ id: string; title: string; status: string }[]>`
    select id, title, status from events order by coalesce(starts_at, created_at) desc`;
}

/** RFC 4180 CSV with formula-injection protection for spreadsheet apps. */
export function toCsv(headers: string[], rows: (string | number | null | undefined)[][]) {
  const cell = (v: string | number | null | undefined) => {
    let s = v === null || v === undefined ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "﻿" + [headers, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

export type PaymentRow = {
  id: string;
  status: string;
  method: string;
  amount_paise: number;
  utr: string | null;
  payer_name: string | null;
  submitted_at: Date | null;
  verified_at: Date | null;
  verified_by: string | null;
  created_at: Date;
  late_payment: boolean;
  booking_id: string;
  code: string;
  name: string;
  email: string;
  phone: string;
  event_title: string;
  has_screenshot: boolean;
};

export function paymentWhere(f: BookingFilters) {
  const sql = db();
  const q = (f.q ?? "").trim().slice(0, 80);
  const like = `%${q.replace(/[%_\\]/g, (m) => `\\${m}`)}%`;
  const conds = [sql`true`];
  if (q) conds.push(sql`(b.code ilike ${like} or coalesce(b.extra->>'Buyer name', c.name) ilike ${like} or coalesce(b.receipt_email, c.email) ilike ${like} or coalesce(b.extra->>'Buyer phone', c.phone) ilike ${like} or p.utr ilike ${like})`);
  if (f.event && UUID.test(f.event)) conds.push(sql`b.event_id = ${f.event}`);
  if (f.status === "review") conds.push(sql`p.status in ('verification_pending', 'payment_submitted')`);
  else if (f.status && /^[a-z_]+$/.test(f.status)) conds.push(sql`p.status = ${f.status}`);
  else conds.push(sql`p.status <> 'awaiting_payment' or b.status = 'awaiting_payment'`);
  if (f.from && DAY.test(f.from)) conds.push(sql`coalesce(p.submitted_at, p.created_at) >= ${`${f.from}T00:00:00+05:30`}::timestamptz`);
  if (f.to && DAY.test(f.to)) conds.push(sql`coalesce(p.submitted_at, p.created_at) < (${`${f.to}T00:00:00+05:30`}::timestamptz + interval '1 day')`);
  return conds.reduce((acc, c, i) => (i === 0 ? c : sql`${acc} and (${c})`));
}

export async function listPayments(f: BookingFilters, opts: { all?: boolean } = {}) {
  const sql = db();
  const page = Math.max(1, Number(f.page) || 1);
  const from = sql`
    from payments p
    join bookings b on b.id = p.booking_id
    join customers c on c.id = b.customer_id
    join events e on e.id = b.event_id
    left join admin_users a on a.id = p.verified_by
    where ${paymentWhere(f)}`;
  const order =
    f.status === "review" ? sql`p.submitted_at asc nulls last` : f.sort === "oldest" ? sql`coalesce(p.submitted_at, p.created_at) asc` : sql`coalesce(p.submitted_at, p.created_at) desc`;
  const rows = await sql<PaymentRow[]>`
    select p.id, p.status, p.method, p.amount_paise, p.utr, p.payer_name, p.submitted_at, p.verified_at, a.name as verified_by,
           p.created_at, b.late_payment, b.id as booking_id, b.code, coalesce(b.extra->>'Buyer name', c.name) as name, coalesce(b.receipt_email, c.email) as email, coalesce(b.extra->>'Buyer phone', c.phone) as phone, e.title as event_title,
           (p.screenshot_path is not null) as has_screenshot
      ${from}
     order by ${order}
     ${opts.all ? sql`limit 20000` : sql`limit ${PAGE_SIZE} offset ${(page - 1) * PAGE_SIZE}`}`;
  const [{ n }] = opts.all ? [{ n: rows.length }] : await sql<{ n: number }[]>`select count(*)::int as n ${from}`;
  return { rows, total: n, page };
}
