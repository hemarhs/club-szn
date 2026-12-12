import Link from "next/link";
import { PaymentReceipt } from "@/features/booking/PaymentReceipt";
import { memberBookings } from "@/server/member-records";
import { bookingToken } from "@/server/crypto";
import { dateTime, inr } from "@/lib/money";
import { BOOKING_STATUS } from "@/lib/status";
import { EmptyState } from "@/components/gallery/EmptyState";
import s from "@/features/member/Account.module.css";
/** Member-owned reservations link back to the existing payment and receipt pages. */
export default async function Bookings() {
  const bookings = await memberBookings();
  if (!bookings.length)
    return (
      <EmptyState
        title="No bookings yet."
        body="Your reservations and payment updates will appear here."
        showInstagram={false}
        action={
          <Link className="btn btn--ghost btn--sm" href="/events">
            See upcoming events
          </Link>
        }
      />
    );
  return (
    <section aria-label="Booking history">
      {bookings.map((b) => (
        <article key={b.id} className={s.row}>
          <div>
            <h2 className="display display-s">{b.title}</h2>
            <p>
              {b.quantity} × {b.category} · {inr(b.amount_paise)}
            </p>
          </div>
          <span className="chip">
            {b.refund_status === "none"
              ? BOOKING_STATUS[b.status]
              : b.refund_status === "refunded"
                ? "Refunded"
                : "Refund pending"}
          </span>
          <p>
            {dateTime(b.created_at)} IST
            <br />
            <small>{b.utr ? "UTR " + b.utr : b.code}</small>
          </p>
          <Link
            prefetch={false}
            className="link-arrow"
            href={"/booking/" + b.code + "?k=" + encodeURIComponent(bookingToken(b.id))}
          >
            View booking →
          </Link>
          {b.receipt_id && <PaymentReceipt id={b.receipt_id} />}
        </article>
      ))}
    </section>
  );
}
