import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requirePage } from "@/server/auth";
import { db } from "@/server/db";
import { bookingUrl, expireStaleHolds } from "@/server/bookings";
import { existingBookingToken } from "@/server/crypto";
import { dateTime, inr, relative } from "@/lib/money";
import { BOOKING_STATUS, PAYMENT_STATUS, TICKET_STATUS } from "@/lib/status";
import { ActionDialog, ActionForm } from "@/components/admin/ActionForm";
import { Empty, Field, Notice, PageHeader, Panel, Pill, ui as s } from "@/components/admin/ui";
import { CopyText } from "@/components/admin/CopyText";
import { addNoteAction, cancelBookingAction, markRefundedAction, resendConfirmationAction } from "@/app/admin/actions/bookings";

export const metadata = { title: "Booking" };

export default async function BookingDetail({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requirePage("bookings.view");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  await expireStaleHolds();
  const sql = db();
  const [b] = await sql<
    {
      id: string;
      access_hash: string;
      code: string;
      status: string;
      inventory_state: string;
      quantity: number;
      unit_price_paise: number;
      amount_paise: number;
      hold_expires_at: Date;
      refund_status: string;
      late_payment: boolean;
      extra: Record<string, string>;
      created_at: Date;
      confirmed_at: Date | null;
      cancelled_at: Date | null;
      cancel_reason: string | null;
      customer_id: string;
      name: string;
      email: string;
      phone: string;
      event_id: string;
      event_title: string;
      category: string;
      admits: number;
    }[]
  >`
    select b.*, coalesce(b.extra->>'Buyer name', c.name) as name, coalesce(b.receipt_email, c.email) as email, coalesce(b.extra->>'Buyer phone', c.phone) as phone, e.title as event_title, t.name as category, t.admits
      from bookings b join customers c on c.id = b.customer_id join events e on e.id = b.event_id
      join ticket_categories t on t.id = b.ticket_category_id
     where b.id = ${id}`;
  if (!b) notFound();
  const [payments, tickets, history, notes, notifs] = await Promise.all([
    sql<{ id: string; status: string; amount_paise: number; utr: string | null; submitted_at: Date | null; verified_at: Date | null; verified_by: string | null; rejection_reason: string | null; refund_reference: string | null; created_at: Date }[]>`
      select p.id, p.status, p.amount_paise, p.utr, p.submitted_at, p.verified_at, a.name as verified_by, p.rejection_reason, p.refund_reference, p.created_at
        from payments p left join admin_users a on a.id = p.verified_by where p.booking_id = ${id} order by p.created_at desc`,
    sql<{ code: string; seq: number; status: string; checked_in_at: Date | null; by: string | null }[]>`
      select t.code, t.seq, t.status, t.checked_in_at, a.name as by from tickets t left join admin_users a on a.id = t.checked_in_by
       where t.booking_id = ${id} order by t.seq`,
    sql<{ id: number; kind: string; message: string; created_at: Date }[]>`
      select id, kind, message, created_at from booking_events where booking_id = ${id} order by created_at desc`,
    sql<{ id: number; body: string; created_at: Date; by: string }[]>`
      select n.id, n.body, n.created_at, a.name as by from admin_notes n join admin_users a on a.id = n.admin_id
       where n.entity_type = 'booking' and n.entity_id = ${id} order by n.created_at desc`,
    sql<{ id: string; channel: string; template_key: string; status: string; error: string | null; created_at: Date }[]>`
      select id, channel, template_key, status, error, created_at from notifications
       where booking_id = ${id} and channel <> 'dashboard' order by created_at desc`,
  ]);
  const canManage = admin.permissions.has("bookings.manage");
  const canPay = admin.permissions.has("payments.view");
  const open = payments.find((p) => ["verification_pending", "payment_submitted"].includes(p.status));
  const holdLeft = b.hold_expires_at.getTime() - Date.now();

  return (
    <>
      <PageHeader
        eyebrow={`Booking · ${b.event_title}`}
        title={b.code}
        description={
          <>
            <Pill status={b.status} label={BOOKING_STATUS[b.status as keyof typeof BOOKING_STATUS]} />{" "}
            {b.refund_status !== "none" && <Pill status={b.refund_status === "refunded" ? "refunded" : "refund_pending"} label={`Refund ${b.refund_status}`} />}{" "}
            <span className={s.faint}>Created {dateTime(b.created_at)}</span>
          </>
        }
        actions={
          <>
            {open && canPay && (
              <Link className={`${s.btn} ${s.primary}`} href={`/admin/payments/${open.id}`}>
                Review payment
              </Link>
            )}
            {canManage && b.status === "confirmed" && (
              <ActionForm action={resendConfirmationAction} submitLabel="Resend confirmation" variant="default" className={s.formActions}>
                <input type="hidden" name="booking_id" value={b.id} />
              </ActionForm>
            )}
            {canManage && !["cancelled", "expired", "rejected"].includes(b.status) && (
              <ActionDialog
                action={cancelBookingAction}
                trigger="Cancel booking"
                triggerVariant="danger"
                variant="danger"
                title={`Cancel ${b.code}?`}
                description={
                  b.status === "confirmed"
                    ? "Tickets are voided, seats go back on sale, and the payment is marked Refund pending. The customer is notified."
                    : "Held seats are released. Any submitted payment is marked rejected. The customer is notified."
                }
                submitLabel="Cancel booking"
              >
                <input type="hidden" name="booking_id" value={b.id} />
                <Field label="Reason (shown to the customer)">
                  <textarea className={s.input} name="reason" required minLength={3} maxLength={500} />
                </Field>
              </ActionDialog>
            )}
          </>
        }
      />

      {b.status === "awaiting_payment" && (
        <Notice tone="warn">
          Seats are held for this customer {holdLeft > 0 ? `for ${relative(b.hold_expires_at).replace("in ", "another ")}` : "until the next expiry check"}. They expire automatically if no UTR is submitted.
        </Notice>
      )}
      {b.late_payment && (
        <Notice tone="bad" title="Late payment">
          The customer submitted a UTR after the reservation expired. Review it on the payment page: confirm only if the money arrived and seats are still available; otherwise mark it for refund.
        </Notice>
      )}

      <div className={s.colsMain}>
        <div style={{ display: "grid", gap: 16, minWidth: 0 }}>
          <Panel title="Booking">
            <dl className={s.dl}>
              <div><dt>Event</dt><dd><Link href={`/admin/events/${b.event_id}?tab=sales`}>{b.event_title}</Link></dd></div>
              <div><dt>Ticket</dt><dd>{b.category}{b.admits > 1 ? ` · admits ${b.admits} each` : ""}</dd></div>
              <div><dt>Quantity</dt><dd>{b.quantity}</dd></div>
              <div><dt>Price each</dt><dd>{inr(b.unit_price_paise)}</dd></div>
              <div><dt>Total</dt><dd><b>{inr(b.amount_paise)}</b></dd></div>
              <div><dt>Hold expires</dt><dd>{dateTime(b.hold_expires_at)}</dd></div>
              {b.confirmed_at && <div><dt>Confirmed</dt><dd>{dateTime(b.confirmed_at)}</dd></div>}
              {b.cancelled_at && <div><dt>Cancelled</dt><dd>{dateTime(b.cancelled_at)} · {b.cancel_reason}</dd></div>}
              {Object.entries(b.extra ?? {}).map(([k, v]) => (
                <div key={k}><dt>{k.replace(/_/g, " ")}</dt><dd>{v}</dd></div>
              ))}
            </dl>
          </Panel>

          {canPay && (
            <Panel title="Payments" flush meta="Every attempt is kept">
              {payments.length === 0 ? (
                <Empty title="No payment records" />
              ) : (
                <div className={s.tableWrap}>
                  <table className={s.table} data-stack="true">
                    <thead>
                      <tr><th>Status</th><th>UTR</th><th className={s.num}>Amount</th><th>Submitted</th><th>Verified</th><th /></tr>
                    </thead>
                    <tbody>
                      {payments.map((p) => (
                        <tr key={p.id}>
                          <td data-primary="true">
                            <Pill status={p.status} label={PAYMENT_STATUS[p.status as keyof typeof PAYMENT_STATUS]} />
                            {p.rejection_reason && <span className={s.sub}>{p.rejection_reason}</span>}
                            {p.refund_reference && <span className={s.sub}>Refund ref {p.refund_reference}</span>}
                          </td>
                          <td data-label="UTR" className={s.mono}>{p.utr ?? "—"}</td>
                          <td data-label="Amount" className={s.num}>{inr(p.amount_paise)}</td>
                          <td data-label="Submitted">{dateTime(p.submitted_at)}</td>
                          <td data-label="Verified">{p.verified_at ? `${dateTime(p.verified_at)} · ${p.verified_by}` : "—"}</td>
                          <td data-label=""><Link className={`${s.btn} ${s.sm}`} href={`/admin/payments/${p.id}`}>Open</Link></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>
          )}

          <Panel title="Tickets" flush>
            {tickets.length === 0 ? (
              <Empty title="No tickets issued" body="Tickets are generated automatically when the payment is verified." />
            ) : (
              <ul className={s.feed}>
                {tickets.map((t) => (
                  <li key={t.code}>
                    <span className={s.mono}>{t.code}</span>
                    <Pill status={t.status} label={TICKET_STATUS[t.status as keyof typeof TICKET_STATUS]} />
                    <span className={s.sub}>{t.checked_in_at ? `Checked in ${dateTime(t.checked_in_at)} by ${t.by}` : `Ticket ${t.seq}`}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="History" meta="Newest first">
            {history.length ? (
              <ol className={s.timeline}>
                {history.map((h) => (
                  <li key={h.id}>
                    <span>{h.message}</span>
                    <time>{dateTime(h.created_at)}</time>
                  </li>
                ))}
              </ol>
            ) : (
              <Empty title="No history yet" />
            )}
          </Panel>
        </div>

        <div style={{ display: "grid", gap: 16, alignContent: "start", minWidth: 0 }}>
          <Panel title="Customer" actions={admin.permissions.has("customers.view") ? <Link className={`${s.btn} ${s.sm}`} href={`/admin/customers/${b.customer_id}`}>Profile</Link> : undefined}>
            <dl className={s.dl}>
              <div><dt>Name</dt><dd>{b.name}</dd></div>
              <div><dt>Email</dt><dd><a href={`mailto:${b.email}`}>{b.email}</a></dd></div>
              <div><dt>Mobile</dt><dd><a href={`tel:${b.phone}`}>{b.phone}</a></dd></div>
            </dl>
            {canManage && (
              <div className={s.field}>
                <span className={s.label}>Customer’s private booking link</span>
                <CopyText value={bookingUrl(b.code, existingBookingToken(b.id, b.access_hash))} />
                <span className={s.help}>Share only with this customer. It opens their booking, payment and tickets.</span>
              </div>
            )}
          </Panel>

          {canManage && b.refund_status === "pending" && canPay && (
            <Panel title="Record refund">
              <ActionForm action={markRefundedAction} submitLabel="Mark refunded">
                <input type="hidden" name="booking_id" value={b.id} />
                <Field label="Refund transaction reference" help="From your bank/UPI app after sending the money back.">
                  <input className={s.input} name="reference" required minLength={3} maxLength={80} />
                </Field>
              </ActionForm>
            </Panel>
          )}

          <Panel title="Internal notes" meta="Visible to admins only">
            {canManage && (
              <ActionForm action={addNoteAction} submitLabel="Add note" reset>
                <input type="hidden" name="entity_type" value="booking" />
                <input type="hidden" name="entity_id" value={b.id} />
                <textarea className={s.input} name="body" required maxLength={4000} placeholder="e.g. Customer called, will pay in cash at the door — not allowed, advised UPI." aria-label="Note" />
              </ActionForm>
            )}
            {notes.map((n) => (
              <div key={n.id} style={{ borderTop: "1px solid var(--a-line)", paddingTop: 10 }}>
                <p style={{ whiteSpace: "pre-wrap" }}>{n.body}</p>
                <span className={s.sub}>{n.by} · {dateTime(n.created_at)}</span>
              </div>
            ))}
            {!notes.length && !canManage && <p className={s.faint}>No notes.</p>}
          </Panel>

          <Panel title="Messages to customer" flush>
            {notifs.length ? (
              <ul className={s.feed}>
                {notifs.map((n) => (
                  <li key={n.id}>
                    <span>
                      {n.template_key.replace(/_/g, " ")} <span className={s.faint}>· {n.channel}</span>
                      {n.error && <span className={s.sub}>{n.error}</span>}
                    </span>
                    <Pill status={n.status} />
                  </li>
                ))}
              </ul>
            ) : (
              <Empty title="No messages" />
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
