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
