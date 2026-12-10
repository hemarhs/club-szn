#!/usr/bin/env node
// Checks DATABASE_URL and explains what's wrong:  npm run db:check
import postgres from "postgres";
import { loadEnv } from "./env.mjs";

loadEnv();
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("✗ DATABASE_URL is empty. Put it in .env.local (see docs/ADMIN_SETUP.md).");
  process.exit(1);
}
let u;
try {
  u = new URL(url);
} catch {
  console.error("✗ DATABASE_URL isn't a valid URL. If your password has symbols like @ # / ? %, reset it in Supabase to letters and numbers only.");
  process.exit(1);
}
const host = u.hostname;
const port = u.port || "5432";
console.log(`Host: ${host}  Port: ${port}  User: ${decodeURIComponent(u.username)}`);
if (url.includes("[YOUR-PASSWORD]")) console.warn("✗ The URL still contains [YOUR-PASSWORD]. Replace it with your database password.");
if (/^db\..*\.supabase\.co$/.test(host)) console.warn("! This is the DIRECT connection host. Vercel can't reach it (IPv6 only). Use the Transaction pooler URL (…pooler.supabase.com:6543).");
else if (/pooler\.supabase\.com$/.test(host) && port !== "6543") console.warn("! This is the pooler host but not port 6543. Use the Transaction pooler (port 6543).");

const local = /^(localhost|127\.0\.0\.1)$/.test(host);
const sql = postgres(url, { prepare: false, connect_timeout: 10, ssl: local ? false : "require", max: 1, onnotice: () => {} });
try {
  const t = Date.now();
  await sql`select 1`;
  console.log(`✓ Connected in ${Date.now() - t} ms`);
  const [{ n }] = await sql`select count(*)::int n from information_schema.tables where table_schema = 'public' and table_name in ('events','bookings','payments','admin_users','audit_logs')`;
  if (n < 5) console.log("✗ Tables are missing. Run: npm run db:migrate");
  else {
    const [{ admins }] = await sql`select count(*)::int admins from admin_users where status = 'active'`;
    console.log(`✓ Tables exist. Active admins: ${admins}${admins ? "" : "  → create one: npm run admin:create -- --email you@example.com --name \"Your Name\""}`);
  }
} catch (e) {
  const code = e?.code ?? "";
  const msg = e?.message ?? String(e);
  console.error(`✗ Connection failed: ${code} ${msg}`);
  if (code === "CONNECT_TIMEOUT" || code === "ETIMEDOUT") console.error("  The server didn't answer. Use Supabase → Connect → Transaction pooler URL (port 6543).");
  else if (code === "28P01" || /password authentication failed/i.test(msg)) console.error("  Wrong password. Replace [YOUR-PASSWORD] with your real database password (reset it in Supabase → Database settings if unsure).");
  else if (/tenant or user not found/i.test(msg)) console.error("  The user name doesn't match. Copy the pooler URL again from Supabase → Connect.");
  else if (code === "ENOTFOUND") console.error("  Host not found. Copy the URL again from Supabase → Connect.");
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 2 });
}
