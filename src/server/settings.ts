import "server-only";
import type { SiteImages } from "@/lib/siteImages";
import { db, jsonb, type Sql, type Tx, type Q } from "./db";

export type PaymentSettings = {
  merchantName: string | null;
  upiId: string | null;
  qrImagePath: string | null; // storage path of the merchant QR (public bucket)
  instructions: string | null;
  holdMinutes: number;
  supportPhone: string | null;
  supportEmail: string | null;
  acceptingPayments: boolean;
};

export type BrandSettings = {
  name: string;
  contactEmail: string | null;
  supportPhone: string | null;
  instagram: string | null;
  logoPath: string | null;
};

export type EventDefaults = {
  maxPerBooking: number;
  bookingCloseHoursBefore: number;
  rules: string[];
};

export type SystemSettings = {
  timezone: string;
  currency: string;
  emailEnabled: boolean;
  whatsappEnabled: boolean;
  customerExportRoles: string[];
};

type SettingsMap = {
  payment: PaymentSettings;
  brand: BrandSettings;
  site_images: SiteImages;
  homepage_memories: { eventId: string | null };
  event_defaults: EventDefaults;
  system: SystemSettings;
};

const DEFAULTS: SettingsMap = {
  site_images: {},
  homepage_memories: { eventId: null },
  payment: {
    merchantName: null,
    upiId: null,
    qrImagePath: null,
    instructions: null,
    holdMinutes: 5,
    supportPhone: null,
    supportEmail: null,
    acceptingPayments: false,
  },
  brand: { name: "CLUB SZN", contactEmail: null, supportPhone: null, instagram: null, logoPath: null },
  event_defaults: { maxPerBooking: 10, bookingCloseHoursBefore: 0, rules: [] },
  system: {
    timezone: "Asia/Kolkata",
    currency: "INR",
    emailEnabled: true,
    whatsappEnabled: false,
    customerExportRoles: ["super_admin"],
  },
};

export async function getSetting<K extends keyof SettingsMap>(key: K, sql: Q = db()): Promise<SettingsMap[K]> {
  const [row] = await sql<{ value: Partial<SettingsMap[K]> }[]>`select value from settings where key = ${key}`;
  return { ...DEFAULTS[key], ...(row?.value ?? {}) };
}

export async function putSetting<K extends keyof SettingsMap>(
  sql: Q,
  key: K,
  value: SettingsMap[K],
  adminId: string,
) {
  await sql`
    insert into settings (key, value, updated_at, updated_by) values (${key}, ${jsonb(value)}::jsonb, now(), ${adminId})
    on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = excluded.updated_by`;
}

/** Payments can be taken only when the merchant's real UPI details are configured. */
export function paymentReady(p: PaymentSettings) {
  return Boolean(p.acceptingPayments && p.upiId && p.merchantName);
}
