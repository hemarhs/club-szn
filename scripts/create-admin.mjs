#!/usr/bin/env node
// Creates (or resets) an admin account from the command line. Use it once to
// create the first Super Admin; after that, manage admins in /admin/settings.
//
//   npm run admin:create -- --email you@example.com --name "Your Name" [--role super_admin]
//
// The password is typed at the hidden prompt (min 10 characters).
import crypto from "node:crypto";
import readline from "node:readline";
import postgres from "postgres";
import { databaseTls } from "../src/server/database-tls.mjs";
import { loadEnv } from "./env.mjs";

loadEnv();
const argv = process.argv.slice(2);
const args = {};
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith("--")) args[argv[i].slice(2)] = argv[i + 1];
}
const email = String(args.email || "").trim().toLowerCase();
const name = String(args.name || "").trim();
const role = args.role || "super_admin";
const usage =
  'Usage: npm run admin:create -- --email you@example.com --name "Your Name" [--role super_admin|event_manager|checkin_staff]';
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !name) {
  console.error(usage);
  process.exit(1);
}
if (!["super_admin", "event_manager", "checkin_staff"].includes(role)) {
  console.error("Unknown role. " + usage);
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is not set. Add it to .env.local first.");
  process.exit(1);
}

function ask(question) {
  if (process.env.ADMIN_PASSWORD) return Promise.resolve(process.env.ADMIN_PASSWORD);
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    let muted = false;
    rl._writeToOutput = (s) => {
      if (!muted) rl.output.write(s);
    };
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write("\n");
      resolve(answer);
    });
    muted = true;
  });
}

function hashPassword(password) {
  const N = 32768;
  const r = 8;
  const p = 1;
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(password.normalize("NFKC"), salt, 64, { N, r, p, maxmem: 256 * N * r });
  return `scrypt$${N}$${r}$${p}$${salt.toString("base64")}$${key.toString("base64")}`;
}

const password = await ask("Password (min 10 characters): ");
if (password.length < 10) {
  console.error("Password must be at least 10 characters.");
  process.exit(1);
}
const sql = postgres(process.env.DATABASE_URL, { ssl: databaseTls(process.env.DATABASE_URL), prepare: false, max: 1, onnotice: () => {} });
try {
  const hash = hashPassword(password);
  const [row] = await sql`
    insert into admin_users (email, name, role, password_hash)
    values (${email}, ${name}, ${role}, ${hash})
    on conflict (lower(email)) do update set password_hash = excluded.password_hash, name = excluded.name,
      role = excluded.role, status = 'active', failed_attempts = 0, locked_until = null, updated_at = now()
    returning id, (xmax = 0) as created`;
  await sql`
    insert into audit_logs (actor, action, entity_type, entity_id, summary)
    values ('cli', ${row.created ? "admin.created" : "admin.reset_cli"}, 'admin_user', ${row.id},
            ${`${email} (${role}) via command line`})`;
  console.log(`${row.created ? "Created" : "Updated"} ${role} ${email}. Sign in at /admin/login`);
} catch (e) {
  console.error("Failed:", e.message);
  process.exitCode = 1;
} finally {
  await sql.end();
}
