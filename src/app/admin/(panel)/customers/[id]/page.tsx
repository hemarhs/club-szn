import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requirePage } from "@/server/auth";
import { db } from "@/server/db";
import { dateOnly, dateTime, inr } from "@/lib/money";
import { BOOKING_STATUS, PAYMENT_STATUS } from "@/lib/status";
import { ActionForm } from "@/components/admin/ActionForm";
import { Empty, PageHeader, Panel, Pill, Stat, ui as s } from "@/components/admin/ui";
import { addNoteAction } from "@/app/admin/actions/bookings";

export const metadata = { title: "Customer" };

export default async function CustomerProfile({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requirePage("customers.view");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const sql = db();
  const [c] = await sql<{ id: string; name: string; email: string | null; phone: string; created_at: Date }[]>`select * from customers where id = ${id}`;
  if (!c) notFound();
  const [bookings, payments, notes] = await Promise.all([
    sql<{ id: string; code: string; status: string; quantity: number; amount_paise: number; created_at: Date; title: string; category: string }[]>`
      select b.id, b.code, b.status, b.quantity, b.amount_paise, b.created_at, e.title, t.name as category
        from bookings b join events e on e.id = b.event_id join ticket_categories t on t.id = b.ticket_category_id
       where b.customer_id = ${id} order by b.created_at desc`,
    admin.permissions.has("payments.view")
      ? sql<{ id: string; code: string; status: string; amount_paise: number; utr: string | null; at: Date }[]>`
          select p.id, b.code, p.status, p.amount_paise, p.utr, coalesce(p.submitted_at, p.created_at) as at
            from payments p join bookings b on b.id = p.booking_id
           where b.customer_id = ${id} and p.status <> 'awaiting_payment' order by at desc`
      : Promise.resolve([]),
    sql<{ id: number; body: string; created_at: Date; by: string }[]>`
      select n.id, n.body, n.created_at, a.name as by from admin_notes n join admin_users a on a.id = n.admin_id
       where n.entity_type = 'customer' and n.entity_id = ${id} order by n.created_at desc`,
  ]);
  const spend = payments.filter((p) => p.status === "verified").reduce((a, p) => a + p.amount_paise, 0);
  const money = admin.permissions.has("finance.view");

  return (
    <>
      <PageHeader eyebrow="Customer" title={c.name} description={`Customer since ${dateOnly(c.created_at)}`} />
      <div className={s.stats}>
        <Stat label="Bookings" value={bookings.length} />
        <Stat label="Confirmed" value={bookings.filter((b) => b.status === "confirmed").length} />
        {money && <Stat label="Verified spend" value={inr(spend)} />}
        <Stat label="Last booking" value={bookings[0] ? dateOnly(bookings[0].created_at) : "—"} />
      </div>
      <div className={s.colsMain}>
        <div style={{ display: "grid", gap: 16, minWidth: 0 }}>
          <Panel title="Booking history" flush>
            {bookings.length ? (
              <ul className={s.feed}>
                {bookings.map((b) => (
                  <li key={b.id}>
                    <span>
                      <Link className={`${s.rowLink} ${s.mono}`} href={`/admin/bookings/${b.id}`}>{b.code}</Link>{" "}
                      <span className={s.muted}>· {b.quantity}× {b.category} · {b.title}</span>
                    </span>
                    <time>{dateTime(b.created_at)}</time>
                    <span><Pill status={b.status} label={BOOKING_STATUS[b.status as keyof typeof BOOKING_STATUS]} /></span>
                    <span className={s.mono}>{inr(b.amount_paise)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty title="No bookings" />
            )}
          </Panel>
          {admin.permissions.has("payments.view") && (
            <Panel title="Payment history" flush>
              {payments.length ? (
                <ul className={s.feed}>
                  {payments.map((p) => (
                    <li key={p.id}>
                      <span>
                        <Link className={s.rowLink} href={`/admin/payments/${p.id}`}>{p.code}</Link>{" "}
                        <span className={`${s.mono} ${s.muted}`}>UTR {p.utr ?? "—"}</span>
                      </span>
                      <time>{dateTime(p.at)}</time>
                      <span><Pill status={p.status} label={PAYMENT_STATUS[p.status as keyof typeof PAYMENT_STATUS]} /></span>
                      <span className={s.mono}>{inr(p.amount_paise)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty title="No submitted payments" />
              )}
            </Panel>
          )}
        </div>
        <div style={{ display: "grid", gap: 16, alignContent: "start" }}>
          <Panel title="Contact">
            <dl className={s.dl}>
              <div><dt>Email</dt><dd>{c.email ? <a href={`mailto:${c.email}`}>{c.email}</a> : "—"}</dd></div>
              <div><dt>Mobile</dt><dd><a href={`tel:${c.phone}`}>{c.phone}</a></dd></div>
            </dl>
          </Panel>
          <Panel title="Internal notes" meta="Admins only">
            {admin.permissions.has("customers.manage") && (
              <ActionForm action={addNoteAction} submitLabel="Add note" reset>
                <input type="hidden" name="entity_type" value="customer" />
                <input type="hidden" name="entity_id" value={c.id} />
                <textarea className={s.input} name="body" required maxLength={4000} aria-label="Note" />
              </ActionForm>
            )}
            {notes.map((n) => (
              <div key={n.id} style={{ borderTop: "1px solid var(--a-line)", paddingTop: 10 }}>
                <p style={{ whiteSpace: "pre-wrap" }}>{n.body}</p>
                <span className={s.sub}>{n.by} · {dateTime(n.created_at)}</span>
              </div>
            ))}
            {!notes.length && <p className={s.faint}>No notes yet.</p>}
          </Panel>
        </div>
      </div>
    </>
  );
}
