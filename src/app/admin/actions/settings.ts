"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/server/db";
import { authorize } from "@/server/auth";
import { audit } from "@/server/audit";
import { hashPassword } from "@/server/crypto";
import { createResetToken, passwordSchema } from "@/server/passwords";
import { getSetting, putSetting } from "@/server/settings";
import { requestMeta } from "@/server/request";
import { UserError, pgCode, run, type ActionResult } from "@/server/errors";
import { checkbox, formObject, httpsUrl, lines, optText, uuid } from "@/server/validators";
import { GRANTABLE, ROLES } from "@/lib/permissions";

const phone = z
  .string()
  .trim()
  .max(20)
  .refine((v) => v === "" || /^\+?[0-9 ]{8,16}$/.test(v), "Enter a valid phone number")
  .transform((v) => (v === "" ? null : v));
const email = z
  .string()
  .trim()
  .max(160)
  .refine((v) => v === "" || z.email().safeParse(v).success, "Enter a valid email")
  .transform((v) => (v === "" ? null : v.toLowerCase()));

export async function savePaymentSettingsAction(fd: FormData): Promise<ActionResult<null>> {
  return run(async () => {
    const admin = await authorize("settings.manage");
    const v = z
      .object({
        merchantName: optText(80),
        upiId: z
          .string()
          .trim()
          .max(100)
          .refine((x) => x === "" || /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9.-]{1,64}$/.test(x), "UPI ID looks like name@bank")
          .transform((x) => (x === "" ? null : x)),
        qrImagePath: z
          .string()
          .trim()
          .max(200)
          .refine((x) => x === "" || /^merchant\/[0-9]{6}\/[a-f0-9]{24}\.(jpg|png|webp|avif)$/.test(x), "Upload the QR image here")
          .transform((x) => (x === "" ? null : x)),
        qrUrl: z.string().optional(),
        instructions: optText(600),
        holdMinutes: z.coerce.number().int().min(2, "At least 2 minutes").max(60, "At most 60 minutes"),
        supportPhone: phone,
        supportEmail: email,
        acceptingPayments: checkbox,
      })
      .parse(formObject(fd));
    const before = await getSetting("payment");
    const next = {
      merchantName: v.merchantName,
      upiId: v.upiId,
      qrImagePath: v.qrImagePath ?? (v.qrUrl ? before.qrImagePath : null),
      instructions: v.instructions,
      holdMinutes: v.holdMinutes,
      supportPhone: v.supportPhone,
      supportEmail: v.supportEmail,
      acceptingPayments: v.acceptingPayments,
    };
    if (next.acceptingPayments && (!next.upiId || !next.merchantName || !next.qrImagePath)) {
      throw new UserError("To accept payments, add the merchant name, UPI ID and the official QR image first.", "validation");
    }
    const { ip } = await requestMeta();
    await db().begin(async (tx) => {
      await putSetting(tx, "payment", next, admin.id);
      await audit(tx, admin, { action: "settings.payment_changed", entityType: "settings", entityId: "payment", before, after: next, ip });
    });
    revalidatePath("/", "layout");
    return null;
  }, "Payment settings saved.");
}

export async function saveBrandSettingsAction(fd: FormData): Promise<ActionResult<null>> {
  return run(async () => {
    const admin = await authorize("settings.manage");
    const v = z
      .object({ name: z.string().trim().min(2).max(60), contactEmail: email, supportPhone: phone, instagram: httpsUrl, logoPath: optText(300) })
      .parse(formObject(fd));
    const before = await getSetting("brand");
    await db().begin(async (tx) => {
      await putSetting(tx, "brand", v, admin.id);
      await audit(tx, admin, { action: "settings.brand_changed", entityType: "settings", entityId: "brand", before, after: v });
    });
    return null;
  }, "Brand settings saved.");
}

export async function saveEventDefaultsAction(fd: FormData): Promise<ActionResult<null>> {
  return run(async () => {
    const admin = await authorize("settings.manage");
    const v = z
      .object({
        maxPerBooking: z.coerce.number().int().min(1).max(50),
        bookingCloseHoursBefore: z.coerce.number().int().min(0).max(168),
        rules: lines(20, 300),
      })
      .parse(formObject(fd));
    const before = await getSetting("event_defaults");
    await db().begin(async (tx) => {
      await putSetting(tx, "event_defaults", v, admin.id);
      await audit(tx, admin, { action: "settings.event_defaults_changed", entityType: "settings", entityId: "event_defaults", before, after: v });
    });
    return null;
  }, "Event defaults saved.");
}

export async function saveSystemSettingsAction(fd: FormData): Promise<ActionResult<null>> {
  return run(async () => {
    const admin = await authorize("settings.manage");
    const v = z.object({ emailEnabled: checkbox, whatsappEnabled: checkbox }).parse(formObject(fd));
    const before = await getSetting("system");
    const next = { ...before, ...v, timezone: "Asia/Kolkata", currency: "INR" };
    await db().begin(async (tx) => {
      await putSetting(tx, "system", next, admin.id);
      await audit(tx, admin, { action: "settings.system_changed", entityType: "settings", entityId: "system", before, after: next });
    });
    return null;
  }, "System settings saved.");
}

/* ---------------- Admin accounts ---------------- */

export async function createAdminAction(fd: FormData): Promise<ActionResult<null>> {
  return run(async () => {
    const admin = await authorize("admins.manage");
    const v = z
      .object({
        name: z.string().trim().min(2, "Add a name").max(80),
        email: z.email("Enter a valid email").trim().toLowerCase(),
        role: z.enum(ROLES),
        password: passwordSchema,
      })
      .parse(formObject(fd));
    const { ip } = await requestMeta();
    try {
      await db().begin(async (tx) => {
        const [a] = await tx<{ id: string }[]>`
          insert into admin_users (email, name, role, password_hash, created_by)
          values (${v.email}, ${v.name}, ${v.role}, ${await hashPassword(v.password)}, ${admin.id}) returning id`;
        await audit(tx, admin, { action: "admin.created", entityType: "admin_user", entityId: a.id, summary: `${v.email} as ${v.role}`, after: { role: v.role }, ip });
      });
    } catch (e) {
      if (pgCode(e) === "23505") throw new UserError("An admin with this email already exists.", "duplicate");
      throw e;
    }
    return null;
  }, "Admin created. Share the temporary password privately and ask them to change it.");
}

export async function updateAdminAction(fd: FormData): Promise<ActionResult<null>> {
  return run(async () => {
    const admin = await authorize("admins.manage");
    const id = uuid.parse(fd.get("id"));
    const role = z.enum(ROLES).parse(fd.get("role"));
    const status = z.enum(["active", "disabled"]).parse(fd.get("status"));
    const extra = fd.getAll("extra").map(String).filter((p) => (GRANTABLE as string[]).includes(p));
    const { ip } = await requestMeta();
    await db().begin(async (tx) => {
      const [before] = await tx<{ email: string; role: string; status: string; extra_permissions: string[] }[]>`
        select email, role, status, extra_permissions from admin_users where id = ${id} for update`;
      if (!before) throw new UserError("Admin not found.", "not-found");
      if (id === admin.id && (role !== "super_admin" || status !== "active")) {
        throw new UserError("You can't remove your own Super Admin access or disable yourself.", "self");
      }
      if (before.role === "super_admin" && (role !== "super_admin" || status !== "active")) {
        const [{ n }] = await tx<{ n: number }[]>`select count(*)::int as n from admin_users where role = 'super_admin' and status = 'active' and id <> ${id}`;
        if (n === 0) throw new UserError("There must always be at least one active Super Admin.", "last-super");
      }
      await tx`update admin_users set role = ${role}, status = ${status}, extra_permissions = ${role === "super_admin" ? [] : extra}::text[], updated_at = now() where id = ${id}`;
      if (status === "disabled") await tx`update admin_sessions set revoked_at = now() where admin_id = ${id} and revoked_at is null`;
      await audit(tx, admin, {
        action: status !== before.status ? (status === "disabled" ? "admin.disabled" : "admin.enabled") : "admin.permissions_changed",
        entityType: "admin_user",
        entityId: id,
        summary: before.email,
        before: { role: before.role, status: before.status, extra: before.extra_permissions },
        after: { role, status, extra },
        ip,
      });
    });
    return null;
  }, "Admin updated.");
}

export async function adminResetLinkAction(fd: FormData): Promise<ActionResult<null>> {
  // Returns the link in the message so a Super Admin can pass it on when email isn't configured.
  let link = "";
  const r = await run(async () => {
    const admin = await authorize("admins.manage");
    const id = uuid.parse(fd.get("id"));
    const [a] = await db()<{ email: string; status: string }[]>`select email, status from admin_users where id = ${id}`;
    if (!a || a.status !== "active") throw new UserError("Only active admins can be sent a reset link.", "invalid-state");
    link = await createResetToken(id, admin.id);
    await audit(db(), admin, { action: "admin.reset_link_created", entityType: "admin_user", entityId: id, summary: a.email });
    return null;
  });
  return r.ok ? { ...r, message: `One-hour reset link (share privately): ${link}` } : r;
}

/* ---------------- Notification templates ---------------- */

export async function saveTemplateAction(fd: FormData): Promise<ActionResult<null>> {
  return run(async () => {
    const admin = await authorize("notifications.manage");
    const v = z
      .object({
        key: z.string().regex(/^[a-z_]+$/),
        subject: z.string().trim().min(3).max(200),
        body: z.string().trim().min(10).max(5000),
        enabled: checkbox,
      })
      .parse(formObject(fd));
    await db().begin(async (tx) => {
      const [before] = await tx<{ subject: string; body: string; enabled: boolean }[]>`select subject, body, enabled from notification_templates where key = ${v.key} for update`;
      if (!before) throw new UserError("Template not found.", "not-found");
      if (v.key === "password_reset" && !v.enabled) throw new UserError("The password reset email can't be turned off.", "validation");
      await tx`update notification_templates set subject = ${v.subject}, body = ${v.body}, enabled = ${v.enabled}, updated_at = now(), updated_by = ${admin.id} where key = ${v.key}`;
      await audit(tx, admin, { action: "notification_template.updated", entityType: "notification_template", entityId: v.key, before, after: v });
    });
    return null;
  }, "Template saved.");
}

export async function markAlertsReadAction(): Promise<ActionResult<null>> {
  return run(async () => {
    await authorize("dashboard.view");
    await db()`update notifications set read_at = now() where channel = 'dashboard' and read_at is null`;
    return null;
  }, "All alerts marked as read.");
}
