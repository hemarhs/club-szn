"use server";

import { requestCheckoutCode } from "@/server/checkout-verification";
import { createBooking } from "@/server/bookings";
import { joinWaitlist } from "@/server/waitlist";
import { run, type ActionResult } from "@/server/errors";

/** Public: starts a booking and reserves seats. Amount is computed on the server. */
export async function startBookingAction(input: unknown): Promise<ActionResult<{ url: string }>> {
  return run(async () => {
    const { code, token } = await createBooking(input);
    return { url: `/booking/${code}?k=${token}` };
  });
}

export async function joinWaitlistAction(input: unknown): Promise<ActionResult<{ position: number }>> {
  return run(() => joinWaitlist(input));
}

export async function requestCheckoutCodeAction(input: unknown) {
  return run(() => requestCheckoutCode(input));
}
