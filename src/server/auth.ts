import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "./db";
import { randomToken, sha256 } from "./crypto";
import { requestMeta } from "./request";
import { permissionsFor, type Permission, type Role } from "@/lib/permissions";

export const SESSION_COOKIE = process.env.NODE_ENV === "production" ? "__Host-szn_admin" : "szn_admin";
const IDLE_HOURS = 12;
const ABSOLUTE_DAYS = 7;

export type AdminSession = {
  id: string;
  sessionId: string;
  email: string;
  name: string;
  role: Role;
  permissions: Set<Permission>;
  eventIds: string[]; // events a check-in staff member is assigned to
};

export async function createSession(adminId: string) {
  const token = randomToken(32);
  const { ip, userAgent } = await requestMeta();
  await db()`
    insert into admin_sessions (admin_id, token_hash, expires_at, ip, user_agent)
    values (${adminId}, ${sha256(token)}, now() + make_interval(hours => ${IDLE_HOURS}), ${ip}, ${userAgent})`;
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: ABSOLUTE_DAYS * 24 * 3600,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db()`update admin_sessions set revoked_at = now() where token_hash = ${sha256(token)}`;
  jar.delete(SESSION_COOKIE);
}

/** The signed-in admin for this request, or null. Validated against the database every time. */
export const getAdmin = cache(async (): Promise<AdminSession | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || token.length > 100) return null;
  const rows = await db()<
    { session_id: string; id: string; email: string; name: string; role: Role; extra_permissions: string[]; event_ids: string[] }[]
  >`
    update admin_sessions s
       set last_seen_at = now(),
           expires_at = least(now() + make_interval(hours => ${IDLE_HOURS}), s.created_at + make_interval(days => ${ABSOLUTE_DAYS}))
      from admin_users a
     where s.token_hash = ${sha256(token)} and s.admin_id = a.id
       and s.revoked_at is null and s.expires_at > now() and a.status = 'active'
    returning s.id as session_id, a.id, a.email, a.name, a.role, a.extra_permissions,
      array(select event_id::text from admin_event_assignments x where x.admin_id = a.id) as event_ids`;
  const r = rows[0];
  if (!r) return null;
  return {
    id: r.id,
    sessionId: r.session_id,
    email: r.email,
    name: r.name,
    role: r.role,
    permissions: permissionsFor(r.role, r.extra_permissions),
    eventIds: r.event_ids,
  };
});

export class AuthError extends Error {
  constructor(
    message: string,
    readonly code: "unauthenticated" | "forbidden",
  ) {
    super(message);
  }
}

/** For server actions and route handlers: throws if not allowed. */
export async function authorize(permission?: Permission) {
  const admin = await getAdmin();
  if (!admin) throw new AuthError("Your session has ended. Sign in again.", "unauthenticated");
  if (permission && !admin.permissions.has(permission)) {
    throw new AuthError("Your role doesn't allow this action.", "forbidden");
  }
  return admin;
}

/** For admin pages: redirects instead of throwing. */
export async function requirePage(permission?: Permission) {
  const admin = await getAdmin();
  if (!admin) redirect("/admin/login");
  if (permission && !admin.permissions.has(permission)) redirect("/admin/denied");
  return admin;
}

export function can(admin: AdminSession | null, p: Permission) {
  return Boolean(admin?.permissions.has(p));
}

/** Check-in staff may only work events they are assigned to. */
export function canCheckInEvent(admin: AdminSession, eventId: string) {
  if (!admin.permissions.has("checkin.scan")) return false;
  return admin.permissions.has("checkin.all_events") || admin.eventIds.includes(eventId);
}
