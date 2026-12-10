import { authorize } from "@/server/auth";
import { audit } from "@/server/audit";
import { db } from "@/server/db";
import { listBookings, listPayments, toCsv, type BookingFilters } from "@/server/queries";
import { listCustomers, listWaitlist } from "@/server/queries2";
import { requestMeta } from "@/server/request";
import { BOOKING_STATUS, PAYMENT_STATUS, WAITLIST_STATUS } from "@/lib/status";
import type { Permission } from "@/lib/permissions";

const iso = (d: Date | null) =>
  d ? new Intl.DateTimeFormat("en-IN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Kolkata", hourCycle: "h23" }).format(d) : "";
const rupees = (p: number) => (p / 100).toFixed(2);

const NEED: Record<string, Permission> = {
  bookings: "bookings.view",
  payments: "payments.view",
  customers: "customers.view",
  waitlist: "waitlist.manage",
};

/** CSV exports (open in Excel/Google Sheets). Same filters as the on-screen table. Every export is logged. */
export async function GET(req: Request, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  const need = NEED[kind];
  if (!need) return new Response("Not found", { status: 404 });
  let admin;
  try {
    await authorize(need);
    admin = await authorize("data.export");
  } catch {
    return new Response("Your role can't export this data.", { status: 403 });
  }
  const f = Object.fromEntries(new URL(req.url).searchParams) as BookingFilters;
  let csv = "";
  let count = 0;
  if (kind === "bookings") {
    const { rows } = await listBookings(f, { all: true });
    count = rows.length;
    csv = toCsv(
      ["Booking ID", "Created (IST)", "Customer", "Email", "Mobile", "Event", "Ticket", "Qty", "Amount (INR)", "Booking status", "Payment status", "UTR", "Verified (IST)", "Tickets issued", "Checked in", "Refund"],
      rows.map((b) => [
        b.code, iso(b.created_at), b.name, b.email, b.phone, b.event_title, b.category, b.quantity, rupees(b.amount_paise),
        BOOKING_STATUS[b.status as keyof typeof BOOKING_STATUS] ?? b.status,
        b.payment_status ? (PAYMENT_STATUS[b.payment_status as keyof typeof PAYMENT_STATUS] ?? b.payment_status) : "",
        b.utr, iso(b.verified_at), b.tickets_issued, b.tickets_checked_in, b.refund_status,
      ]),
    );
  } else if (kind === "payments") {
    const { rows } = await listPayments(f, { all: true });
    count = rows.length;
    csv = toCsv(
      ["Booking ID", "Customer", "Email", "Mobile", "Event", "Amount (INR)", "Method", "UTR", "Status", "Submitted (IST)", "Verified (IST)", "Verified by", "Late"],
      rows.map((p) => [
        p.code, p.name, p.email, p.phone, p.event_title, rupees(p.amount_paise), "UPI QR (manual)", p.utr,
        PAYMENT_STATUS[p.status as keyof typeof PAYMENT_STATUS] ?? p.status, iso(p.submitted_at), iso(p.verified_at), p.verified_by, p.late_payment ? "yes" : "",
      ]),
    );
  } else if (kind === "customers") {
    const { rows } = await listCustomers(f, { all: true });
    count = rows.length;
    csv = toCsv(
      ["Name", "Email", "Mobile", "Bookings", "Confirmed", "Verified spend (INR)", "Last booking (IST)", "First seen (IST)"],
      rows.map((c) => [c.name, c.email, c.phone, c.bookings, c.confirmed, rupees(Number(c.spend)), iso(c.last_booking_at), iso(c.created_at)]),
    );
  } else {
    const { rows } = await listWaitlist(f, { all: true });
    count = rows.length;
    csv = toCsv(
      ["Position", "Event", "Ticket preference", "Name", "Email", "Mobile", "Tickets wanted", "Status", "Joined (IST)"],
      rows.map((w) => [w.position, w.event_title, w.category, w.name, w.email, w.phone, w.quantity, WAITLIST_STATUS[w.status as keyof typeof WAITLIST_STATUS] ?? w.status, iso(w.created_at)]),
    );
  }
  const { ip } = await requestMeta();
  await audit(db(), admin, { action: "data.exported", entityType: kind, summary: `${count} ${kind} rows`, after: f, ip });
  const stamp = new Date().toISOString().slice(0, 10);
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="clubszn-${kind}-${stamp}.csv"`,
      "cache-control": "no-store",
    },
  });
}
