/**
 * Booking domain types.
 *
 * NOTHING here processes payments or creates bookings yet. These types
 * describe the shape future integrations (ticketing, payments, waitlists,
 * QR tickets, admin tools) will plug into, so the UI does not need to be
 * rebuilt when that phase starts.
 */

export type BookingMode =
  /** Past events: booking UI replaced by "Explore Memories" */
  | "closed"
  /** Upcoming, but registration isn't open yet */
  | "coming-soon"
  /** Upcoming, collecting a waitlist (needs a provider) */
  | "waitlist"
  /** Upcoming, selling passes (needs a provider) */
  | "tickets";

export type PassType = "general" | "couple" | "group" | "vip";

export interface TicketTier {
  id: string;
  type: PassType;
  name: string;
  /** Price in INR (whole rupees). null until confirmed. */
  priceInr: number | null;
  description?: string;
  /** Number of people admitted per pass (couple = 2, group = n) */
  admits?: number;
  /** Seats left right now (database-backed events only) */
  available?: number;
}

export interface BookingField {
  key: string;
  label: string;
  required?: boolean;
}

export interface BookingConfig {
  mode: BookingMode;
  tiers?: TicketTier[];
  /** Optional external link (e.g. a ticketing partner) once one exists */
  externalUrl?: string;
  note?: string;
  /** True when this event is served from the database and online payment is configured */
  live?: boolean;
  /** ISO timestamps (database-backed events) */
  opensAt?: string | null;
  closesAt?: string | null;
  maxPerBooking?: number;
  extraFields?: BookingField[];
  rules?: string[];
}

/* ---- Future records (not persisted anywhere yet) ---- */

export interface BookingRequest {
  eventSlug: string;
  tierId: string;
  quantity: number;
  attendee: { name: string; email: string; phone?: string };
}

export type BookingStatus = "pending" | "confirmed" | "cancelled" | "refunded";

export interface Booking {
  id: string;
  eventSlug: string;
  tierId: string;
  quantity: number;
  status: BookingStatus;
  /** Opaque value encoded into the ticket QR code */
  ticketCode?: string;
  createdAt: string;
}

export interface WaitlistRequest {
  eventSlug: string;
  name: string;
  email: string;
}

export type ProviderResult<T> =
  | { ok: true; data: T }
  | { ok: false; reason: "not-configured" | "sold-out" | "error"; message: string };
