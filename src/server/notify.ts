import "server-only";
import { createTransport } from "nodemailer";
import QRCode from "qrcode";
import { signTicket } from "./crypto";
import { db, type Q } from "./db";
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
 * Email: Gmail SMTP using the club mailbox and a Google app password.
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

function gmailCredentials() {
  const user = process.env.GMAIL_USER?.trim();
  const pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, "");
  if (!user || !/^[a-z0-9.]+@gmail\.com$/i.test(user) || pass?.length !== 16) return null;
  return { user, pass };
}

export function emailConfigured() {
  return Boolean(gmailCredentials());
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

type TicketImage = { filename: string; cid: string; content: Buffer };

async function ticketImages(bookingId: string) {
  const rows = await db()<{ code: string }[]>`
    select t.code from tickets t join bookings b on b.id = t.booking_id
     where b.id = ${bookingId} and b.status = 'confirmed' order by t.seq`;
  if (!rows.length) throw new Error("Confirmed tickets are unavailable");
  return Promise.all(rows.map(async ({ code }) => ({
    filename: code + ".png",
    cid: code,
    content: await QRCode.toBuffer(signTicket(code), { width: 280, margin: 4 }),
  })));
}

function emailHtml(subject: string, body: string, tickets: TicketImage[]) {
  const paragraphs = escapeHtml(body)
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 16px">${p.replace(/\n/g, "<br>").replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" style="color:#a98bff">$1</a>')}</p>`)
    .join("");
  const passes = tickets.map(({ cid }) => {
    const id = escapeHtml(cid);
    return `<p><strong>Ticket ID ${id}</strong><br><img src="cid:${id}" width="220" height="220" alt="Entry QR for ${id}"></p>`;
  }).join("");
  return `<!doctype html><html><body style="margin:0;background:#08070b;padding:32px 16px;font-family:Helvetica,Arial,sans-serif;color:#f1eee9">
<table role="presentation" width="100%" style="max-width:560px;margin:0 auto;background:#141319;border:1px solid #2a2731">
<tr><td style="padding:22px 28px;border-bottom:1px solid #2a2731;font-weight:700;letter-spacing:.2em;font-size:12px;color:#cbbaf7">CLUB SZN</td></tr>
<tr><td style="padding:28px;font-size:15px;line-height:1.6">
<h1 style="font-size:20px;margin:0 0 18px;color:#fff">${escapeHtml(subject)}</h1>${paragraphs}${passes}</td></tr></table></body></html>`;
}

async function sendEmail(to: string, subject: string, body: string, tickets: TicketImage[] = []) {
  const auth = gmailCredentials();
  if (!auth) return { ok: false as const, error: "Gmail is not configured" };

  const transport = createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth,
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 15000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  try {
    const result = await transport.sendMail({
      from: { name: "CLUB SZN", address: auth.user },
      to: { name: "", address: to },
      // Normalize after interpolation, including previously queued messages.
      subject: subject.replace(/[\r\n]+/g, " "),
      text: [body, ...tickets.map(t => "Ticket ID " + t.cid)].join("\n"),
      html: emailHtml(subject, body, tickets),
      attachments: tickets,
    });
    return { ok: true as const, id: result.messageId };
  } catch (error) {
    const code = error instanceof Error && "code" in error ? error.code : null;
    const reason = code === "EAUTH" ? "Check the Gmail account and app password" : "Gmail could not send the email";
    return { ok: false as const, error: reason };
  }
}

/** Sends queued notifications and records what really happened. Never throws. */
export async function deliver(ids: string[]) {
  if (!ids.length) return;
  const sql = db();
  const rows = await sql<{ id: string; channel: string; recipient: string; subject: string | null; body: string; template_key: string; booking_id: string | null }[]>`
    select id, channel, recipient, subject, body, template_key, booking_id from notifications
     where id = any(${ids}::uuid[]) and status = 'pending'`;
  const system = await getSetting("system");
  for (const n of rows) {
    try {
      if (n.channel === "email") {
        if (!emailConfigured() || !system.emailEnabled) {
          await sql`update notifications set status = 'skipped',
                    error = ${emailConfigured() ? "Email is turned off in Settings" : "Configure GMAIL_USER and GMAIL_APP_PASSWORD"}
                    where id = ${n.id}`;
          continue;
        }
        const tickets = n.template_key === "payment_verified" && n.booking_id ? await ticketImages(n.booking_id) : [];
        const r = await sendEmail(n.recipient, n.subject ?? "CLUB SZN", n.body, tickets);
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
      await sql`update notifications set status = 'failed', error = 'Could not prepare or deliver notification'
                where id = ${n.id} and status = 'pending'`.catch(() => {});
      console.error(`[notify] ${n.id} error`, e);
    }
  }
}

/** Sends directly without a template row (password resets and checkout verification). */
export async function sendDirectEmail(to: string, subject: string, body: string) {
  if (!emailConfigured()) return { ok: false as const, error: "Email provider not configured" };
  return sendEmail(to, subject, body);
}
