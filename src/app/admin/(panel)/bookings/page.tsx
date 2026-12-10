import Link from "next/link";
import { requirePage } from "@/server/auth";
import { expireStaleHolds } from "@/server/bookings";
import { eventOptions, listBookings, PAGE_SIZE, type BookingFilters as F } from "@/server/queries";
import { dateTime, inr } from "@/lib/money";
import { BOOKING_STATUS, PAYMENT_STATUS } from "@/lib/status";
import { Empty, PageHeader, Pager, Panel, Pill, ui as s, withParams } from "@/components/admin/ui";
import { BookingFilters } from "@/components/admin/BookingFilters";
import { IDownload } from "@/components/admin/icons";

export const metadata = { title: "Bookings" };

export default async function BookingsPage({ searchParams }: { searchParams: Promise<F> }) {
  const admin = await requirePage("bookings.view");
  await expireStaleHolds();
  const sp = await searchParams;
  const [{ rows, total, page }, events] = await Promise.all([listBookings(sp), eventOptions()]);
  const cur = sp as Record<string, string | undefined>;
  const canExport = admin.permissions.has("data.export");
  const filtered = Object.entries(sp).some(([k, v]) => v && k !== "page" && k !== "sort");

  return (
    <>
      <PageHeader
        eyebrow="Operate"
        title="Bookings"
        description="Every reservation made on the website. Records are never deleted: cancelled and expired bookings stay for the history."
        actions={
          canExport ? (
            <a className={s.btn} href={withParams("/api/admin/export/bookings", cur, { page: undefined })}>
              <IDownload /> Export CSV
            </a>
          ) : undefined
        }
      />
      <BookingFilters base="/admin/bookings" sp={cur} events={events} />
      <Panel flush>
        {rows.length === 0 ? (
          <Empty
            title={filtered ? "No bookings match these filters" : "No bookings yet"}
            body={filtered ? "Try widening the date range or clearing a filter." : "When customers book on the website, they appear here instantly."}
          />
        ) : (
          <>
            <div className={s.tableWrap}>
              <table className={s.table} data-stack="true">
                <thead>
                  <tr>
                    <th>Booking</th>
                    <th>Customer</th>
                    <th>Event · ticket</th>
                    <th className={s.num}>Qty</th>
                    <th className={s.num}>Amount</th>
                    <th>Booking</th>
                    <th>Payment</th>
                    <th>UTR</th>
                    <th>Tickets</th>
                    <th>Created</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((b) => (
                    <tr key={b.id}>
                      <td data-primary="true">
                        <Link className={`${s.rowLink} ${s.mono}`} href={`/admin/bookings/${b.id}`}>
                          {b.code}
                        </Link>
                        {b.late_payment && <span className={s.tag} data-tone="bad" style={{ marginLeft: 6 }}>late</span>}
                      </td>
                      <td data-label="Customer">
                        {b.name}
                        <span className={s.sub}>
                          {b.email} · {b.phone}
                        </span>
                      </td>
                      <td data-label="Event">
                        {b.event_title}
                        <span className={s.sub}>{b.category}</span>
                      </td>
                      <td data-label="Qty" className={s.num}>{b.quantity}</td>
                      <td data-label="Amount" className={s.num}>{inr(b.amount_paise)}</td>
                      <td data-label="Booking">
                        <Pill status={b.status} label={BOOKING_STATUS[b.status as keyof typeof BOOKING_STATUS]} />
                        {b.refund_status !== "none" && <span className={s.sub}>Refund {b.refund_status}</span>}
                      </td>
                      <td data-label="Payment">
                        {b.payment_status ? <Pill status={b.payment_status} label={PAYMENT_STATUS[b.payment_status as keyof typeof PAYMENT_STATUS]} /> : "—"}
                        {b.verified_at && <span className={s.sub}>{dateTime(b.verified_at)}</span>}
                      </td>
                      <td data-label="UTR" className={s.mono}>{b.utr ?? "—"}</td>
                      <td data-label="Tickets">
                        {b.tickets_issued ? `${b.tickets_issued} issued${b.tickets_checked_in ? ` · ${b.tickets_checked_in} in` : ""}` : <span className={s.faint}>None</span>}
                      </td>
                      <td data-label="Created">{dateTime(b.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager base="/admin/bookings" params={cur} page={page} pageSize={PAGE_SIZE} total={total} />
          </>
        )}
      </Panel>
    </>
  );
}
