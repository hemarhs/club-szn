import "server-only";
import { db, type Sql, type Tx, type Q } from "./db";
import { getSetting } from "./settings";

/**
 * Notification architecture.
 *
 *  1. Inside the business transaction, `queue()` writes rows with status
 *     'pending' (so a notification can never claim to exist for a change
 *     that rolled back).
 *  2. After commit, `deliver()` sends them through the configured provider
 *     and records the real outcome: 'sent' (provider accepted it),
 *     'failed' (provider error, with the message) or 'skipped' (no
 *     provider configured: nothing was sent).
 *
 * Email: Resend (RESEND_API_KEY + EMAIL_FROM).
 * WhatsApp: integration point only. Business-initiated WhatsApp messages
 * need Meta-approved templates, so it stays 'skipped' until that's set up.
 * Dashboard: shown in the admin bell; always "sent" on insert.
 */

export type TemplateKey =
  | "booking_created"
  | "payment_submitted"
  | "payment_verified"
  | "payment_rejected"
  | "booking_expired"
  | "ticket_issued"
  | "booking_cancelled"
  | "event_update"
  | "password_reset";

export const TEMPLATE_LABELS: Record<TemplateKey, string> = {
  booking_created: "Booking created",
  payment_submitted: "Payment submitted",
  payment_verified: "Payment verified",
  payment_rejected: "Payment rejected",
  booking_expired: "Booking expired",
  ticket_issued: "Ticket issued",
  booking_cancelled: "Booking cancelled",
  event_update: "Event update",
  password_reset: "Admin password reset",
};

export function render(text: string, vars: Record<string, string | number | null | undefined>) {
  return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k: string) => {
    const v = vars[k];
    return v === null || v === undefined ? "" : String(v);
  });
}

export function emailConfigured() {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

export function whatsappConfigured() {
  return false; // See docs/ADMIN_SETUP.md → WhatsApp. Requires approved templates.
}

/** Queue a customer notification on every enabled channel. Returns notification ids. */
export async function queue(
  sql: Q,
  key: TemplateKey,
  to: { email?: string | null; phone?: string | null },
  vars: Record<string, string | number | null | undefined>,
  bookingId: string | null = null,
) {
  const [tpl] = await sql<{ subject: string; body: string; enabled: boolean }[]>`
    select subject, body, enabled from notification_templates where key = ${key}`;
  if (!tpl || !tpl.enabled) return [] as string[];
  const subject = render(tpl.subject, vars);
  const body = render(tpl.body, vars);
  const ids: string[] = [];
  if (to.email) {
    const [r] = await sql<{ id: string }[]>`
      insert into notifications (channel, template_key, recipient, booking_id, subject, body)
      values ('email', ${key}, ${to.email}, ${bookingId}, ${subject}, ${body}) returning id`;
    ids.push(r.id);
  }
  const system = await getSetting("system", sql);
  if (to.phone && system.whatsappEnabled) {
    const [r] = await sql<{ id: string }[]>`
      insert into notifications (channel, template_key, recipient, booking_id, subject, body)
      values ('whatsapp', ${key}, ${to.phone}, ${bookingId}, ${subject}, ${body}) returning id`;
    ids.push(r.id);
  }
  return ids;
}

/** Admin-facing alert shown in the dashboard bell. */
export async function notifyAdmins(sql: Q, key: string, message: string, bookingId: string | null = null) {
  await sql`
    insert into notifications (channel, template_key, recipient, booking_id, body, status, sent_at)
    values ('dashboard', ${key}, 'admins', ${bookingId}, ${message}, 'sent', now())`;
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

function emailHtml(subject: string, body: string) {
  const paragraphs = escapeHtml(body)
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 16px">${p.replace(/\n/g, "<br>").replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" style="color:#a98bff">$1</a>')}</p>`)
    .join("");
  return `<!doctype html><html><body style="margin:0;background:#08070b;padding:32px 16px;font-family:Helvetica,Arial,sans-serif;color:#f1eee9">
<table role="presentation" width="100%" style="max-width:560px;margin:0 auto;background:#141319;border:1px solid #2a2731">
<tr><td style="padding:22px 28px;border-bottom:1px solid #2a2731;font-weight:700;letter-spacing:.2em;font-size:12px;color:#cbbaf7">CLUB SZN</td></tr>
<tr><td style="padding:28px;font-size:15px;line-height:1.6">
<h1 style="font-size:20px;margin:0 0 18px;color:#fff">${escapeHtml(subject)}</h1>${paragraphs}</td></tr></table></body></html>`;
}

async function sendEmail(to: string, subject: string, body: string) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM,
        to: [to],
        reply_to: process.env.EMAIL_REPLY_TO || undefined,
        subject,
        text: body,
        html: emailHtml(subject, body),
      }),
      signal: ctrl.signal,
    });
    const data = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!res.ok) return { ok: false as const, error: data.message || `Email provider returned ${res.status}` };
    return { ok: true as const, id: data.id ?? null };
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "Email send failed" };
  } finally {
    clearTimeout(t);
  }
}

/** Sends queued notifications and records what really happened. Never throws. */
export async function deliver(ids: string[]) {
  if (!ids.length) return;
  const sql = db();
  const rows = await sql<{ id: string; channel: string; recipient: string; subject: string | null; body: string }[]>`
    select id, channel, recipient, subject, body from notifications
     where id = any(${ids}::uuid[]) and status = 'pending'`;
  const system = await getSetting("system");
  for (const n of rows) {
    try {
      if (n.channel === "email") {
        if (!emailConfigured() || !system.emailEnabled) {
          await sql`update notifications set status = 'skipped',
                    error = ${emailConfigured() ? "Email is turned off in Settings" : "Email provider not configured (RESEND_API_KEY, EMAIL_FROM)"}
                    where id = ${n.id}`;
          continue;
        }
        const r = await sendEmail(n.recipient, n.subject ?? "CLUB SZN", n.body);
        if (r.ok) {
          await sql`update notifications set status = 'sent', sent_at = now(), provider_message_id = ${r.id} where id = ${n.id}`;
        } else {
          console.error(`[notify] email ${n.id} failed: ${r.error}`);
          await sql`update notifications set status = 'failed', error = ${r.error.slice(0, 500)} where id = ${n.id}`;
        }
      } else if (n.channel === "whatsapp") {
        await sql`update notifications set status = 'skipped', error = 'WhatsApp provider not connected' where id = ${n.id}`;
      }
    } catch (e) {
      console.error(`[notify] ${n.id} error`, e);
    }
  }
}

/** Sends directly without a template row (used for password reset). */
export async function sendDirectEmail(to: string, subject: string, body: string) {
  if (!emailConfigured()) return { ok: false as const, error: "Email provider not configured" };
  return sendEmail(to, subject, body);
}
