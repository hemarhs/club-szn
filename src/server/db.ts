import "server-only";
import { databaseConfigured } from "./production-config";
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
  return databaseConfigured();
}

export class NotConfiguredError extends Error {
  constructor(what: string) {
    super(`${what} is not configured`);
    this.name = "NotConfiguredError";
  }
}

// Every query has a deadline, so a page can never hang on the database:
//  - queue_timeout: max wait for a free pool connection;
//  - query_timeout: max time for a query, after which it is cancelled;
//  - cancel_timeout: if the server doesn't answer the cancel (a dead socket after a
//    serverless freeze, laptop sleep or a pooler drop), the connection is destroyed.
const QUERY_TIMEOUT_S = Number(process.env.DATABASE_QUERY_TIMEOUT || 20);
/** A pool idle longer than this is replaced: its sockets may have died while the process was frozen. */
const STALE_AFTER_MS = 60_000;

declare global {
  var __szn_sql_used: number | undefined;
}

export function db(): Sql {
  const url = process.env.DATABASE_URL;
  if (!url || !isDbConfigured()) throw new NotConfiguredError("DATABASE_URL");
  const now = Date.now();
  const last = globalThis.__szn_sql_used ?? now;
  if (globalThis.__szn_sql && now - last > STALE_AFTER_MS) {
    // Don't wait on sockets that may be dead; in-flight queries (if any) keep their connection.
    globalThis.__szn_sql.end({ timeout: 5 }).catch(() => {});
    globalThis.__szn_sql = undefined;
  }
  globalThis.__szn_sql_used = now;
  if (!globalThis.__szn_sql) {
    const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
    globalThis.__szn_sql = postgres(url, {
      max: Number(process.env.DATABASE_POOL_MAX || 6),
      // One query at a time per connection. postgres.js otherwise pipelines extra queries onto
      // busy connections, which Supabase's transaction pooler (Supavisor) doesn't handle reliably:
      // some of the pipelined queries never get an answer, so pages hang until a timeout.
      max_pipeline: 1,
      idle_timeout: 20,
      max_lifetime: 60 * 10,
      connect_timeout: 10, // fail fast with a clear error instead of hanging on an unreachable host
      queue_timeout: 10,
      query_timeout: QUERY_TIMEOUT_S,
      cancel_timeout: 5,
      keep_alive: 30,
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
  if (code === "QUERY_TIMEOUT" || code === "QUEUE_TIMEOUT" || code === "CANCEL_UNANSWERED" || code === "57014")
    return { reason: "database too slow to answer", help: "Run `npm run db:check` to see if something is blocking the database (add `-- --fix` to clear it)." };
  if (code === "42P01" || code === "42703")
    return { reason: "database update not applied", help: "The code expects a newer database layout. Run `npm run db:migrate` with this DATABASE_URL." };
  return null;
}
