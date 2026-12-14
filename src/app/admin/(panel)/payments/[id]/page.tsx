import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requirePage } from "@/server/auth";
import { db } from "@/server/db";
import { getSetting } from "@/server/settings";
import { dateTime, inr } from "@/lib/money";
import { BOOKING_STATUS, PAYMENT_STATUS } from "@/lib/status";
import { ActionDialog, ActionForm } from "@/components/admin/ActionForm";
import { Field, Notice, PageHeader, Panel, Pill, ui as s } from "@/components/admin/ui";
import { addNoteAction, rejectPaymentAction, verifyPaymentAction } from "@/app/admin/actions/bookings";

export const metadata = { title: "Payment" };

export default async function PaymentDetail({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requirePage("payments.view");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const sql = db();
  const [p] = await sql<
    {
      id: string;
      status: string;
      amount_paise: number;
      utr: string | null;
      payer_name: string | null;
      screenshot_path: string | null;
      submitted_at: Date | null;
      verified_at: Date | null;
      verified_by: string | null;
      rejected_at: Date | null;
      rejected_by: string | null;
      rejection_reason: string | null;
      refund_reference: string | null;
      created_at: Date;
      booking_id: string;
      code: string;
      booking_status: string;
      inventory_state: string;
      late_payment: boolean;
      hold_expires_at: Date;
      quantity: number;
      name: string;
      email: string;
      phone: string;
      event_title: string;
      category: string;
      left: number;
    }[]
  >`
    select p.*, va.name as verified_by, ra.name as rejected_by, b.code, b.status as booking_status, b.inventory_state,
           b.late_payment, b.hold_expires_at, b.quantity, coalesce(b.extra->>'Buyer name', c.name) as name, coalesce(b.receipt_email, c.email) as email, coalesce(b.extra->>'Buyer phone', c.phone) as phone, e.title as event_title, t.name as category,
           greatest(t.capacity - t.reserved - t.sold, 0)::int as left
      from payments p join bookings b on b.id = p.booking_id join customers c on c.id = b.customer_id
      join events e on e.id = b.event_id join ticket_categories t on t.id = b.ticket_category_id
      left join admin_users va on va.id = p.verified_by left join admin_users ra on ra.id = p.rejected_by
     where p.id = ${id}`;
  if (!p) notFound();
  const [notes, dupes, pay] = await Promise.all([
    sql<{ id: number; body: string; created_at: Date; by: string }[]>`
      select n.id, n.body, n.created_at, a.name as by from admin_notes n join admin_users a on a.id = n.admin_id
       where n.entity_type = 'payment' and n.entity_id = ${id} order by n.created_at desc`,
    p.utr
      ? sql<{ id: string; code: string; status: string }[]>`
          select p2.id, b.code, p2.status from payments p2 join bookings b on b.id = p2.booking_id
           where upper(p2.utr) = upper(${p.utr}) and p2.id <> ${id}`
      : Promise.resolve([]),
    getSetting("payment"),
  ]);
  const reviewable = ["verification_pending", "payment_submitted"].includes(p.status);
  const canVerify = admin.permissions.has("payments.verify");
  const late = p.status === "payment_submitted" || p.late_payment;
  const noSeats = late && p.inventory_state === "released" && p.left < p.quantity;

  return (
    <>
      <PageHeader
        eyebrow={`Payment · ${p.event_title}`}
        title={`${inr(p.amount_paise)} · ${p.code}`}
        description={
          <>
            <Pill status={p.status} label={PAYMENT_STATUS[p.status as keyof typeof PAYMENT_STATUS]} />{" "}
            <span className={s.faint}>Booking is {BOOKING_STATUS[p.booking_status as keyof typeof BOOKING_STATUS]?.toLowerCase()}</span>
          </>
        }
        actions={<Link className={s.btn} href={`/admin/bookings/${p.booking_id}`}>Open booking</Link>}
      />

      {late && reviewable && (
        <Notice tone="bad" title="Late payment: the reservation had expired">
          The customer submitted this UTR after their hold ran out, so the seats were released. Only verify if the money is in the merchant account
          {noSeats ? ". There are not enough seats left right now, so verifying will fail: reject with refund, or raise capacity first." : ` and ${p.left} seat(s) are still free (${p.quantity} needed).`}
        </Notice>
      )}
      {dupes.length > 0 && (
        <Notice tone="warn" title="This UTR appears on another payment">
          {dupes.map((d) => (
            <span key={d.id}>
              <Link href={`/admin/payments/${d.id}`}>{d.code}</Link> ({PAYMENT_STATUS[d.status as keyof typeof PAYMENT_STATUS]}){" "}
            </span>
          ))}
        </Notice>
      )}

      <div className={s.colsMain}>
        <div style={{ display: "grid", gap: 16, minWidth: 0 }}>
          <Panel title="Compare with your UPI / bank statement">
            <dl className={s.dl}>
              <div><dt>Amount expected</dt><dd><b style={{ fontSize: 18 }}>{inr(p.amount_paise, { decimals: true })}</b></dd></div>
              <div><dt>UTR / UPI reference</dt><dd className={s.mono} style={{ fontSize: 16 }}>{p.utr ?? "Not submitted"}</dd></div>
              <div><dt>Paid to</dt><dd>{pay.merchantName ?? "—"} · {pay.upiId ?? "—"}</dd></div>
              <div><dt>Payer name (as entered)</dt><dd>{p.payer_name ?? "—"}</dd></div>
              <div><dt>Submitted</dt><dd>{dateTime(p.submitted_at)}</dd></div>
              <div><dt>Hold expired</dt><dd>{dateTime(p.hold_expires_at)}</dd></div>
              <div><dt>Method</dt><dd>UPI QR · manual verification</dd></div>
              {p.verified_at && <div><dt>Verified</dt><dd>{dateTime(p.verified_at)} by {p.verified_by}</dd></div>}
              {p.rejected_at && <div><dt>Rejected</dt><dd>{dateTime(p.rejected_at)} by {p.rejected_by}: {p.rejection_reason}</dd></div>}
              {p.refund_reference && <div><dt>Refund reference</dt><dd>{p.refund_reference}</dd></div>}
            </dl>
            <p className={s.help}>
              Match the UTR and the exact amount in the merchant’s UPI app or bank statement. The screenshot (if any) is supporting information only and can be faked.
            </p>
          </Panel>

          {p.screenshot_path && (
            <Panel title="Customer’s screenshot" meta="Supporting only: never proof of payment">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/admin/payments/${p.id}/screenshot`} alt="Payment screenshot submitted by the customer" style={{ maxWidth: "100%", maxHeight: 560, objectFit: "contain", borderRadius: 4 }} />
            </Panel>
          )}

          {reviewable && canVerify && (
            <Panel title="Decision">
              <div className={s.formActions}>
                <ActionDialog
                  action={verifyPaymentAction}
                  trigger="Verify payment"
                  triggerVariant="success"
                  variant="success"
                  disabled={noSeats}
                  title={`Verify ${inr(p.amount_paise)} for ${p.code}?`}
                  description={`Confirm you found UTR ${p.utr} for exactly ${inr(p.amount_paise, { decimals: true })} in the merchant account. This confirms the booking, issues ${p.quantity} ticket(s) and emails the customer.`}
                  submitLabel="Yes, verify and issue tickets"
                >
                  <input type="hidden" name="payment_id" value={p.id} />
                  <Field label="Amount received on your statement (₹)">
                    <input className={s.input} type="number" name="receivedAmount" inputMode="decimal" min="0" step="0.01" required />
                  </Field>
                  <Field label="Internal note (optional)">
                    <input className={s.input} name="note" maxLength={2000} placeholder="e.g. Matched in HDFC statement" />
                  </Field>
                </ActionDialog>
                <ActionDialog
                  action={rejectPaymentAction}
                  trigger="Reject"
                  triggerVariant="danger"
                  variant="danger"
                  title="Reject this payment?"
                  description="No tickets are issued. The customer is told the reason."
                  submitLabel="Reject payment"
                >
                  <input type="hidden" name="payment_id" value={p.id} />
                  <Field label="Reason (shown to the customer)">
                    <textarea className={s.input} name="reason" required minLength={3} maxLength={500} placeholder="We couldn't find this UTR in our account." />
                  </Field>
                  <Field label="What happens next">
                    <select className={s.input} name="resolution" defaultValue={late ? "refund" : "retry"}>
                      {!late && <option value="retry">Ask for a corrected UTR (keeps seats held for 15 more minutes)</option>}
                      <option value="close">Close the booking and release the seats</option>
                      <option value="refund">Money was received: close and mark refund pending</option>
                    </select>
                  </Field>
                </ActionDialog>
              </div>
            </Panel>
          )}
          {reviewable && !canVerify && <Notice tone="warn">Your role can see payments but not verify them.</Notice>}
        </div>

        <div style={{ display: "grid", gap: 16, alignContent: "start", minWidth: 0 }}>
          <Panel title="Booking">
            <dl className={s.dl}>
              <div><dt>Booking</dt><dd><Link href={`/admin/bookings/${p.booking_id}`}>{p.code}</Link></dd></div>
              <div><dt>Event</dt><dd>{p.event_title}</dd></div>
              <div><dt>Ticket</dt><dd>{p.quantity} × {p.category}</dd></div>
              <div><dt>Customer</dt><dd>{p.name}</dd></div>
              <div><dt>Email</dt><dd>{p.email}</dd></div>
              <div><dt>Mobile</dt><dd>{p.phone}</dd></div>
            </dl>
          </Panel>
          <Panel title="Internal notes">
            {canVerify && (
              <ActionForm action={addNoteAction} submitLabel="Add note" reset>
                <input type="hidden" name="entity_type" value="payment" />
                <input type="hidden" name="entity_id" value={p.id} />
                <textarea className={s.input} name="body" required maxLength={4000} aria-label="Note" />
              </ActionForm>
            )}
            {notes.map((n) => (
              <div key={n.id} style={{ borderTop: "1px solid var(--a-line)", paddingTop: 10 }}>
                <p style={{ whiteSpace: "pre-wrap" }}>{n.body}</p>
                <span className={s.sub}>{n.by} · {dateTime(n.created_at)}</span>
              </div>
            ))}
          </Panel>
        </div>
      </div>
    </>
  );
}
