import "server-only";
import { z } from "zod";
import { db } from "./db";
import { phoneSchema } from "./bookings";
import { rateLimit, requestMeta } from "./request";
import { UserError, pgCode } from "./errors";

const waitlistInput = z.object({
  eventSlug: z.string().trim().min(1).max(120),
  categoryId: z.union([z.uuid(), z.literal("")]).optional(),
  name: z.string().trim().min(2, "Enter your full name").max(80),
  email: z.email("Enter a valid email address").trim().toLowerCase().max(160),
  phone: phoneSchema,
  quantity: z.coerce.number().int().min(1).max(20).default(1),
});

/**
 * Joining a waitlist never reserves or promises a ticket. Admins contact
 * people when seats are actually released, and they then book normally.
 */
export async function joinWaitlist(raw: unknown) {
  const input = waitlistInput.parse(raw);
  const { ip } = await requestMeta();
  if (!(await rateLimit(`waitlist:${ip}`, 6, 600)).allowed) {
    throw new UserError("Too many attempts. Please wait a few minutes.", "rate-limited");
  }
  const sql = db();
  const [event] = await sql<{ id: string; booking_mode: string }[]>`
    select id, booking_mode from events
     where slug = ${input.eventSlug} and status = 'published' and (publish_at is null or publish_at <= now())`;
  if (!event || !["tickets", "waitlist"].includes(event.booking_mode)) {
    throw new UserError("This event doesn't have a waitlist open.", "unavailable");
  }
  let categoryId: string | null = null;
  if (input.categoryId) {
    const [c] = await sql<{ id: string }[]>`select id from ticket_categories where id = ${input.categoryId} and event_id = ${event.id}`;
    categoryId = c?.id ?? null;
  }
  try {
    await sql.begin(async (tx) => {
      const [w] = await tx<{ id: string }[]>`
        insert into waitlist_entries (event_id, ticket_category_id, name, email, phone, quantity)
        values (${event.id}, ${categoryId}, ${input.name}, ${input.email}, ${input.phone}, ${input.quantity}) returning id`;
      await tx`insert into audit_logs (actor, action, entity_type, entity_id, summary, ip)
               values ('customer', 'waitlist.joined', 'waitlist', ${w.id}, ${input.email}, ${ip})`;
    });
  } catch (e) {
    if (pgCode(e) === "23505") throw new UserError("You're already on the waitlist for this event.", "duplicate");
    throw e;
  }
  const [{ position }] = await sql<{ position: number }[]>`
    select count(*)::int as position from waitlist_entries
     where event_id = ${event.id} and status in ('waiting', 'contacted')`;
  return { position };
}
