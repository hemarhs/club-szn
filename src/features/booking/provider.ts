import type {
  Booking,
  BookingRequest,
  ProviderResult,
  WaitlistRequest,
} from "./types";

/**
 * The single seam for future booking work.
 *
 * To go live later, implement this interface against the chosen backend
 * (e.g. Razorpay + a database, or a ticketing partner) and export it as
 * `bookingProvider` below. UI components only ever talk to this object.
 */
export interface BookingProvider {
  readonly configured: boolean;
  createBooking(req: BookingRequest): Promise<ProviderResult<Booking>>;
  joinWaitlist(req: WaitlistRequest): Promise<ProviderResult<{ position?: number }>>;
  getBooking(id: string): Promise<ProviderResult<Booking>>;
}

const notConfigured = {
  ok: false as const,
  reason: "not-configured" as const,
  message: "Bookings are not open yet.",
};

/** Default provider: refuses honestly. It never fakes a successful booking. */
export const notConfiguredProvider: BookingProvider = {
  configured: false,
  async createBooking() {
    return notConfigured;
  },
  async joinWaitlist() {
    return notConfigured;
  },
  async getBooking() {
    return notConfigured;
  },
};

export const bookingProvider: BookingProvider = notConfiguredProvider;
