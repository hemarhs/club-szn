/** Money is stored in paise. All display uses INR and Asia/Kolkata. */
export const TZ = "Asia/Kolkata";

export function inr(paise: number | null | undefined, opts: { decimals?: boolean } = {}) {
  if (paise === null || paise === undefined) return "—";
  const rupees = paise / 100;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: opts.decimals || rupees % 1 !== 0 ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(rupees);
}

export function compactInr(paise: number) {
  const r = paise / 100;
  if (r >= 1e7) return `₹${(r / 1e7).toFixed(r >= 1e8 ? 0 : 1)} Cr`;
  if (r >= 1e5) return `₹${(r / 1e5).toFixed(r >= 1e6 ? 0 : 1)} L`;
  if (r >= 1e3) return `₹${(r / 1e3).toFixed(r >= 1e4 ? 0 : 1)}K`;
  return inr(paise);
}

type D = Date | string | null | undefined;
const toDate = (d: D) => (d ? (d instanceof Date ? d : new Date(d)) : null);

/** 10 Dec 2026, 9:05 pm */
export function dateTime(d: D) {
  const x = toDate(d);
  if (!x) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: TZ,
  }).format(x);
}

/** 10 Dec 2026 */
export function dateOnly(d: D, opts: { weekday?: boolean } = {}) {
  const x = toDate(d);
  if (!x) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    weekday: opts.weekday ? "short" : undefined,
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: TZ,
  }).format(x);
}

export function timeOnly(d: D) {
  const x = toDate(d);
  if (!x) return "—";
  return new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: TZ }).format(x);
}

/** For <input type="datetime-local"> in IST: "2026-12-10T21:05" */
export function toIstInput(d: D) {
  const x = toDate(d);
  if (!x) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: TZ,
  }).formatToParts(x);
  const g = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return `${g("year")}-${g("month")}-${g("day")}T${g("hour")}:${g("minute")}`;
}

/** Parses an IST datetime-local value ("2026-12-10T21:05") into a Date. */
export function fromIstInput(v: string | null | undefined) {
  if (!v) return null;
  const m = v.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);
  if (!m) return null;
  return new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:00+05:30`);
}

export function relative(d: D, now = Date.now()) {
  const x = toDate(d);
  if (!x) return "—";
  const s = Math.round((x.getTime() - now) / 1000);
  const abs = Math.abs(s);
  const rtf = new Intl.RelativeTimeFormat("en-IN", { numeric: "auto" });
  if (abs < 60) return rtf.format(s, "second");
  if (abs < 3600) return rtf.format(Math.round(s / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(s / 3600), "hour");
  if (abs < 86400 * 30) return rtf.format(Math.round(s / 86400), "day");
  return dateOnly(x);
}
