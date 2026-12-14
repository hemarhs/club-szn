import "server-only";
import { createHmac, randomInt, randomUUID } from "node:crypto";
import { z } from "zod";
import { db } from "./db";
import { safeEqual, sha256, signingKey } from "./crypto";
import { UserError } from "./errors";
import { emailConfigured, sendDirectEmail } from "./notify";
import { getSetting, paymentReady } from "./settings";
import { rateLimit, requestMeta } from "./request";

export const checkoutEmail = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address").max(160));
const destination = z.object({ eventSlug: z.string().trim().min(1).max(120), email: checkoutEmail });
const validityMs = 10 * 60_000;
const invalidCode = "Check your six-digit code or request a new one.";

function signature(email: string, event: string, id: string, expires: string, code: string) {
  const secret = process.env.TICKET_SIGNING_SECRET;
  if (!secret || secret.length < 32) throw new UserError("Email verification is unavailable. Please try again later.");
  return createHmac("sha256", signingKey("checkout-otp"))
    .update(JSON.stringify(["checkout-email-v1", email, event, id, expires, code]))
    .digest("base64url");
}

export async function requestCheckoutCode(raw: unknown) {
  const { email, eventSlug } = destination.parse(raw);
  if (!emailConfigured()) throw new UserError("Email verification is unavailable. Please try again later.");
  const { ip } = await requestMeta();
  if (!(await rateLimit(`checkout-send-ip:${ip}`, 12, 600)).allowed)
    throw new UserError("Too many code requests. Try again in ten minutes.");
  const [event] = await db()<{ title: string }[]>`
    select title from events where slug = ${eventSlug} and status = 'published' and booking_mode = 'tickets'
      and (publish_at is null or publish_at <= now())
      and (booking_opens_at is null or booking_opens_at <= now())
      and (coalesce(booking_closes_at, starts_at) is null or coalesce(booking_closes_at, starts_at) > now())`;
  if (!event || !paymentReady(await getSetting("payment"))) throw new UserError("Booking is closed for this event.");
  const [template] = await db()`select enabled from notification_templates where key = 'payment_verified'`;
  if (!template?.enabled || !(await getSetting("system")).emailEnabled)
    throw new UserError("Ticket email delivery is unavailable. Please try again later.");
  if (!(await rateLimit(`checkout-send-email:${sha256(email)}`, 1, 60)).allowed)
    throw new UserError("Wait a minute before requesting another code.");
  const id = randomUUID();
  const expires = String(Date.now() + validityMs);
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const proof = signature(email, eventSlug, id, expires, code);
  const sent = await sendDirectEmail(
    email,
    "Your CLUB SZN checkout code",
    `Enter ${code} to verify your email for ${event.title}. This code expires in 10 minutes.`,
  );
  if (!sent.ok) throw new UserError("We couldn’t send the code. Please check the address and try again.");
  return { challenge: `${id}.${expires}.${proof}` };
}

/** The challenge id is also the unique booking key, so a verified code reserves at most one booking. */
export async function verifyCheckoutCode(email: string, event: string, challenge: string, code: string) {
  const match = /^([a-f0-9-]{36})\.(\d{13})\.([A-Za-z0-9_-]{43})$/.exec(challenge);
  if (!match || Number(match[2]) <= Date.now()) throw new UserError(invalidCode);
  const [, id, expires, proof] = match;
  if (!(await rateLimit(`checkout-code:${id}`, 6, 600)).allowed)
    throw new UserError("Too many attempts. Request a new code.");
  if (!safeEqual(proof, signature(email, event, id, expires, code))) throw new UserError(invalidCode);
  return id;
}
