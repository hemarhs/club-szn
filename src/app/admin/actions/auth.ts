"use server";

import { after } from "next/server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/server/db";
import { authorize, createSession, destroySession, getAdmin } from "@/server/auth";
import { hashPassword, sha256, verifyPassword } from "@/server/crypto";
import { audit } from "@/server/audit";
import { rateLimit, requestMeta } from "@/server/request";
import { UserError, run, type ActionResult } from "@/server/errors";
import { render, sendDirectEmail } from "@/server/notify";
import { createResetToken, passwordSchema } from "@/server/passwords";

const GENERIC = "Email or password is incorrect.";
export async function loginAction(fd: FormData): Promise<ActionResult<{ redirect: string }>> {
  return run(async () => {
    const email = String(fd.get("email") ?? "").trim().toLowerCase().slice(0, 160);
    const password = String(fd.get("password") ?? "").slice(0, 200);
    const { ip } = await requestMeta();
    const emailHash = sha256(email);
    const pairKey = `login-pair:${ip}:${emailHash}`;
    // Stop at the first exhausted bucket so one IP cannot consume the
    // account-wide allowance by repeatedly hitting its own limit.
    if (
      !(await rateLimit(`login-ip:${ip}`, 20, 900)).allowed ||
      !(await rateLimit(pairKey, 8, 900)).allowed ||
      !(await rateLimit(`login-email:${emailHash}`, 80, 900)).allowed
    ) {
      throw new UserError("Too many sign-in attempts. Wait 15 minutes and try again.", "rate-limited");
    }
    const sql = db();
    const [a] = await sql<{ id: string; email: string; password_hash: string | null; status: string; locked_until: Date | null }[]>`
      select id, email, password_hash, status, locked_until from admin_users where lower(email) = ${email}`;
    const ok = await verifyPassword(password, a?.password_hash);
    if (!a || !ok || a.status !== "active" || (a.locked_until && a.locked_until.getTime() > Date.now())) {
      if (a) {
        await audit(sql, { id: a.id, email: a.email }, { action: "auth.login_failed", entityType: "admin_user", entityId: a.id, ip });
      }
      throw new UserError(GENERIC, "invalid");
    }
    await sql`delete from rate_limits where key = ${pairKey}`;
    await sql`update admin_users set failed_attempts = 0, locked_until = null, last_login_at = now() where id = ${a.id}`;
    await createSession(a.id);
    await audit(sql, { id: a.id, email: a.email }, { action: "auth.login", entityType: "admin_user", entityId: a.id, ip });
    return { redirect: "/admin" };
  });
}

export async function logoutAction() {
  const admin = await getAdmin();
  if (admin) {
    const { ip } = await requestMeta();
    await audit(db(), admin, { action: "auth.logout", entityType: "admin_user", entityId: admin.id, ip });
  }
  await destroySession();
  redirect("/admin/login");
}

export async function forgotPasswordAction(fd: FormData): Promise<ActionResult<null>> {
  return run(async () => {
    const email = z.email("Enter a valid email").trim().toLowerCase().parse(String(fd.get("email") ?? ""));
    const { ip } = await requestMeta();
    if (!(await rateLimit(`forgot:${ip}`, 5, 900)).allowed) {
      throw new UserError("Too many requests. Wait 15 minutes and try again.", "rate-limited");
    }
    // Keep lookup, delivery and audit work outside the response for every address.
    after(async () => {
      try {
        const sql = db();
        const [a] = await sql<{ id: string; name: string; email: string }[]>`
          select id, name, email from admin_users where lower(email) = ${email} and status = 'active'`;
        if (a) {
          const url = await createResetToken(a.id, null);
          const [tpl] = await sql<{ subject: string; body: string }[]>`select subject, body from notification_templates where key = 'password_reset'`;
          const r = await sendDirectEmail(a.email, render(tpl.subject, {}), render(tpl.body, { adminName: a.name, resetUrl: url }));
          await audit(sql, { id: a.id, email: a.email }, {
            action: "auth.reset_requested",
            entityType: "admin_user",
            entityId: a.id,
            summary: r.ok ? "Reset email sent" : `Reset email NOT sent: ${r.error}`,
            ip,
          });
          if (!r.ok) console.error("[auth] password reset email not sent");
        }
      } catch {
        console.error("[auth] password reset request could not be processed");
      }
    });
    return null;
  }, "If that email belongs to an active admin, a reset link is on its way. If email isn't set up yet, ask a Super Admin for a reset link.");
}

export async function resetPasswordAction(fd: FormData): Promise<ActionResult<{ redirect: string }>> {
  return run(async () => {
    const token = String(fd.get("token") ?? "");
    const password = passwordSchema.parse(String(fd.get("password") ?? ""));
    if (password !== String(fd.get("confirm") ?? "")) throw new UserError("The two passwords don't match.", "validation");
    const { ip } = await requestMeta();
    if (!(await rateLimit(`reset:${ip}`, 10, 900)).allowed) throw new UserError("Too many attempts. Try again later.", "rate-limited");
    const sql = db();
    const hash = await hashPassword(password);
    await sql.begin(async (tx) => {
      const [t] = await tx<{ id: string; admin_id: string; email: string }[]>`
        update password_reset_tokens r set used_at = now()
          from admin_users a
         where r.token_hash = ${sha256(token)} and r.used_at is null and r.expires_at > now()
           and a.id = r.admin_id and a.status = 'active'
        returning r.id, r.admin_id, a.email`;
      if (!t) throw new UserError("This reset link is invalid or has expired. Request a new one.", "invalid-token");
      await tx`update admin_users set password_hash = ${hash}, failed_attempts = 0, locked_until = null, updated_at = now() where id = ${t.admin_id}`;
      await tx`update admin_sessions set revoked_at = now() where admin_id = ${t.admin_id} and revoked_at is null`;
      await audit(tx, { id: t.admin_id, email: t.email }, { action: "auth.password_reset", entityType: "admin_user", entityId: t.admin_id, ip });
    });
    return { redirect: "/admin/login?reset=1" };
  }, "Password updated. Sign in with your new password.");
}

export async function changePasswordAction(fd: FormData): Promise<ActionResult<null>> {
  return run(async () => {
    const admin = await authorize();
    const current = String(fd.get("current") ?? "");
    const password = passwordSchema.parse(String(fd.get("password") ?? ""));
    if (password !== String(fd.get("confirm") ?? "")) throw new UserError("The two passwords don't match.", "validation");
    const sql = db();
    const [a] = await sql<{ password_hash: string }[]>`select password_hash from admin_users where id = ${admin.id}`;
    if (!(await verifyPassword(current, a?.password_hash))) throw new UserError("Your current password is incorrect.", "invalid");
    await sql`update admin_users set password_hash = ${await hashPassword(password)}, updated_at = now() where id = ${admin.id}`;
    await sql`update admin_sessions set revoked_at = now() where admin_id = ${admin.id} and id <> ${admin.sessionId} and revoked_at is null`;
    await audit(sql, admin, { action: "auth.password_changed", entityType: "admin_user", entityId: admin.id });
    return null;
  }, "Password changed. Other devices were signed out.");
}
