import "server-only";
import { z } from "zod";
import { fromIstInput } from "@/lib/money";

/** Optional text: empty string → null. */
export const optText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional()
    .transform((v) => v ?? null);

/** A site path (/assets/…, /api/media/…) or an https URL. Blocks javascript:, data:, and path traversal. */
export const mediaUrl = z
  .string()
  .trim()
  .max(500)
  .refine((v) => v === "" || (/^\/[A-Za-z0-9/_.,%-]+$/.test(v) && !v.includes("..")) || /^https:\/\/[^\s"'<>]+$/.test(v), "Use an uploaded file, a /assets/… path or an https:// link")
  .transform((v) => (v === "" ? null : v));

export const httpsUrl = z
  .string()
  .trim()
  .max(500)
  .refine((v) => v === "" || /^https:\/\/[^\s"'<>]+$/.test(v), "Use a full https:// link")
  .transform((v) => (v === "" ? null : v));

export const istDateTime = z
  .string()
  .trim()
  .transform((v, ctx) => {
    if (!v) return null;
    const d = fromIstInput(v);
    if (!d) {
      ctx.addIssue({ code: "custom", message: "Use a valid date and time" });
      return z.NEVER;
    }
    return d;
  });

export const lines = (maxItems: number, maxLen: number) =>
  z
    .string()
    .max(maxItems * (maxLen + 2))
    .transform((v) =>
      v
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .slice(0, maxItems)
        .map((l) => l.slice(0, maxLen)),
    );

export const checkbox = z
  .union([z.literal("on"), z.literal("true"), z.literal("")])
  .nullable()
  .optional() // an unchecked checkbox is absent from the form data
  .transform((v) => v === "on" || v === "true");

export const uuid = z.uuid("Invalid id");

export function formObject(fd: FormData) {
  const o: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string") o[k] = v;
  return o;
}
