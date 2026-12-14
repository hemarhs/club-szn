/** Reject missing values, deployment placeholders and obvious low-diversity defaults.
 * No format check can establish the entropy of a provisioned credential. */
function usable(value: string | undefined, minimum: number) {
  if (!value || value.trim().length < minimum) return false;
  if (/^(?:dev-only-|change[-_ ]?me|replace[-_ ]?me|\[?your[-_ ]|example[-_ ])/i.test(value.trim())) return false;
  return new Set(value.trim()).size >= 8;
}

export function signingConfigured() {
  const value = process.env.TICKET_SIGNING_SECRET;
  return process.env.NODE_ENV === "production" ? usable(value, 32) : (value?.length ?? 0) >= 32;
}

export function cronConfigured() {
  const value = process.env.CRON_SECRET;
  return process.env.NODE_ENV === "production" ? usable(value, 16) : (value?.length ?? 0) >= 16;
}

export function databaseConfigured() {
  const value = process.env.DATABASE_URL;
  if (!value || process.env.NODE_ENV !== "production") return Boolean(value);
  try {
    const url = new URL(value);
    return ["postgres:", "postgresql:"].includes(url.protocol) && !!url.hostname &&
      !!url.username && usable(decodeURIComponent(url.password), 12);
  } catch {
    return false;
  }
}
