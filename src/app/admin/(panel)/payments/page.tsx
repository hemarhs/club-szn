import Link from "next/link";
import { requirePage } from "@/server/auth";
import { expireStaleHolds } from "@/server/bookings";
import { eventOptions, listPayments, PAGE_SIZE, type BookingFilters as F } from "@/server/queries";
import { db } from "@/server/db";
import { dateTime, inr } from "@/lib/money";
import { PAYMENT_STATUS } from "@/lib/status";
import { Empty, Notice, PageHeader, Pager, Panel, Pill, Stat, ui as s, withParams } from "@/components/admin/ui";
import { BookingFilters } from "@/components/admin/BookingFilters";
import { IDownload } from "@/components/admin/icons";

export const metadata = { title: "Payments" };

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<F> }) {
  const admin = await requirePage("payments.view");
  await expireStaleHolds();
  const sp = await searchParams;
  const [{ rows, total, page }, events, [counts]] = await Promise.all([
    listPayments(sp),
    eventOptions(),
    db()<{ pending: number; late: number; verified_today: number; refund: number }[]>`
      select count(*) filter (where status = 'verification_pending')::int as pending,
             count(*) filter (where status = 'payment_submitted')::int as late,
             count(*) filter (where status = 'verified' and verified_at >= date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata')::int as verified_today,
             count(*) filter (where status = 'refund_pending')::int as refund
        from payments`,
  ]);
  const cur = sp as Record<string, string | undefined>;

  return (
    <>
      <PageHeader
        eyebrow="Operate"
        title="Payments"
        description="UPI payments are verified by hand against the merchant account. Only verified payments count as revenue."
        actions={
          admin.permissions.has("data.export") ? (
            <a className={s.btn} href={withParams("/api/admin/export/payments", cur, { page: undefined })}>
              <IDownload /> Export CSV
            </a>
          ) : undefined
        }
      />
      <div className={s.stats}>
        <Stat label="Awaiting verification" value={counts.pending} href="/admin/payments?status=verification_pending" hero={counts.pending > 0} />
        <Stat label="Late payments to review" value={counts.late} href="/admin/payments?status=payment_submitted" />
        <Stat label="Verified today" value={counts.verified_today} href="/admin/payments?status=verified" />
        <Stat label="Refunds pending" value={counts.refund} href="/admin/payments?status=refund_pending" />
      </div>
      {sp.status === "review" && (
        <Notice>Oldest first. Open each payment, find the UTR in the merchant UPI/bank statement, check the amount, then verify or reject.</Notice>
      )}
      <BookingFilters base="/admin/payments" sp={cur} events={events} statusOptions="payment" />
      <Panel flush>
        {rows.length === 0 ? (
          <Empty title={sp.status === "review" ? "Nothing to verify" : "No payments match"} body={sp.status === "review" ? "You're all caught up." : "Try a different filter."} />
        ) : (
          <>
            <div className={s.tableWrap}>
              <table className={s.table} data-stack="true">
                <thead>
                  <tr>
                    <th>Booking</th>
                    <th>Customer</th>
                    <th>Event</th>
                    <th className={s.num}>Expected</th>
                    <th>Method</th>
                    <th>UTR</th>
                    <th>Status</th>
                    <th>Submitted</th>
                    <th>Verified by</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((p) => (
                    <tr key={p.id}>
                      <td data-primary="true">
                        <Link className={`${s.rowLink} ${s.mono}`} href={`/admin/payments/${p.id}`}>{p.code}</Link>
                        {p.late_payment && <span className={s.tag} data-tone="bad" style={{ marginLeft: 6 }}>late</span>}
                      </td>
                      <td data-label="Customer">
                        {p.name}
                        <span className={s.sub}>{p.phone}</span>
                      </td>
                      <td data-label="Event">{p.event_title}</td>
                      <td data-label="Expected" className={s.num}>{inr(p.amount_paise)}</td>
                      <td data-label="Method"><span className={s.tag}>UPI QR · manual</span></td>
                      <td data-label="UTR" className={s.mono}>
                        {p.utr ?? "—"}
                        {p.has_screenshot && <span className={s.sub}>+ screenshot</span>}
                      </td>
                      <td data-label="Status"><Pill status={p.status} label={PAYMENT_STATUS[p.status as keyof typeof PAYMENT_STATUS]} /></td>
                      <td data-label="Submitted">{dateTime(p.submitted_at ?? p.created_at)}</td>
                      <td data-label="Verified by">{p.verified_by ? <>{p.verified_by}<span className={s.sub}>{dateTime(p.verified_at)}</span></> : "—"}</td>
                      <td data-label="">
                        <Link className={`${s.btn} ${s.sm} ${["verification_pending", "payment_submitted"].includes(p.status) ? s.primary : ""}`} href={`/admin/payments/${p.id}`}>
                          {["verification_pending", "payment_submitted"].includes(p.status) ? "Review" : "Open"}
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager base="/admin/payments" params={cur} page={page} pageSize={PAGE_SIZE} total={total} />
          </>
        )}
      </Panel>
    </>
  );
}
