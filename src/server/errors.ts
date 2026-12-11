import "server-only";
import { AuthError } from "./auth";
import { NotConfiguredError, describeDbFailure } from "./db";

/** An error whose message is safe to show to the person who caused it. */
export class UserError extends Error {
  constructor(
    message: string,
    readonly code: string = "invalid",
    readonly data?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "UserError";
  }
}

export type ActionResult<T = undefined> =
  | { ok: true; data: T; message?: string }
  | { ok: false; error: string; code?: string; fields?: Record<string, string>; data?: Record<string, unknown> };

export function pgCode(e: unknown): string | undefined {
  return typeof e === "object" && e && "code" in e ? String((e as { code: unknown }).code) : undefined;
}
export function pgConstraint(e: unknown): string | undefined {
  return typeof e === "object" && e && "constraint_name" in e
    ? String((e as { constraint_name: unknown }).constraint_name)
    : undefined;
}

/** Converts any thrown error into a safe ActionResult. Unknown errors are logged, never leaked. */
export function toResult(e: unknown): ActionResult<never> {
  if (e instanceof UserError) return { ok: false, error: e.message, code: e.code, data: e.data };
  if (e instanceof AuthError) return { ok: false, error: e.message, code: e.code };
  if (e instanceof NotConfiguredError) {
    console.error("[config]", e.message);
    return { ok: false, error: "This feature isn't set up yet. An administrator needs to finish configuration.", code: "not-configured" };
  }
  if (typeof e === "object" && e && "issues" in e) {
    const issues = (e as { issues: { path: PropertyKey[]; message: string }[] }).issues;
    const fields: Record<string, string> = {};
    for (const i of issues) fields[String(i.path[0] ?? "form")] ??= i.message;
    return { ok: false, error: issues[0]?.message ?? "Check the highlighted fields.", code: "validation", fields };
  }
  const db = describeDbFailure(e);
  if (db) {
    console.error(`[db] ${db.reason}. ${db.help}`, e);
    if (db.reason === "database update not applied")
      return { ok: false, error: "This is paused while the site is being updated. Nothing was changed. Please try again a little later.", code: "db-unavailable" };
    return { ok: false, error: `The site can't reach its database (${db.reason}). Please try again shortly.`, code: "db-unavailable" };
  }
  console.error("[action] unexpected error", e);
  return { ok: false, error: "Something went wrong on our side. Nothing was changed. Please try again.", code: "server" };
}

export async function run<T>(fn: () => Promise<T>, message?: string): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn(), message };
  } catch (e) {
    // Let Next.js redirects / notFound propagate.
    if (typeof e === "object" && e && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_")) throw e;
    return toResult(e);
  }
}
