import "server-only";
import { db } from "./db";
import { PAGE_SIZE, type BookingFilters } from "./queries";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const esc = (q: string) => `%${q.replace(/[%_\\]/g, (m) => `\\${m}`)}%`;

export type CustomerRow = {
  id: string;
  name: string;
  email: string;
  phone: string;
  created_at: Date;
  bookings: number;
  confirmed: number;
  spend: number;
  last_booking_at: Date | null;
};

export async function listCustomers(f: BookingFilters, opts: { all?: boolean } = {}) {
  const sql = db();
  const q = (f.q ?? "").trim().slice(0, 80);
  const page = Math.max(1, Number(f.page) || 1);
  const where = q ? sql`where c.name ilike ${esc(q)} or c.email ilike ${esc(q)} or c.phone ilike ${esc(q.replace(/\s/g, ""))}` : sql``;
  const order =
    f.sort === "spend" ? sql`spend desc, c.created_at desc` : f.sort === "oldest" ? sql`c.created_at asc` : sql`last_booking_at desc nulls last`;
  const rows = await sql<CustomerRow[]>`
    select c.id, c.name, coalesce(c.email, '') as email, c.phone, c.created_at,
           count(b.id)::int as bookings,
           count(b.id) filter (where b.status = 'confirmed')::int as confirmed,
           coalesce((select sum(p.amount_paise) from payments p join bookings b2 on b2.id = p.booking_id
                      where b2.customer_id = c.id and p.status = 'verified'), 0)::bigint as spend,
           max(b.created_at) as last_booking_at
      from customers c left join bookings b on b.customer_id = c.id
      ${where}
     group by c.id
     order by ${order}
     ${opts.all ? sql`limit 50000` : sql`limit ${PAGE_SIZE} offset ${(page - 1) * PAGE_SIZE}`}`;
  const [{ n }] = opts.all ? [{ n: rows.length }] : await sql<{ n: number }[]>`select count(*)::int as n from customers c ${where}`;
  return { rows, total: n, page };
}

export type WaitlistRow = {
  id: string;
  position: number | null;
  event_id: string;
  event_title: string;
  category: string | null;
  name: string;
  email: string;
  phone: string;
  quantity: number;
  status: string;
  created_at: Date;
};

export async function listWaitlist(f: BookingFilters, opts: { all?: boolean } = {}) {
  const sql = db();
  const q = (f.q ?? "").trim().slice(0, 80);
  const page = Math.max(1, Number(f.page) || 1);
  const conds = [sql`true`];
  if (f.event && UUID.test(f.event)) conds.push(sql`w.event_id = ${f.event}`);
  if (["waiting", "contacted", "converted", "not_interested"].includes(f.status ?? "")) conds.push(sql`w.status = ${f.status!}`);
  if (q) conds.push(sql`(w.name ilike ${esc(q)} or w.email ilike ${esc(q)} or w.phone ilike ${esc(q)})`);
  const where = conds.reduce((a, c, i) => (i === 0 ? c : sql`${a} and ${c}`));
  const base = sql`
    from (
      select w.*, case when w.status in ('waiting', 'contacted')
               then row_number() over (partition by w.event_id, (w.status in ('waiting', 'contacted')) order by w.created_at) end as position
        from waitlist_entries w
    ) w
    join events e on e.id = w.event_id
    left join ticket_categories t on t.id = w.ticket_category_id
    where ${where}`;
  const rows = await sql<WaitlistRow[]>`
    select w.id, w.position::int, w.event_id, e.title as event_title, t.name as category, w.name, w.email, w.phone, w.quantity, w.status, w.created_at
      ${base}
     order by e.title, w.position nulls last, w.created_at
     ${opts.all ? sql`limit 50000` : sql`limit ${PAGE_SIZE} offset ${(page - 1) * PAGE_SIZE}`}`;
  const [{ n }] = opts.all ? [{ n: rows.length }] : await sql<{ n: number }[]>`select count(*)::int as n ${base}`;
  return { rows, total: n, page };
}
