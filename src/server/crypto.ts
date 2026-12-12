import "server-only";
import crypto from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(crypto.scrypt) as (
  password: string,
  salt: Buffer,
  keylen: number,
  options: crypto.ScryptOptions,
) => Promise<Buffer>;

const N = 32768;
const R = 8;
const P = 1;

/** scrypt$N$r$p$salt$hash — same format as scripts/create-admin.mjs */
export async function hashPassword(password: string) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password.normalize("NFKC"), salt, 64, { N, r: R, p: P, maxmem: 256 * N * R });
  return `scrypt$${N}$${R}$${P}$${salt.toString("base64")}$${key.toString("base64")}`;
}

// A fixed hash used to keep timing similar when the account doesn't exist.
let dummyHash: Promise<string> | null = null;

export async function verifyPassword(password: string, stored: string | null | undefined) {
  if (!stored) {
    dummyHash ??= hashPassword("not-a-real-password");
    await verifyPassword(password, await dummyHash);
    return false;
  }
  const [alg, n, r, p, saltB64, hashB64] = stored.split("$");
  if (alg !== "scrypt") return false;
  const expected = Buffer.from(hashB64, "base64");
  const key = await scrypt(password.normalize("NFKC"), Buffer.from(saltB64, "base64"), expected.length, {
    N: Number(n),
    r: Number(r),
    p: Number(p),
    maxmem: 256 * Number(n) * Number(r),
  });
  return key.length === expected.length && crypto.timingSafeEqual(key, expected);
}

export function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString("base64url");
}

export function sha256(value: string) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

const ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"; // no 0/O/1/I

export function randomCode(length: number) {
  const bytes = crypto.randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) out += ALPHABET[bytes[i] % 32];
  return out;
}

function ticketSecret() {
  const s = process.env.TICKET_SIGNING_SECRET;
  if (!s || s.length < 32) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("TICKET_SIGNING_SECRET must be set (32+ characters) in production");
    }
    return "dev-only-ticket-secret-do-not-use-in-production";
  }
  return s;
}

/**
 * The private link token for a booking: derived from its id, so links in
 * every email stay valid and can be rebuilt, yet can't be guessed without
 * the server secret. Only its hash is stored (bookings.access_hash).
 */
export function bookingToken(bookingId: string) {
  return crypto.createHmac("sha256", ticketSecret()).update(`booking:${bookingId}`).digest("base64url").slice(0, 32);
}

/** QR payload: SZN1.<ticketCode>.<signature>. The signature stops forged codes. */
export function signTicket(code: string) {
  const sig = crypto.createHmac("sha256", ticketSecret()).update(code).digest("base64url").slice(0, 22);
  return `SZN1.${code}.${sig}`;
}

export type ParsedTicket = { code: string; signed: boolean; validSignature: boolean };

export function parseTicketPayload(raw: string): ParsedTicket | null {
  const value = raw.trim();
  const m = value.match(/^SZN1\.(TKT-[A-Z0-9]{4}-[A-Z0-9]{4})\.([A-Za-z0-9_-]{22})$/);
  if (m) {
    return { code: m[1], signed: true, validSignature: safeEqual(signTicket(m[1]), value) };
  }
  const plain = value.toUpperCase().replace(/\s+/g, "");
  const p = plain.match(/^(?:TKT-?)?([A-Z0-9]{4})-?([A-Z0-9]{4})$/);
  if (p) return { code: `TKT-${p[1]}-${p[2]}`, signed: false, validSignature: false };
  return null;
}

/** A receipt grants access only to the public payment summary. */
export function receiptSignature(paymentId: string) {
  return crypto.createHmac("sha256", ticketSecret()).update("receipt:" + paymentId).digest("base64url");
}
