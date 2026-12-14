import "server-only";
import { checkoutEmail, verifyCheckoutCode } from "./checkout-verification";
import { z } from "zod";
import { isInstagramField } from "@/features/booking/types";
import { db, jsonb, type Sql, type Tx } from "./db";
import crypto from "node:crypto";
import { bookingToken, existingBookingToken, randomCode, sha256, safeEqual } from "./crypto";
import { audit, bookingHistory } from "./audit";
import { deliver, notifyAdmins, queue } from "./notify";
import { getSetting, paymentReady } from "./settings";
import { rateLimit, requestMeta, siteUrl } from "./request";
import { UserError, pgCode, pgConstraint } from "./errors";
import type { AdminSession } from "./auth";
import { dateOnly, dateTime, inr } from "@/lib/money";

/* =====================================================================
 *  Booking + manual UPI payment lifecycle
 *
 *  awaiting_payment ──(UTR before hold ends)──▶ payment_submitted ──verify──▶ confirmed (+ tickets)
 *        │                                              │
 *        │ hold ends (expire_stale_holds)               └─reject──▶ rejected  (or back to awaiting_payment
 *        ▼                                                                    with a fresh hold, if the
 *     expired ──(late UTR)──▶ expired + late payment flagged for review       admin asks for a corrected UTR)
 *
 *  Inventory: ticket_categories.reserved / sold, guarded by a CHECK
 *  constraint (reserved + sold <= capacity) and conditional UPDATEs, so
 *  concurrent bookings cannot oversell. bookings.inventory_state records
 *  where a booking's seats are counted, which makes every transition
 *  release or convert seats exactly once.
 * ===================================================================== */

export const phoneSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s()-]/g, ""))
  .pipe(z.string().regex(/^(\+91)?[6-9]\d{9}$/, "Enter a valid 10-digit Indian mobile number"))
  .transform((v) => (v.startsWith("+91") ? v : `+91${v}`));

export const bookingInput = z.object({
  eventSlug: z.string().trim().min(1).max(120),
  categoryId: z.uuid("Choose a ticket category"),
  quantity: z.coerce.number().int("Choose how many tickets").min(1, "Choose at least 1 ticket").max(50),
  name: z.string().trim().min(2, "Enter your full name").max(80, "Name is too long"),
  email: checkoutEmail,
  instagram: z.string().trim().regex(/^@?[A-Za-z0-9._]{1,30}$/, "Enter your Instagram username").transform(v => "@" + v.replace(/^@/, "")),
  phone: phoneSchema,
  extra: z.record(z.string(), z.string().trim().max(300)).default({}),
  challenge: z.string().min(1, "Request a verification code first").max(120),
  otp: z.string().regex(/^\d{6}$/, "Enter the six-digit email code"),
  consent: z.literal(true, { error: "Please accept the booking terms" }),
});
export type BookingInput = z.input<typeof bookingInput>;

export const utrSchema = z.string().regex(/^[0-9]{6,35}$/, "Enter a UPI transaction reference of 6 to 35 digits.");
const payerNameSchema = z.string().trim().min(1, "Enter the name on the paying UPI account.").max(80);

export function bookingUrl(code: string, token: string) {
  return `${siteUrl()}/booking/${code}?k=${token}`;
}
export function ticketsUrl(code: string, token: string) {
  return `${siteUrl()}/booking/${code}/tickets?k=${token}`;
}

/** Releases every hold whose time is up. Safe to call concurrently and often. */
export async function expireStaleHolds(sql: Sql = db()) {
  const rows = await sql<{ booking_id: string }[]>`select booking_id from expire_stale_holds()`;
  if (!rows.length) return 0;
  const ids = rows.map((r) => r.booking_id);
  const details = await sql<{ id: string; code: string; access_hash: string; name: string; email: string; title: string }[]>`
    select b.id, b.code, b.access_hash, coalesce(b.extra->>'Buyer name', c.name) as name, coalesce(b.receipt_email, c.email) as email, e.title from bookings b
      join customers c on c.id = b.customer_id join events e on e.id = b.event_id
     where b.id = any(${ids}::uuid[])`;
  const pay = await getSetting("payment", sql);
  const notifIds: string[] = [];
  for (const d of details) {
    notifIds.push(
      ...(await queue(
        sql,
        "booking_expired",
        { email: d.email },
        { customerName: d.name, bookingCode: d.code, eventTitle: d.title, supportContact: supportContact(pay), bookingUrl: bookingUrl(d.code, existingBookingToken(d.id, d.access_hash)) },
        d.id,
      )),
    );
  }
  await deliver(notifIds);
  return rows.length;
}

function supportContact(p: { supportPhone: string | null; supportEmail: string | null }) {
  return [p.supportPhone, p.supportEmail].filter(Boolean).join(" · ") || "via the contact page on our website";
}

async function newBookingCode(tx: Tx) {
  for (let i = 0; i < 5; i++) {
    const code = `SZN-${randomCode(6)}`;
    const [hit] = await tx`select 1 from bookings where code = ${code}`;
    if (!hit) return code;
  }
  throw new Error("Could not allocate booking code");
}

export type PublicBookingCategory = {
  id: string;
  event_id: string;
  name: string;
  price_paise: number;
  admits: number;
  capacity: number;
  reserved: number;
  sold: number;
  is_active: boolean;
};

/* ---------------------------------------------------------------- create */

export async function createBooking(raw: unknown) {
  const input = bookingInput.parse(raw);
  const { ip, userAgent } = await requestMeta();
  if (!(await rateLimit(`booking:${ip}`, 8, 600)).allowed) {
    throw new UserError("Too many booking attempts from this connection. Please wait a few minutes.", "rate-limited");
  }
  const sql = db();
  const idempotencyKey = await verifyCheckoutCode(input.email, input.eventSlug, input.challenge, input.otp);
  await expireStaleHolds(sql);

  const pay = await getSetting("payment");
  if (!paymentReady(pay)) {
    throw new UserError("Online booking isn't open yet. Please check back soon.", "payments-off");
  }

  const bookingId = crypto.randomUUID();
  const token = bookingToken(bookingId);
  let result: { id: string; code: string; holdExpiresAt: Date; amount: number; customerEmail: string };
  try {
    result = await sql.begin(async (tx) => {
      const [event] = await tx<
        {
          id: string;
          title: string;
          booking_mode: string;
          booking_opens_at: Date | null;
          booking_closes_at: Date | null;
          starts_at: Date | null;
          max_per_booking: number;
          extra_fields: { key: string; label: string; required?: boolean }[];
        }[]
      >`
        select id, title, booking_mode, booking_opens_at, booking_closes_at, starts_at, max_per_booking, extra_fields
          from events
         where slug = ${input.eventSlug} and status = 'published' and (publish_at is null or publish_at <= now())`;
      if (!event) throw new UserError("This event isn't available for booking.", "unavailable");
      if (event.booking_mode !== "tickets") throw new UserError("Booking isn't open for this event.", "closed");
      const now = Date.now();
      if (event.booking_opens_at && event.booking_opens_at.getTime() > now) {
        throw new UserError(`Booking opens on ${dateTime(event.booking_opens_at)}.`, "not-open");
      }
      const closes = event.booking_closes_at ?? event.starts_at;
      if (closes && closes.getTime() <= now) throw new UserError("Booking for this event has closed.", "closed");
      if (input.quantity > event.max_per_booking) {
        throw new UserError(`You can book up to ${event.max_per_booking} tickets at a time.`, "too-many");
      }
      for (const f of event.extra_fields ?? []) {
        if (f.required && !isInstagramField(f) && !input.extra[f.key]) throw new UserError(`Please fill in "${f.label}".`, "validation");
      }
      const allowedExtra = Object.fromEntries(
        (event.extra_fields ?? []).filter((f) => !isInstagramField(f) && input.extra[f.key]).map((f) => [f.key, input.extra[f.key]]),
      );

      const [cat] = await tx<{ id: string; name: string; price_paise: number; is_active: boolean }[]>`
        select id, name, price_paise, is_active from ticket_categories where id = ${input.categoryId} and event_id = ${event.id}`;
      if (!cat || !cat.is_active) throw new UserError("That ticket category isn't available.", "unavailable");

      // Atomic reservation: succeeds only if enough seats are free right now.
      const [held] = await tx`
        update ticket_categories set reserved = reserved + ${input.quantity}, updated_at = now()
         where id = ${cat.id} and capacity - reserved - sold >= ${input.quantity}
        returning capacity - reserved - sold as left_after`;
      if (!held) {
        const [left] = await tx<{ left: number }[]>`
          select greatest(capacity - reserved - sold, 0)::int as left from ticket_categories where id = ${cat.id}`;
        throw new UserError(
          left.left > 0
            ? `Only ${left.left} ${left.left === 1 ? "ticket is" : "tickets are"} left in ${cat.name}.`
            : `${cat.name} is sold out right now.`,
          "sold-out",
          { left: left.left },
        );
      }

      const [customer] = await tx<{ id: string }[]>`
        insert into customers (name, email, phone) values (${input.name}, ${input.email}, ${input.phone})
        on conflict (lower(email)) do update set
          name = case when customers.auth_user_id is null then excluded.name else customers.name end,
          phone = case when customers.auth_user_id is null then excluded.phone else customers.phone end,
          updated_at = now()
        returning id`;

      const code = await newBookingCode(tx);
      const amount = cat.price_paise * input.quantity; // computed on the server, never from the browser
      const holdMinutes = Math.min(Math.max(Number(pay.holdMinutes) || 5, 2), 60);
      // Keep the details for this purchase even if the same address books for someone else later.
      const details = { ...allowedExtra, "Buyer name": input.name, "Buyer phone": input.phone, Instagram: input.instagram };
      const [b] = await tx<{ id: string; hold_expires_at: Date }[]>`
        insert into bookings (id, code, access_hash, idempotency_key, event_id, ticket_category_id, customer_id,
                              quantity, unit_price_paise, amount_paise, hold_expires_at, extra, receipt_email)
        values (${bookingId}, ${code}, ${sha256(token)}, ${idempotencyKey}, ${event.id}, ${cat.id}, ${customer.id},
                ${input.quantity}, ${cat.price_paise}, ${amount},
                now() + make_interval(mins => ${holdMinutes}), ${jsonb(details)}::jsonb, ${input.email})
        returning id, hold_expires_at`;
      await tx`insert into payments (booking_id, amount_paise) values (${b.id}, ${amount})`;
      await bookingHistory(tx, b.id, "created", `Booking created. ${input.quantity} × ${cat.name} held for ${holdMinutes} minutes.`);
      await tx`
        insert into audit_logs (actor, action, entity_type, entity_id, summary, ip)
        values ('customer', 'booking.created', 'booking', ${b.id}, ${`${code} · ${input.quantity} × ${cat.name} · ${inr(amount)}`}, ${ip})`;
      const ids = await queue(
        tx,
        "booking_created",
        { email: input.email, phone: input.phone },
        {
          customerName: input.name,
          bookingCode: code,
          quantity: input.quantity,
          ticketCategory: cat.name,
          eventTitle: event.title,
          amount: inr(amount),
          holdExpiresAt: dateTime(b.hold_expires_at),
          bookingUrl: bookingUrl(code, token),
        },
        b.id,
      );
      void userAgent;
      return { id: b.id, code, holdExpiresAt: b.hold_expires_at, amount, customerEmail: input.email, notif: ids };
    }).then(async (r) => {
      await deliver((r as { notif: string[] }).notif);
      return r;
    });
  } catch (e) {
    if (pgCode(e) === "23505" && pgConstraint(e) === "bookings_idempotency_key_key") {
      throw new UserError("This booking was already submitted. Check your email for the payment link.", "duplicate");
    }
    if (pgCode(e) === "23514" && pgConstraint(e) === "ticket_inventory_within_capacity") {
      throw new UserError("Those tickets were just taken. Please choose a smaller quantity.", "sold-out");
    }
    throw e;
  }
  return { code: result.code, token };
}

/* ------------------------------------------------------- customer access */

export type CustomerBooking = Awaited<ReturnType<typeof getCustomerBooking>>;

export async function getCustomerBooking(code: string, token: string) {
  if (!/^SZN-[A-Z0-9]{6}$/.test(code) || !token || token.length > 64) return null;
  const sql = db();
  await expireStaleHolds(sql);
  const [b] = await sql<
    {
      id: string;
      code: string;
      access_hash: string;
      status: string;
      quantity: number;
      amount_paise: number;
      unit_price_paise: number;
      hold_expires_at: Date;
      late_payment: boolean;
      created_at: Date;
      confirmed_at: Date | null;
      refund_status: string;
      customer_name: string;
      customer_email: string;
      customer_phone: string;
      event_title: string;
      event_slug: string;
      event_starts_at: Date | null;
      event_time_label: string | null;
      event_venue: string | null;
      event_city: string;
      event_poster: string | null;
      event_cover: string | null;
      event_accent: string;
      category_name: string;
      category_admits: number;
    }[]
  >`
    select b.id, b.code, b.access_hash, b.status, b.quantity, b.amount_paise, b.unit_price_paise, b.hold_expires_at,
           b.late_payment, b.created_at, b.confirmed_at, b.refund_status,
           coalesce(b.extra->>'Buyer name', c.name) as customer_name, coalesce(b.receipt_email, c.email) as customer_email, coalesce(b.extra->>'Buyer phone', c.phone) as customer_phone,
           e.title as event_title, e.slug as event_slug, e.starts_at as event_starts_at, e.time_label as event_time_label,
           e.venue as event_venue, e.city as event_city, e.poster_url as event_poster, e.cover_url as event_cover,
           e.accent as event_accent, t.name as category_name, t.admits as category_admits
      from bookings b
      join customers c on c.id = b.customer_id
      join events e on e.id = b.event_id
      join ticket_categories t on t.id = b.ticket_category_id
     where b.code = ${code}`;
  if (!b || !safeEqual(b.access_hash, sha256(token))) return null;
  const [payment] = await sql<
    { id: string; status: string; utr: string | null; submitted_at: Date | null; verified_at: Date | null; rejection_reason: string | null }[]
  >`select id, status, utr, submitted_at, verified_at, rejection_reason from payments where booking_id = ${b.id}
     order by created_at desc limit 1`;
  const { access_hash: _omit, ...booking } = b;
  void _omit;
  return { ...booking, payment: payment ?? null };
}

/* ------------------------------------------------------- UTR submission */

export async function submitPayment(args: {
  code: string;
  token: string;
  utr: string;
  payerName: string;
  screenshotPath?: string | null;
}) {
  const utr = utrSchema.parse(args.utr);
  const payerName = payerNameSchema.parse(args.payerName);
  const { ip } = await requestMeta();
  if (!(await rateLimit(`utr:${ip}`, 10, 600)).allowed) {
    throw new UserError("Too many attempts. Please wait a few minutes and try again.", "rate-limited");
  }
  const sql = db();
  await expireStaleHolds(sql);

  let notifIds: string[] = [];
  let late = false;
  try {
    await sql.begin(async (tx) => {
      const [b] = await tx<
        { id: string; code: string; access_hash: string; status: string; hold_expires_at: Date; amount_paise: number;
          customer_name: string; customer_email: string; customer_phone: string; event_title: string }[]
      >`
        select b.id, b.code, b.access_hash, b.status, b.hold_expires_at, b.amount_paise,
               coalesce(b.extra->>'Buyer name', c.name) as customer_name, coalesce(b.receipt_email, c.email) as customer_email, coalesce(b.extra->>'Buyer phone', c.phone) as customer_phone, e.title as event_title
          from bookings b join customers c on c.id = b.customer_id join events e on e.id = b.event_id
         where b.code = ${args.code}
         for update of b`;
      if (!b || !safeEqual(b.access_hash, sha256(args.token))) throw new UserError("Booking not found.", "not-found");

      const [p] = await tx<{ id: string; status: string; utr: string | null }[]>`
        select id, status, utr from payments where booking_id = ${b.id} order by created_at desc limit 1 for update`;
      if (!p) throw new UserError("Booking not found.", "not-found");

      if (b.status === "payment_submitted" || p.status === "verification_pending" || p.status === "payment_submitted") {
        throw new UserError(
          p.utr === utr
            ? "We already have this UTR. Your payment is waiting for verification."
            : "Payment details were already submitted for this booking. Contact us if you need to correct them.",
          "already-submitted",
        );
      }
      if (b.status === "confirmed") throw new UserError("This booking is already confirmed.", "confirmed");
      if (b.status === "cancelled" || b.status === "rejected") {
        throw new UserError("This booking is closed. Contact us if you have paid for it.", "closed");
      }

      if (b.status === "awaiting_payment" && p.status === "awaiting_payment") {
        // On time (the hold is still active: expire_stale_holds ran just before and we hold the row lock).
        if (b.hold_expires_at.getTime() <= Date.now()) late = true;
      } else if (b.status === "expired") {
        late = true;
      } else {
        throw new UserError("Payment can't be submitted for this booking right now.", "invalid-state");
      }

      if (!late) {
        await tx`update payments set status = 'verification_pending', utr = ${utr}, payer_name = ${payerName},
                   screenshot_path = ${args.screenshotPath ?? null}, submitted_at = now(), updated_at = now()
                 where id = ${p.id}`;
        await tx`update bookings set status = 'payment_submitted', updated_at = now() where id = ${b.id}`;
        await bookingHistory(tx, b.id, "payment_submitted", `Customer submitted UTR ${utr}. Waiting for verification.`);
      } else {
        // Late: never confirmed automatically. Flag for an admin to resolve.
        await tx`update payments set status = 'payment_submitted', utr = ${utr}, payer_name = ${payerName},
                   screenshot_path = ${args.screenshotPath ?? null}, submitted_at = now(), updated_at = now()
                 where id = ${p.id}`;
        await tx`update bookings set late_payment = true, updated_at = now() where id = ${b.id}`;
        await bookingHistory(tx, b.id, "late_payment", `UTR ${utr} submitted after the reservation expired. Needs admin review.`);
      }
      await tx`
        insert into audit_logs (actor, action, entity_type, entity_id, summary, ip)
        values ('customer', ${late ? "payment.submitted_late" : "payment.submitted"}, 'payment', ${p.id},
                ${`${b.code} · UTR ${utr}`}, ${ip})`;
      await notifyAdmins(
        tx,
        late ? "late_payment" : "payment_submitted",
        late
          ? `Late payment on ${b.code}: UTR ${utr} arrived after the hold expired. Review needed.`
          : `${b.code} · ${inr(b.amount_paise)} · UTR ${utr} is waiting for verification.`,
        b.id,
      );
      notifIds = await queue(
        tx,
        "payment_submitted",
        { email: b.customer_email, phone: b.customer_phone },
        {
          customerName: b.customer_name,
          bookingCode: b.code,
          utr,
          eventTitle: b.event_title,
          amount: inr(b.amount_paise),
          bookingUrl: bookingUrl(b.code, args.token),
        },
        b.id,
      );
    });
  } catch (e) {
    if (pgCode(e) === "23505" && pgConstraint(e) === "payments_utr_unique") {
      throw new UserError(
        "This UTR has already been used for another booking. Check the reference in your UPI app, or contact us.",
        "utr-used",
      );
    }
    throw e;
  }
  await deliver(notifIds);
  return { late };
}

/* ------------------------------------------------------- admin: verify */

async function lockPayment(tx: Tx, paymentId: string) {
  const [row] = await tx<
    {
      payment_id: string;
      payment_status: string;
      payment_amount: number;
      utr: string | null;
      booking_id: string;
      code: string;
      booking_status: string;
      inventory_state: string;
      quantity: number;
      amount_paise: number;
      ticket_category_id: string;
      event_id: string;
      customer_name: string;
      customer_email: string;
      customer_phone: string;
      event_title: string;
      event_starts_at: Date | null;
      category_name: string;
      admits: number;
      access_hash: string;
    }[]
  >`
    select p.id as payment_id, p.status as payment_status, p.amount_paise as payment_amount, p.utr, b.id as booking_id, b.code,
           b.status as booking_status, b.inventory_state, b.quantity, b.amount_paise, b.ticket_category_id,
           b.event_id, coalesce(b.extra->>'Buyer name', c.name) as customer_name, coalesce(b.receipt_email, c.email) as customer_email, coalesce(b.extra->>'Buyer phone', c.phone) as customer_phone,
           e.title as event_title, e.starts_at as event_starts_at, t.name as category_name, t.admits, b.access_hash
      from payments p
      join bookings b on b.id = p.booking_id
      join customers c on c.id = b.customer_id
      join events e on e.id = b.event_id
      join ticket_categories t on t.id = b.ticket_category_id
     where p.id = ${paymentId}
     for update of p, b`;
  if (!row) throw new UserError("Payment not found.", "not-found");
  return row;
}

async function issueTickets(tx: Tx, r: Awaited<ReturnType<typeof lockPayment>>) {
  for (let seq = 1; seq <= r.quantity; seq++) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = `TKT-${randomCode(4)}-${randomCode(4)}`;
      const inserted = await tx`
        insert into tickets (code, booking_id, event_id, ticket_category_id, seq, admits, holder_name)
        values (${code}, ${r.booking_id}, ${r.event_id}, ${r.ticket_category_id}, ${seq}, ${r.admits}, ${r.customer_name})
        on conflict do nothing returning id`;
      if (inserted.length) break;
      const [exists] = await tx`select 1 from tickets where booking_id = ${r.booking_id} and seq = ${seq}`;
      if (exists) break; // already issued: never issue twice
    }
  }
  const [{ n }] = await tx<{ n: number }[]>`select count(*)::int as n from tickets where booking_id = ${r.booking_id}`;
  if (n !== r.quantity) throw new Error(`Ticket issuance mismatch for ${r.code}`);
  return n;
}

export async function verifyPayment(admin: AdminSession, paymentId: string, receivedPaise: number, note?: string | null) {
  const sql = db();
  const { ip } = await requestMeta();
  let notifIds: string[] = [];
  const out = await sql.begin(async (tx) => {
    const r = await lockPayment(tx, paymentId);
    if (r.payment_status === "verified") return { already: true, code: r.code }; // idempotent
    if (!["verification_pending", "payment_submitted"].includes(r.payment_status)) {
      throw new UserError(`A payment that is "${r.payment_status.replace(/_/g, " ")}" can't be verified.`, "invalid-state");
    }
    if (receivedPaise !== r.amount_paise || receivedPaise !== r.payment_amount)
      throw new UserError("The amount received must match the full booking total before tickets can be issued.", "amount-mismatch");
    if (!r.utr) throw new UserError("No UTR was submitted for this payment.", "invalid-state");
    if (["cancelled", "confirmed"].includes(r.booking_status)) {
      throw new UserError(`Booking ${r.code} is ${r.booking_status}. It can't be confirmed again.`, "invalid-state");
    }

    if (r.inventory_state === "held") {
      await tx`update ticket_categories set reserved = reserved - ${r.quantity}, sold = sold + ${r.quantity}, updated_at = now()
               where id = ${r.ticket_category_id}`;
    } else if (r.inventory_state === "released") {
      // Late payment: seats were released, so they must still be available.
      const ok = await tx`
        update ticket_categories set sold = sold + ${r.quantity}, updated_at = now()
         where id = ${r.ticket_category_id} and capacity - reserved - sold >= ${r.quantity} returning id`;
      if (!ok.length) {
        throw new UserError(
          `Not enough ${r.category_name} tickets are left to honour this late payment. Reject it and mark a refund, or raise the category capacity first.`,
          "no-capacity",
        );
      }
    } else {
      throw new UserError("These tickets were already counted as sold.", "invalid-state");
    }

    await tx`update bookings set status = 'confirmed', inventory_state = 'sold', confirmed_at = now(), updated_at = now()
             where id = ${r.booking_id}`;
    await tx`update payments set status = 'verified', verified_by = ${admin.id}, verified_at = now(), updated_at = now()
             where id = ${r.payment_id}`;
    const count = await issueTickets(tx, r);
    await bookingHistory(tx, r.booking_id, "verified", `Payment verified by ${admin.name}. ${count} ticket(s) issued.`, admin.id);
    if (note?.trim()) {
      await tx`insert into admin_notes (entity_type, entity_id, admin_id, body) values ('payment', ${r.payment_id}, ${admin.id}, ${note.trim()})`;
    }
    await audit(tx, admin, {
      action: "payment.verified",
      entityType: "payment",
      entityId: r.payment_id,
      summary: `${r.code} · ${inr(r.amount_paise)} · UTR ${r.utr}${r.inventory_state === "released" ? " (late payment)" : ""}`,
      before: { payment: r.payment_status, booking: r.booking_status },
      after: { payment: "verified", booking: "confirmed", tickets: count, receivedPaise },
      ip,
    });
    await audit(tx, admin, { action: "tickets.issued", entityType: "booking", entityId: r.booking_id, summary: `${count} ticket(s) for ${r.code}`, ip });
    const token = existingBookingToken(r.booking_id, r.access_hash);
    notifIds = await queue(
      tx,
      "payment_verified",
      { email: r.customer_email, phone: r.customer_phone },
      {
        customerName: r.customer_name,
        bookingCode: r.code,
        quantity: r.quantity,
        ticketCategory: r.category_name,
        eventTitle: r.event_title,
        eventDate: r.event_starts_at ? dateOnly(r.event_starts_at, { weekday: true }) : "date to be announced",
        ticketsUrl: ticketsUrl(r.code, token),
      },
      r.booking_id,
    );
    return { already: false, code: r.code, tickets: count };
  });
  await deliver(notifIds);
  return out;
}

/* ------------------------------------------------------- admin: reject */

export async function rejectPayment(
  admin: AdminSession,
  paymentId: string,
  opts: { reason: string; resolution: "close" | "retry" | "refund" },
) {
  const reason = z.string().trim().min(3, "Give a reason the customer will understand").max(500).parse(opts.reason);
  const sql = db();
  const { ip } = await requestMeta();
  const pay = await getSetting("payment");
  let notifIds: string[] = [];
  await sql.begin(async (tx) => {
    const r = await lockPayment(tx, paymentId);
    if (!["verification_pending", "payment_submitted"].includes(r.payment_status)) {
      throw new UserError(`A payment that is "${r.payment_status.replace(/_/g, " ")}" can't be rejected.`, "invalid-state");
    }
    let nextStep = "This booking has been closed and no tickets were issued.";
    let token: string | null = null;

    if (opts.resolution === "refund") {
      // Money did arrive but can't be honoured (e.g. late payment, no seats left).
      await tx`update payments set status = 'refund_pending', rejected_by = ${admin.id}, rejected_at = now(),
                 rejection_reason = ${reason}, updated_at = now() where id = ${r.payment_id}`;
      await tx`update bookings set refund_status = 'pending', updated_at = now(),
                 status = case when status = 'expired' then 'expired' else 'rejected' end where id = ${r.booking_id}`;
      nextStep = "Your payment will be refunded to the account it came from. We'll confirm once it's done.";
    } else {
      await tx`update payments set status = 'rejected', rejected_by = ${admin.id}, rejected_at = now(),
                 rejection_reason = ${reason}, updated_at = now() where id = ${r.payment_id}`;
      if (opts.resolution === "retry" && r.booking_status === "payment_submitted" && r.inventory_state === "held") {
        // Give the customer a fresh window to submit a corrected UTR; seats stay held.
        const holdMinutes = Math.min(Math.max(Number(pay.holdMinutes) || 5, 2), 60);
        await tx`update bookings set status = 'awaiting_payment',
                   hold_expires_at = now() + make_interval(mins => ${Math.max(holdMinutes, 15)}), updated_at = now()
                 where id = ${r.booking_id}`;
        await tx`insert into payments (booking_id, amount_paise) values (${r.booking_id}, ${r.amount_paise})`;
        token = existingBookingToken(r.booking_id, r.access_hash);
        nextStep = `Your tickets are held for ${Math.max(holdMinutes, 15)} more minutes. Submit the correct UTR here: ${bookingUrl(r.code, token)}`;
      } else if (r.booking_status !== "expired") {
        if (r.inventory_state === "held") {
          await tx`update ticket_categories set reserved = reserved - ${r.quantity}, updated_at = now() where id = ${r.ticket_category_id}`;
        }
        await tx`update bookings set status = 'rejected', inventory_state = 'released', updated_at = now() where id = ${r.booking_id}`;
      }
    }
    await bookingHistory(
      tx,
      r.booking_id,
      "rejected",
      `Payment rejected by ${admin.name}: ${reason}${opts.resolution === "retry" ? " (customer asked for a corrected UTR)" : opts.resolution === "refund" ? " (refund pending)" : ""}`,
      admin.id,
    );
    await audit(tx, admin, {
      action: "payment.rejected",
      entityType: "payment",
      entityId: r.payment_id,
      summary: `${r.code} · UTR ${r.utr ?? "—"} · ${reason}`,
      before: { payment: r.payment_status, booking: r.booking_status },
      after: { resolution: opts.resolution },
      ip,
    });
    notifIds = await queue(
      tx,
      "payment_rejected",
      { email: r.customer_email, phone: r.customer_phone },
      {
        customerName: r.customer_name,
        bookingCode: r.code,
        eventTitle: r.event_title,
        reason,
        nextStep,
        supportContact: supportContact(pay),
      },
      r.booking_id,
    );
  });
  await deliver(notifIds);
}

/* ------------------------------------------------------- admin: cancel / refund */

export async function cancelBooking(admin: AdminSession, bookingId: string, reasonRaw: string) {
  const reason = z.string().trim().min(3, "Add a reason").max(500).parse(reasonRaw);
  const sql = db();
  const { ip } = await requestMeta();
  const pay = await getSetting("payment");
  let notifIds: string[] = [];
  await sql.begin(async (tx) => {
    const [b] = await tx<
      { id: string; code: string; status: string; inventory_state: string; quantity: number; ticket_category_id: string;
        name: string; email: string; title: string }[]
    >`select b.id, b.code, b.status, b.inventory_state, b.quantity, b.ticket_category_id, coalesce(b.extra->>'Buyer name', c.name) as name, coalesce(b.receipt_email, c.email) as email, e.title
        from bookings b join customers c on c.id = b.customer_id join events e on e.id = b.event_id
       where b.id = ${bookingId} for update of b`;
    if (!b) throw new UserError("Booking not found.", "not-found");
    if (b.status === "cancelled") return;
    const [{ used }] = await tx<{ used: number }[]>`
      select count(*)::int as used from tickets where booking_id = ${b.id} and status = 'checked_in'`;
    if (used > 0) throw new UserError("A ticket on this booking has already been checked in, so it can't be cancelled.", "checked-in");

    if (b.inventory_state === "held") {
      await tx`update ticket_categories set reserved = reserved - ${b.quantity}, updated_at = now() where id = ${b.ticket_category_id}`;
    } else if (b.inventory_state === "sold") {
      await tx`update ticket_categories set sold = sold - ${b.quantity}, updated_at = now() where id = ${b.ticket_category_id}`;
    }
    await tx`update tickets set status = 'cancelled' where booking_id = ${b.id} and status = 'valid'`;
    const pays = await tx<{ id: string; status: string }[]>`
      update payments p set status = case
          when p.status = 'verified' then 'refund_pending'
          when p.status in ('verification_pending', 'payment_submitted') then 'rejected'
          when p.status = 'awaiting_payment' then 'failed'
          else p.status end,
        rejection_reason = case when p.status in ('verification_pending', 'payment_submitted') then ${`Booking cancelled: ${reason}`} else p.rejection_reason end,
        updated_at = now()
      where p.booking_id = ${b.id} returning p.id, p.status`;
    const refund = pays.some((p) => p.status === "refund_pending");
    await tx`update bookings set status = 'cancelled', inventory_state = 'released', cancelled_at = now(),
               cancel_reason = ${reason}, refund_status = ${refund ? "pending" : "none"}, updated_at = now()
             where id = ${b.id}`;
    await bookingHistory(tx, b.id, "cancelled", `Cancelled by ${admin.name}: ${reason}${refund ? ". Refund pending." : ""}`, admin.id);
    await audit(tx, admin, {
      action: "booking.cancelled",
      entityType: "booking",
      entityId: b.id,
      summary: `${b.code} · ${reason}`,
      before: { status: b.status, inventory: b.inventory_state },
      after: { status: "cancelled", refund: refund ? "pending" : "none" },
      ip,
    });
    notifIds = await queue(
      tx,
      "booking_cancelled",
      { email: b.email },
      {
        customerName: b.name,
        bookingCode: b.code,
        eventTitle: b.title,
        reason: refund ? `${reason}. Your payment will be refunded.` : reason,
        supportContact: supportContact(pay),
      },
      b.id,
    );
  });
  await deliver(notifIds);
}

export async function markRefunded(admin: AdminSession, bookingId: string, referenceRaw: string) {
  const reference = z.string().trim().min(3, "Add the refund transaction reference").max(80).parse(referenceRaw);
  const { ip } = await requestMeta();
  await db().begin(async (tx) => {
    const [p] = await tx<{ id: string; code: string }[]>`
      select p.id, b.code from payments p join bookings b on b.id = p.booking_id
       where p.booking_id = ${bookingId} and p.status = 'refund_pending' for update of p`;
    if (!p) throw new UserError("There is no pending refund on this booking.", "invalid-state");
    await tx`update payments set status = 'refunded', refunded_at = now(), refund_reference = ${reference}, updated_at = now() where id = ${p.id}`;
    await tx`update bookings set refund_status = 'refunded', updated_at = now() where id = ${bookingId}`;
    await bookingHistory(tx, bookingId, "refunded", `Refund recorded by ${admin.name} (ref ${reference}).`, admin.id);
    await audit(tx, admin, { action: "refund.recorded", entityType: "booking", entityId: bookingId, summary: `${p.code} · ref ${reference}`, ip });
  });
}

export async function addNote(admin: AdminSession, entityType: "booking" | "customer" | "payment" | "waitlist", entityId: string, bodyRaw: string) {
  const body = z.string().trim().min(1, "Write a note").max(4000).parse(bodyRaw);
  await db().begin(async (tx) => {
    await tx`insert into admin_notes (entity_type, entity_id, admin_id, body) values (${entityType}, ${entityId}, ${admin.id}, ${body})`;
    if (entityType === "booking") await bookingHistory(tx, entityId, "note", `Note added by ${admin.name}.`, admin.id);
    await audit(tx, admin, { action: `${entityType}.note_added`, entityType, entityId, summary: body.slice(0, 140) });
  });
}
