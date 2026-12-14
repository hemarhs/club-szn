"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/server/db";
import { authorize } from "@/server/auth";
import { addNote, bookingUrl, cancelBooking, markRefunded, rejectPayment, ticketsUrl, verifyPayment } from "@/server/bookings";
import { existingBookingToken } from "@/server/crypto";
import { audit } from "@/server/audit";
import { deliver, queue } from "@/server/notify";
import { UserError, run, type ActionResult } from "@/server/errors";
import { uuid } from "@/server/validators";
import { dateOnly } from "@/lib/money";

export async function verifyPaymentAction(fd: FormData): Promise<ActionResult<null>> {
  let msg = "Payment verified. Booking confirmed and tickets issued.";
  const r = await run(async () => {
    const admin = await authorize("payments.verify");
    const amount = z.string().trim().regex(/^\d{1,8}(?:\.\d{1,2})?$/, "Enter the amount received in rupees.").parse(fd.get("receivedAmount"));
    const [rupees, fraction = ""] = amount.split(".");
    const receivedPaise = Number(rupees) * 100 + Number(fraction.padEnd(2, "0"));
    const out = await verifyPayment(admin, uuid.parse(fd.get("payment_id")), receivedPaise, String(fd.get("note") ?? "").slice(0, 2000));
    if (out.already) msg = "This payment was already verified. Nothing was changed.";
    revalidatePath("/", "layout");
    return null;
  });
  return r.ok ? { ...r, message: msg } : r;
}

export async function rejectPaymentAction(fd: FormData): Promise<ActionResult<null>> {
  return run(async () => {
    const admin = await authorize("payments.verify");
    await rejectPayment(admin, uuid.parse(fd.get("payment_id")), {
      reason: String(fd.get("reason") ?? ""),
      resolution: z.enum(["close", "retry", "refund"]).parse(fd.get("resolution") ?? "close"),
    });
    revalidatePath("/", "layout");
    return null;
  }, "Payment rejected and the customer was notified (if email is configured).");
}

export async function cancelBookingAction(fd: FormData): Promise<ActionResult<null>> {
  return run(async () => {
    const admin = await authorize("bookings.manage");
    await cancelBooking(admin, uuid.parse(fd.get("booking_id")), String(fd.get("reason") ?? ""));
    revalidatePath("/", "layout");
    return null;
  }, "Booking cancelled. Seats were released.");
}

export async function markRefundedAction(fd: FormData): Promise<ActionResult<null>> {
  return run(async () => {
    const admin = await authorize("bookings.manage");
    if (!admin.permissions.has("payments.view")) throw new UserError("Recording refunds needs access to payments.", "forbidden");
    await markRefunded(admin, uuid.parse(fd.get("booking_id")), String(fd.get("reference") ?? ""));
    return null;
  }, "Refund recorded.");
}

export async function addNoteAction(fd: FormData): Promise<ActionResult<null>> {
  return run(async () => {
    const type = z.enum(["booking", "customer", "payment", "waitlist"]).parse(fd.get("entity_type"));
    const perm = type === "customer" ? "customers.manage" : type === "payment" ? "payments.verify" : type === "waitlist" ? "waitlist.manage" : "bookings.manage";
    const admin = await authorize(perm);
    await addNote(admin, type, uuid.parse(fd.get("entity_id")), String(fd.get("body") ?? ""));
    return null;
  }, "Note added.");
}

export async function resendConfirmationAction(fd: FormData): Promise<ActionResult<null>> {
  return run(async () => {
    const admin = await authorize("bookings.manage");
    const id = uuid.parse(fd.get("booking_id"));
    const sql = db();
    const [b] = await sql<{ id: string; code: string; access_hash: string; status: string; quantity: number; name: string; email: string; phone: string; title: string; starts_at: Date | null; category: string; hold_expires_at: Date; amount_paise: number }[]>`
      select b.id, b.code, b.access_hash, b.status, b.quantity, coalesce(b.extra->>'Buyer name', c.name) as name, coalesce(b.receipt_email, c.email) as email, coalesce(b.extra->>'Buyer phone', c.phone) as phone, e.title, e.starts_at, t.name as category, b.hold_expires_at, b.amount_paise
        from bookings b join customers c on c.id = b.customer_id join events e on e.id = b.event_id join ticket_categories t on t.id = b.ticket_category_id
       where b.id = ${id}`;
    if (!b) throw new UserError("Booking not found.", "not-found");
    const token = existingBookingToken(b.id, b.access_hash);
    let ids: string[];
    if (b.status === "confirmed") {
      ids = await queue(sql, "payment_verified", { email: b.email, phone: b.phone }, {
        customerName: b.name,
        bookingCode: b.code,
        quantity: b.quantity,
        ticketCategory: b.category,
        eventTitle: b.title,
        eventDate: b.starts_at ? dateOnly(b.starts_at, { weekday: true }) : "date to be announced",
        ticketsUrl: ticketsUrl(b.code, token),
      }, b.id);
    } else {
      throw new UserError("Only confirmed bookings have tickets to resend.", "invalid-state");
    }
    await audit(sql, admin, { action: "booking.confirmation_resent", entityType: "booking", entityId: b.id, summary: b.code });
    await deliver(ids);
    const [n] = await sql<{ status: string; error: string | null }[]>`select status, error from notifications where id = ${ids[0] ?? null}`;
    if (!n) throw new UserError("The confirmation template is turned off in Notifications.", "disabled");
    if (n.status !== "sent") throw new UserError(`Not sent: ${n.error ?? n.status}. Share the customer link instead: ${bookingUrl(b.code, token)}`, "not-sent");
    return null;
  }, "Confirmation email sent.");
}
