import "server-only";
import { z } from "zod";
import { db } from "./db";
import { randomToken, sha256 } from "./crypto";
import { siteUrl } from "./request";

export const passwordSchema = z
  .string()
  .min(10, "Use at least 10 characters")
  .max(200)
  .refine((p) => /[A-Za-z]/.test(p) && /[0-9]/.test(p), "Use letters and at least one number");


/** One-hour, single-use reset link. Server-only: never export from a "use server" file. */
export async function createResetToken(adminId: string, createdBy: string | null) {
  const token = randomToken(32);
  await db()`
    insert into password_reset_tokens (admin_id, token_hash, expires_at, created_by)
    values (${adminId}, ${sha256(token)}, now() + interval '60 minutes', ${createdBy})`;
  return `${siteUrl()}/admin/reset-password?token=${token}`;
}

