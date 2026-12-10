export const BOOKING_STATUS = {
  awaiting_payment: "Awaiting payment",
  payment_submitted: "Awaiting verification",
  confirmed: "Confirmed",
  expired: "Expired",
  cancelled: "Cancelled",
  rejected: "Rejected",
} as const;
export type BookingStatus = keyof typeof BOOKING_STATUS;

export const PAYMENT_STATUS = {
  awaiting_payment: "Awaiting payment",
  payment_submitted: "Payment submitted (late)",
  verification_pending: "Verification pending",
  verified: "Verified",
  failed: "Failed",
  expired: "Expired",
  refund_pending: "Refund pending",
  refunded: "Refunded",
  rejected: "Rejected",
} as const;
export type PaymentStatus = keyof typeof PAYMENT_STATUS;

export const TICKET_STATUS = { valid: "Valid", checked_in: "Checked in", cancelled: "Cancelled" } as const;
export type TicketStatus = keyof typeof TICKET_STATUS;

export const REFUND_STATUS = { none: "No refund", pending: "Refund pending", refunded: "Refunded" } as const;

export const WAITLIST_STATUS = {
  waiting: "Waiting",
  contacted: "Contacted",
  converted: "Converted",
  not_interested: "No longer interested",
} as const;
export type WaitlistStatus = keyof typeof WAITLIST_STATUS;

export const EVENT_STATUS = { draft: "Draft", published: "Published", archived: "Archived" } as const;

/** Visual tone for status pills. */
export function tone(status: string): "ok" | "warn" | "bad" | "info" | "muted" {
  switch (status) {
    case "confirmed":
    case "verified":
    case "valid":
    case "published":
    case "checked_in":
    case "converted":
    case "refunded":
    case "sent":
    case "admitted":
      return "ok";
    case "awaiting_payment":
    case "payment_submitted":
    case "verification_pending":
    case "refund_pending":
    case "pending":
    case "waiting":
    case "contacted":
    case "draft":
      return "warn";
    case "rejected":
    case "failed":
    case "cancelled":
    case "invalid":
    case "already_checked_in":
    case "wrong_event":
    case "unpaid":
      return "bad";
    case "expired":
    case "archived":
    case "skipped":
    case "not_interested":
      return "muted";
    default:
      return "info";
  }
}
