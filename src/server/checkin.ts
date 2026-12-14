import "server-only";
import { db } from "./db";
import { parseTicketPayload } from "./crypto";
import { audit } from "./audit";
import { canCheckInEvent, type AdminSession } from "./auth";
import { rateLimit, requestMeta } from "./request";
import { UserError } from "./errors";

export type ScanResult = {
  result: "admitted" | "already_checked_in" | "invalid" | "wrong_event" | "unpaid" | "cancelled";
  message: string;
  ticket?: {
    code: string;
    holder: string;
    category: string;
    admits: number;
    event: string;
    bookingCode: string;
    checkedInAt: string | null;
    checkedInBy: string | null;
  };
};

/**
 * Validates a scanned QR payload or a typed ticket ID and admits it at most
 * once. The single conditional UPDATE (status 'valid' → 'checked_in') plus a
 * unique index on admitted check-ins means two staff phones scanning the same
 * ticket at the same moment can't both admit it.
 */
export async function scanTicket(admin: AdminSession, eventId: string, raw: string, manual: boolean): Promise<ScanResult> {
  if (!canCheckInEvent(admin, eventId)) throw new UserError("You aren't assigned to check in at this event.", "forbidden");
  const sql = db();
  const { ip } = await requestMeta();
  if (!(await rateLimit(`scan:${admin.id}`, 120, 60)).allowed) {
    throw new UserError("Too many ticket checks. Wait a minute and try again.", "rate-limited");
  }
  const parsed = raw.length <= 200 ? parseTicketPayload(raw) : null;
  const scanned = String(raw).trim().slice(0, 120);

  const log = async (result: ScanResult["result"], ticketId: string | null) => {
    await sql`insert into checkins (ticket_id, event_id, scanned_code, result, admin_id)
              values (${ticketId}, ${eventId}, ${scanned}, ${result}, ${admin.id})`;
  };

  // A camera scan must carry a signature. Staff can still type an ID manually.
  if (!parsed || (parsed.signed ? !parsed.validSignature : !manual)) {
    await log("invalid", null);
    return { result: "invalid", message: parsed ? "This QR code is not a genuine CLUB SZN ticket." : "Not a CLUB SZN ticket code." };
  }

  const [t] = await sql<
    {
      id: string;
      code: string;
      status: string;
      event_id: string;
      holder_name: string;
      admits: number;
      category: string;
      event_title: string;
      booking_code: string;
      booking_status: string;
      payment_verified: boolean;
      checked_in_at: Date | null;
      checked_in_by: string | null;
    }[]
  >`
    select t.id, t.code, t.status, t.event_id, t.holder_name, t.admits, c.name as category, e.title as event_title,
           b.code as booking_code, b.status as booking_status,
           exists(select 1 from payments p where p.booking_id = b.id and p.status = 'verified') as payment_verified,
           t.checked_in_at, a.name as checked_in_by
      from tickets t
      join bookings b on b.id = t.booking_id
      join events e on e.id = t.event_id
      join ticket_categories c on c.id = t.ticket_category_id
      left join admin_users a on a.id = t.checked_in_by
     where t.code = ${parsed.code}`;

  if (!t) {
    await log("invalid", null);
    return { result: "invalid", message: "No ticket with this ID exists." };
  }
  const info = (checkedInAt = t.checked_in_at, by = t.checked_in_by) => ({
    code: t.code,
    holder: t.holder_name,
    category: t.category,
    admits: t.admits,
    event: t.event_title,
    bookingCode: t.booking_code,
    checkedInAt: checkedInAt ? checkedInAt.toISOString() : null,
    checkedInBy: by,
  });

  if (t.event_id !== eventId) {
    await log("wrong_event", t.id);
    if (!canCheckInEvent(admin, t.event_id)) {
      return { result: "wrong_event", message: "This ticket is for another event." };
    }
    return { result: "wrong_event", message: `This ticket is for ${t.event_title}, not this event.`, ticket: info() };
  }
  if (t.status === "cancelled" || t.booking_status === "cancelled") {
    await log("cancelled", t.id);
    return { result: "cancelled", message: "This ticket was cancelled. Do not admit.", ticket: info() };
  }
  if (!t.payment_verified || t.booking_status !== "confirmed") {
    await log("unpaid", t.id);
    return { result: "unpaid", message: "Payment for this ticket is not verified. Do not admit.", ticket: info() };
  }
  if (t.status === "checked_in") {
    await log("already_checked_in", t.id);
    return { result: "already_checked_in", message: "Already checked in. Do not admit again.", ticket: info() };
  }

  try {
    const admitted = await sql.begin(async (tx) => {
      const [u] = await tx<{ checked_in_at: Date }[]>`
        update tickets set status = 'checked_in', checked_in_at = now(), checked_in_by = ${admin.id}
         where id = ${t.id} and status = 'valid' returning checked_in_at`;
      if (!u) return null;
      await tx`insert into checkins (ticket_id, event_id, scanned_code, result, admin_id)
               values (${t.id}, ${eventId}, ${scanned}, 'admitted', ${admin.id})`;
      await audit(tx, admin, { action: "ticket.checked_in", entityType: "ticket", entityId: t.id, summary: `${t.code} · ${t.holder_name}`, after: { method: manual ? "manual" : "qr" }, ip });
      return u;
    });
    if (!admitted) {
      await log("already_checked_in", t.id);
      return { result: "already_checked_in", message: "Already checked in. Do not admit again.", ticket: info() };
    }
    return {
      result: "admitted",
      message: t.admits > 1 ? `Admit ${t.admits} people.` : "Admit one.",
      ticket: info(admitted.checked_in_at, admin.name),
    };
  } catch (e) {
    if (typeof e === "object" && e && "code" in e && (e as { code: string }).code === "23505") {
      await log("already_checked_in", t.id);
      return { result: "already_checked_in", message: "Already checked in. Do not admit again.", ticket: info() };
    }
    throw e;
  }
}

export async function checkinStats(eventId: string) {
  const [s] = await db()<{ issued: number; checked_in: number; people: number; people_in: number }[]>`
    select count(*) filter (where status <> 'cancelled')::int as issued,
           count(*) filter (where status = 'checked_in')::int as checked_in,
           coalesce(sum(admits) filter (where status <> 'cancelled'), 0)::int as people,
           coalesce(sum(admits) filter (where status = 'checked_in'), 0)::int as people_in
      from tickets where event_id = ${eventId}`;
  return {
    ...s,
    remaining: s.issued - s.checked_in,
    percent: s.issued ? Math.round((s.checked_in / s.issued) * 100) : 0,
  };
}
