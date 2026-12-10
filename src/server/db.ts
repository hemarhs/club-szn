import "server-only";
import postgres, { type Sql, type ISql, type TransactionSql } from "postgres";

/**
 * Server-only Postgres connection (Supabase Postgres in production).
 *
 * DATABASE_URL must never be exposed to the browser: it is read only here,
 * and this module is guarded by `server-only`.
 *
 * On Vercel, use Supabase's *transaction pooler* URL (port 6543). Prepared
 * statements are off, which is what a transaction-mode pooler needs.
 */
declare global {
  var __szn_sql: Sql | undefined;
}

export function isDbConfigured() {
  return Boolean(process.env.DATABASE_URL);
}

export class NotConfiguredError extends Error {
  constructor(what: string) {
    super(`${what} is not configured`);
    this.name = "NotConfiguredError";
  }
}

export function db(): Sql {
  const url = process.env.DATABASE_URL;
  if (!url) throw new NotConfiguredError("DATABASE_URL");
  if (!globalThis.__szn_sql) {
    const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
    globalThis.__szn_sql = postgres(url, {
      max: Number(process.env.DATABASE_POOL_MAX || 5),
      idle_timeout: 20,
      connect_timeout: 10, // fail fast with a clear error instead of hanging on an unreachable host
      prepare: false,
      ssl: local ? false : "require",
      onnotice: () => {},
    });
  }
  return globalThis.__szn_sql;
}

export type { Sql };
export type Tx = TransactionSql;
export type Q = ISql;

/**
 * Encodes a value for a jsonb parameter. Passing JSON.stringify(...) to a `::jsonb` parameter would
 * double-encode it (the driver JSON-encodes jsonb parameters itself) and store a JSON *string*.
 */
export function jsonb(value: unknown) {
  if (value === undefined || value === null) return null;
  return db().json(value as Parameters<Sql["json"]>[0]);
}

/**
 * Explains a database connection failure: `reason` is short and safe to show on screen,
 * `help` says how to fix it (server logs and `npm run db:check`). Null for other errors.
 */
export function describeDbFailure(e: unknown): { reason: string; help: string } | null {
  if (!e || typeof e !== "object") return null;
  const code = String((e as { code?: unknown }).code ?? "");
  const msg = String((e as { message?: unknown }).message ?? "");
  const pooler = "Use Supabase's Transaction pooler URL (Connect → Transaction pooler, host …pooler.supabase.com, port 6543).";
  if (code === "CONNECT_TIMEOUT" || code === "ETIMEDOUT") return { reason: "connection timed out", help: `The database didn't answer. ${pooler} The direct db.….supabase.co address doesn't work from Vercel.` };
  if (code === "ENOTFOUND" || code === "EAI_AGAIN") return { reason: "database host not found", help: "The host name in DATABASE_URL is wrong. Copy it again from Supabase → Connect." };
  if (code === "ECONNREFUSED" || code === "EHOSTUNREACH" || code === "ENETUNREACH") return { reason: "database unreachable", help: `The host refused the connection. ${pooler}` };
  if (code === "28P01" || /password authentication failed/i.test(msg))
    return { reason: "wrong database password", help: "Replace [YOUR-PASSWORD] in DATABASE_URL with the real password. If it contains symbols like @ # / ? %, reset it in Supabase to letters and numbers only." };
  if (/tenant or user not found/i.test(msg)) return { reason: "wrong database user", help: "The user part of DATABASE_URL doesn't match the project. Copy the pooler URL again from Supabase → Connect." };
  if (code === "42P01") return { reason: "database tables missing", help: "Run `npm run db:migrate` with this DATABASE_URL." };
  return null;
}
