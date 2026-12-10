import Link from "next/link";
import { redirect } from "next/navigation";
import { requirePage } from "@/server/auth";
import { expireStaleHolds } from "@/server/bookings";
import { getOverview, getRecent, parseRange } from "@/server/analytics";
import { getSetting, paymentReady } from "@/server/settings";
import { inr, relative } from "@/lib/money";
import { BOOKING_STATUS, PAYMENT_STATUS } from "@/lib/status";
import { Empty, Notice, PageHeader, Panel, Pill, Stat, ui as s } from "@/components/admin/ui";
import { RangeFilter } from "@/components/admin/RangeFilter";
import { TimeChart } from "@/components/admin/charts";
import { BarList } from "@/components/admin/BarList";

export const metadata = { title: "Overview" };

type SP = Promise<{ range?: string; from?: string; to?: string }>;

export default async function Overview({ searchParams }: { searchParams: SP }) {
  const admin = await requirePage();
  if (!admin.permissions.has("dashboard.view")) redirect("/admin/checkin");
  // Housekeeping only: a slow database must not stop the dashboard from loading.
  await expireStaleHolds().catch((e) => console.error("[overview] expireStaleHolds failed:", e?.message ?? e));
  const range = parseRange(await searchParams);
  const [o, recent, pay] = await Promise.all([getOverview(range), getRecent(8), getSetting("payment")]);
  const failed = [...o.failed, ...recent.failed];
  const k = o.kpi;
  // If the summary query failed, show a dash rather than a misleading zero.
  const v = (x: React.ReactNode) => (o.failed.includes("summary") ? "—" : x);
  const money = admin.permissions.has("finance.view");
  const canPay = admin.permissions.has("payments.view");

  return (
    <>
      <PageHeader
        eyebrow={new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" }).format(new Date())}
        title={`Good ${greeting()}, ${admin.name.split(" ")[0]}.`}
        description="Every figure here is calculated from live booking and payment records."
      />

      {admin.role === "super_admin" && !paymentReady(pay) && (
        <Notice tone="warn" title="Online booking is switched off">
          Add the official merchant UPI ID, merchant name and QR code in{" "}
          <Link href="/admin/settings?tab=payment">Settings → Payments</Link>, then turn on “Accept payments”. Until then customers can’t book.
        </Notice>
      )}
      {canPay && (k.to_verify > 0 || k.late > 0) && (
        <Notice title={`${k.to_verify + k.late} payment${k.to_verify + k.late === 1 ? "" : "s"} waiting for you`}>
          {k.to_verify} awaiting verification{k.late ? `, ${k.late} late payment${k.late === 1 ? "" : "s"} to review` : ""}.{" "}
          <Link href="/admin/payments?status=review">Open the verification queue →</Link>
        </Notice>
      )}

      {failed.length > 0 && (
        <Notice tone="warn" title="Some figures couldn’t load">
          The database was slow to answer ({failed.join(", ")}), so those parts show zero or empty for now. Refresh the page in a moment.
        </Notice>
      )}

      <RangeFilter base="/admin" range={range} />

      <div className={s.stats} data-wide="true">
        {money && <Stat hero label="Verified revenue" value={v(inr(k.revenue))} hint={range.label} href="/admin/payments?status=verified" />}
        <Stat label="Bookings" value={v(k.bookings)} hint={range.label} href="/admin/bookings" />
        <Stat label="Confirmed" value={v(k.confirmed)} hint={range.label} href="/admin/bookings?status=confirmed" />
        <Stat label="Pending payment" value={v(k.pending)} hint="Right now" href="/admin/bookings?status=pending" />
        <Stat label="Expired" value={v(k.expired)} hint={range.label} href="/admin/bookings?status=expired" />
        <Stat label="Cancelled" value={v(k.cancelled)} hint={range.label} href="/admin/bookings?status=cancelled" />
        <Stat label="Customers" value={v(k.customers_total)} hint={`${k.customers_new} new · ${range.label.toLowerCase()}`} href="/admin/customers" />
        <Stat label="Published events" value={v(k.events_published)} hint={`${k.events_upcoming} upcoming`} href="/admin/events" />
        <Stat label="Tickets issued" value={v(k.tickets_sold)} hint={`${k.tickets_sold_all} all time`} />
        <Stat label="Seats still available" value={v(k.capacity_left)} hint="Upcoming events on sale" />
        {canPay && <Stat label="To verify" value={v(k.to_verify)} hint={k.late ? `+${k.late} late` : "Payment queue"} href="/admin/payments?status=review" />}
        {money && <Stat label="Refunds pending" value={v(k.refunds_pending)} href="/admin/payments?status=refund_pending" />}
      </div>

      <div className={s.cols2}>
        {money && (
          <Panel title="Revenue over time" meta={`Verified payments · ${range.label}`}>
            <TimeChart points={o.revenue} kind="area" format="inr" title="Verified revenue" />
          </Panel>
        )}
        <Panel title="Bookings over time" meta={`Bookings created · ${range.label}`}>
          <TimeChart points={o.bookingsByDay} kind="bars" format="count" title="Bookings" />
        </Panel>
        <Panel title="Tickets issued by event" meta={range.label}>
          {o.byEvent.length ? <BarList rows={o.byEvent} /> : <Empty title="No tickets issued in this period" />}
        </Panel>
        {canPay && (
          <Panel title="Payment status" meta={`Payment attempts created · ${range.label}`}>
            {o.byStatus.length ? (
              <BarList rows={o.byStatus.map((r) => ({ label: PAYMENT_STATUS[r.status as keyof typeof PAYMENT_STATUS] ?? r.status, value: r.value }))} />
            ) : (
              <Empty title="No payments in this period" />
            )}
          </Panel>
        )}
        <Panel title="New customers" meta={`First booking · ${range.label}`}>
          <TimeChart points={o.registrations} kind="bars" format="count" title="New customers" />
        </Panel>
      </div>

      <div className={s.cols3}>
        <Panel title="Recent bookings" flush actions={<Link className={`${s.btn} ${s.sm} ${s.ghost}`} href="/admin/bookings">All</Link>}>
          {recent.bookings.length ? (
            <ul className={s.feed}>
              {recent.bookings.map((b) => (
                <li key={b.id}>
                  <span>
                    <Link className={s.rowLink} href={`/admin/bookings/${b.id}`}>
                      {b.code}
                    </Link>{" "}
                    <span className={s.muted}>
                      · {b.name} · {b.quantity}× {b.title}
                    </span>
                  </span>
                  <time>{relative(b.created_at)}</time>
                  <span>
                    <Pill status={b.status} label={BOOKING_STATUS[b.status as keyof typeof BOOKING_STATUS]} />
                  </span>
                  <span className={s.mono}>{inr(b.amount_paise)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty title="No bookings yet" body="Bookings appear here the moment a customer reserves tickets." />
          )}
        </Panel>
        {canPay && (
          <Panel title="Payment activity" flush actions={<Link className={`${s.btn} ${s.sm} ${s.ghost}`} href="/admin/payments">All</Link>}>
            {recent.payments.length ? (
              <ul className={s.feed}>
                {recent.payments.map((p) => (
                  <li key={p.id}>
                    <span>
                      <Link className={s.rowLink} href={`/admin/payments/${p.id}`}>
                        {p.code}
                      </Link>{" "}
                      <span className={s.muted}>· {p.name}</span>
                    </span>
                    <time>{relative(p.at)}</time>
                    <span>
                      <Pill status={p.status} label={PAYMENT_STATUS[p.status as keyof typeof PAYMENT_STATUS]} />
                    </span>
                    <span className={s.mono}>{p.utr ?? "—"}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty title="No payment activity yet" />
            )}
          </Panel>
        )}
        <Panel
          title="Team activity"
          flush
          actions={admin.permissions.has("audit.view") ? <Link className={`${s.btn} ${s.sm} ${s.ghost}`} href="/admin/activity">Log</Link> : undefined}
        >
          {recent.activity.length ? (
            <ul className={s.feed}>
              {recent.activity.map((a) => (
                <li key={a.id}>
                  <span>
                    <span className={s.mono}>{a.action}</span>
                    <span className={s.sub}>
                      {a.actor}
                      {a.summary ? ` · ${a.summary}` : ""}
                    </span>
                  </span>
                  <time>{relative(a.created_at)}</time>
                </li>
              ))}
            </ul>
          ) : (
            <Empty title="No admin activity yet" />
          )}
        </Panel>
      </div>
    </>
  );
}

function greeting() {
  const h = Number(new Intl.DateTimeFormat("en-IN", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Kolkata" }).format(new Date()));
  return h < 12 ? "morning" : h < 17 ? "afternoon" : "evening";
}
