import "server-only";
import { jsonb, type Q } from "./db";
import type { AdminSession } from "./auth";

type Entry = {
  action: string;
  entityType?: string;
  entityId?: string | null;
  summary?: string;
  before?: unknown;
  after?: unknown;
  ip?: string;
};

/** Append-only activity log. The table rejects UPDATE/DELETE at the database level. */
export async function audit(sql: Q, admin: Pick<AdminSession, "id" | "email"> | null, e: Entry) {
  await sql`
    insert into audit_logs (admin_id, actor, action, entity_type, entity_id, summary, before, after, ip)
    values (${admin?.id ?? null}, ${admin?.email ?? "system"}, ${e.action}, ${e.entityType ?? null},
            ${e.entityId ?? null}, ${e.summary ?? null},
            ${jsonb(e.before)}::jsonb,
            ${jsonb(e.after)}::jsonb, ${e.ip ?? null})`;
}

export async function bookingHistory(
  sql: Q,
  bookingId: string,
  kind: string,
  message: string,
  adminId: string | null = null,
  data?: unknown,
) {
  await sql`
    insert into booking_events (booking_id, kind, message, admin_id, data)
    values (${bookingId}, ${kind}, ${message}, ${adminId}, ${jsonb(data)}::jsonb)`;
}
