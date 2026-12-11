import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createServerClient } from "@supabase/ssr";
import type { User } from "@supabase/supabase-js";
import { authConfig, memberNext } from "@/lib/member-auth";
import { db, isDbConfigured } from "./db";
import { createSession } from "./auth";
import { audit } from "./audit";
import { UserError } from "./errors";

export const memberAuthReady = () => Boolean(authConfig() && isDbConfigured());

export async function memberAuth() {
  const config = authConfig();
  if (!config) throw new UserError("Member sign-in is waiting for configuration.");
  const jar = await cookies();
  return createServerClient(config.url, config.key, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll(values) {
        try {
          for (const { name, value, options } of values) jar.set(name, value, options);
        } catch {
          /* Server Components read cookies refreshed by the proxy. */
        }
      },
    },
  });
}

type Member = { id: string; auth_user_id: string; name: string; email: string; phone: string };
function verifiedEmail(user: User | null) {
  return user?.email_confirmed_at && user.email ? user.email.trim().toLowerCase() : null;
}

/** Member reads use the verified Auth UUID as their ownership boundary. */
export const getMember = cache(async () => {
  if (!memberAuthReady()) return null;
  const client = await memberAuth();
  const {
    data: { user },
  } = await client.auth.getUser();
  const email = verifiedEmail(user);
  if (!user || (!email && !(user.phone && user.phone_confirmed_at))) return null;
  const [member] = await db()<Member[]>`
    select id, auth_user_id, name, coalesce(email, '') as email, phone from customers
    where auth_user_id = ${user.id} and lower(email) is not distinct from ${email}`;
  return member ?? null;
});

export async function requireMember(next = "/account") {
  const member = await getMember();
  if (!member) redirect("/login?next=" + encodeURIComponent(memberNext(next)));
  return member;
}

/** Finish the verified login before handing the browser a return path. */
export async function finishLogin(user: User, next: string) {
  const email = verifiedEmail(user);
  const phone = user.phone_confirmed_at && user.phone ? "+" + user.phone.replace(/^\+/, "") : "";
  if (!email && !phone) throw new UserError("Verify your email or phone number to continue.");
  const sql = db();
  const [staff] = await sql<{ id: string; email: string; status: string; locked: boolean }[]>`
    select id,email,status,coalesce(locked_until > now(),false) as locked from admin_users where auth_user_id=${user.id}`;
  if (staff) {
    if (staff.email.toLowerCase() !== email || staff.status !== "active" || staff.locked)
      throw new UserError("This staff account is unavailable. Contact your club administrator.");
    const auth = await memberAuth();
    const { error } = await auth.auth.signOut({ scope: "local" });
    if (error) throw new UserError("Staff sign-in could not be completed. Try again.");
    await sql`update admin_users set last_login_at=now() where id=${staff.id}`;
    await audit(sql, staff, { action: "auth.login", entityType: "admin_user", entityId: staff.id });
    await createSession(staff.id);
    return "/admin";
  }
  await sql.begin(async (tx) => {
    const [existing] = await tx<
      { email: string | null }[]
    >`select email from customers where auth_user_id=${user.id} for update`;
    if (existing) {
      if ((existing.email?.toLowerCase() ?? null) !== email)
        throw new UserError("Your account email has changed. Contact the club to reconnect your bookings.");
      return;
    }
    const display =
      typeof user.user_metadata?.full_name === "string"
        ? user.user_metadata.full_name.trim().slice(0, 80)
        : "";
    if (!email) {
      await tx`insert into customers(name,email,phone,auth_user_id) values (${display},null,${phone},${user.id})
        on conflict(auth_user_id) do nothing`;
      return;
    }
    const linked =
      await tx`insert into customers(name,email,phone,auth_user_id) values (${display},${email},'',${user.id})
      on conflict(lower(email)) do update set auth_user_id=excluded.auth_user_id
      where customers.auth_user_id is null or customers.auth_user_id=excluded.auth_user_id returning id`;
    if (!linked.length)
      throw new UserError("This email is already linked to a different account. Contact the club.");
  });
  return memberNext(next);
}
