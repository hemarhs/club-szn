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
const sql = postgres(url, { prepare: false, connect_timeout: 10, ssl: local ? false : "require", max: 4, onnotice: () => {} });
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

  // Is anything blocking queries? (Pages stuck on "SZN." / admin not loading / "statement timeout".)
  const [{ st }] = await sql`select current_setting('statement_timeout') as st`;
  console.log(`  statement_timeout: ${st}`);
  const timed = async (label, q) => {
    const t0 = Date.now();
    const timer = new Promise((_, rej) => setTimeout(() => rej(new Error("no answer after 8 s")), 8000));
    try {
      await Promise.race([q, timer]);
      console.log(`✓ ${label} answered in ${Date.now() - t0} ms`);
      return true;
    } catch (e) {
      console.log(`✗ ${label}: ${e?.message ?? e}`);
      return false;
    }
  };
  const reads = await Promise.all(
    ["events", "bookings", "payments", "customers"].map((table) => timed(`Read ${table}`, sql.unsafe(`select count(*) from ${table}`))),
  );
  const ok = reads.every(Boolean);
  // Sessions that hold locks other queries are waiting on, or sit "idle in transaction".
  const stuck = await sql`
    select pid, state, extract(epoch from now() - coalesce(xact_start, query_start))::int as secs,
           left(query, 90) as query,
           exists (select 1 from pg_stat_activity w where a.pid = any(pg_blocking_pids(w.pid))) as blocking
      from pg_stat_activity a
     where datname = current_database() and pid <> pg_backend_pid()
       and (exists (select 1 from pg_stat_activity w where a.pid = any(pg_blocking_pids(w.pid)))
            or (state like 'idle in transaction%' and now() - state_change > interval '30 seconds'))
     order by secs desc`;
  if (stuck.length) {
    console.log(`\n! ${stuck.length} database session(s) are blocking other queries:`);
    for (const s of stuck) console.log(`  pid ${s.pid} · ${s.state} · open ${s.secs}s${s.blocking ? " · BLOCKING" : ""} · ${s.query?.replace(/\s+/g, " ")}`);
    if (process.argv.includes("--fix")) {
      for (const s of stuck) {
        const [{ done }] = await sql`select pg_terminate_backend(${s.pid}) as done`;
        console.log(`  ${done ? "✓ ended" : "✗ couldn't end"} pid ${s.pid}`);
      }
      console.log("  Run npm run db:check again to confirm.");
    } else {
      console.log("  To end them, run:  npm run db:check -- --fix   (only ends the stuck sessions, no data is deleted)");
    }
  } else {
    console.log(ok ? "✓ No stuck or blocked sessions." : "  No stuck sessions found, but reads are slow: check Supabase → Reports / project status.");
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
