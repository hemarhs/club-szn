import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isDbConfigured } from "@/server/db";
import { getCustomerBooking } from "@/server/bookings";
import { getSetting } from "@/server/settings";
import { paymentRequest } from "@/server/payment-qr";
import { PaymentReceipt } from "@/features/booking/PaymentReceipt";
import { findAsset } from "@/lib/media";
import { dateOnly, dateTime, inr } from "@/lib/money";
import { BOOKING_STATUS } from "@/lib/status";
import { ArrowRight } from "@/components/ui/Icons";
import { PaymentView } from "@/features/booking/PaymentView";
import s from "@/features/booking/Checkout.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your booking", robots: { index: false, follow: false } };

type Props = { params: Promise<{ code: string }>; searchParams: Promise<{ k?: string }> };

export default async function BookingPage({ params, searchParams }: Props) {
  if (!isDbConfigured()) notFound();
  const [{ code }, { k }] = await Promise.all([params, searchParams]);
  const b = await getCustomerBooking(code, k ?? "");
  if (!b) notFound();
  const pay = await getSetting("payment");
  const poster = b.event_poster ?? b.event_cover;
  const posterSrc = poster ? (poster.startsWith("/") ? findAsset(poster) : poster) : null;
  const support = [pay.supportPhone, pay.supportEmail].filter(Boolean) as string[];
  const p = b.payment;

  const late = b.status === "expired" && b.late_payment;
  const view =
    b.status === "awaiting_payment" && p?.status === "awaiting_payment"
      ? "pay"
      : b.status === "expired" && !b.late_payment && p?.status === "expired"
        ? "expired"
        : "status";

  const request = view === "pay" && p && pay.upiId && pay.merchantName
    ? await paymentRequest(pay.upiId, pay.merchantName, p.id, b.code, b.amount_paise)
    : null;

  let state: { tone: string; title: string; body: string } | null = null;
  if (b.status === "payment_submitted") {
    state = {
      tone: "info",
      title: "Payment under verification.",
      body: `We received UTR ${p?.utr ?? ""}. Our team is checking it against the CLUB SZN UPI account. Your tickets will be issued once it's verified, and we'll email you. This page updates when you refresh it.`,
    };
  } else if (b.status === "confirmed") {
    state = { tone: "ok", title: "You're in.", body: "Your payment has been verified and your booking is confirmed." };
  } else if (late && p?.status === "payment_submitted") {
    state = {
      tone: "muted",
      title: "Payment received after your reservation expired.",
      body: `We received UTR ${p.utr}. Because the hold had ended, the booking was not confirmed automatically. Our team will review it and either confirm it (if tickets are still available) or arrange a refund. We'll contact you.`,
    };
  } else if (p?.status === "refund_pending") {
    state = { tone: "muted", title: "Refund in progress.", body: p.rejection_reason ? `${p.rejection_reason}. ` + "Your payment will be refunded to the account it came from." : "Your payment will be refunded to the account it came from." };
  } else if (b.status === "rejected") {
    state = {
      tone: "bad",
      title: "Payment could not be verified.",
      body: `${p?.rejection_reason ? `Reason: ${p.rejection_reason}. ` : ""}No tickets were issued. If you believe this is a mistake, contact us with your UTR.`,
    };
  } else if (b.status === "cancelled") {
    state = {
      tone: "bad",
      title: "This booking was cancelled.",
      body: b.refund_status === "refunded" ? "Your refund has been processed." : "If you paid, any refund due is being handled by our team.",
    };
  }

  return (
    <section className={`container ${s.page}`}>
      <header className={s.head}>
        <div>
          <p className="eyebrow">Booking</p>
          <h1>{b.event_title}</h1>
        </div>
        <p className={s.code}>
          Booking ID <b>{b.code}</b> · {BOOKING_STATUS[b.status as keyof typeof BOOKING_STATUS] ?? b.status}
        </p>
      </header>

      <div className={s.grid}>
        <div className={s.stack}>
          {state && (
            <div className={s.state} data-tone={state.tone} role="status">
              <h2>{state.title}</h2>
              <p>{state.body}</p>
              {b.status === "confirmed" && (
                <div className={s.actions}>
                  <Link className="btn btn--primary" href={`/booking/${b.code}/tickets?k=${encodeURIComponent(k ?? "")}`}>
                    View your tickets <ArrowRight />
                  </Link>
                </div>
              )}
            </div>
          )}
          {p?.verified_at && <PaymentReceipt id={p.id} />}
          {view !== "status" && (
            <PaymentView
              code={b.code}
              token={k ?? ""}
              mode={view}
              amountLabel={inr(b.amount_paise)}
              request={request}
              holdExpiresAt={b.hold_expires_at.toISOString()}
              serverNow={new Date().toISOString()}
              holdMinutes={pay.holdMinutes}
              merchantName={pay.merchantName}
              upiId={pay.upiId}
              instructions={pay.instructions}
            />
          )}
        </div>

        <aside className={s.panel} aria-label="Booking summary">
          <div className={s.panelHead}>
            <span>Summary</span>
            <span>{b.code}</span>
          </div>
          <div className={s.panelBody}>
            <div className={s.summary}>
              <div className={s.poster}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {posterSrc ? <img src={posterSrc} alt="" /> : null}
              </div>
              <div>
                <h2>{b.event_title}</h2>
                <p className={s.meta}>
                  {b.event_starts_at ? dateOnly(b.event_starts_at, { weekday: true }) : "Date to be announced"}
                  {b.event_time_label ? ` · ${b.event_time_label}` : ""}
                  <br />
                  {b.event_venue ? `${b.event_venue}, ` : ""}
                  {b.event_city}
                </p>
              </div>
            </div>
            <dl className={s.kv}>
              <div>
                <dt>Ticket</dt>
                <dd>
                  {b.category_name}
                  {b.category_admits > 1 ? ` (admits ${b.category_admits})` : ""}
                </dd>
              </div>
              <div>
                <dt>Quantity</dt>
                <dd>{b.quantity}</dd>
              </div>
              <div>
                <dt>Price each</dt>
                <dd>{inr(b.unit_price_paise)}</dd>
              </div>
              <div>
                <dt>Total</dt>
                <dd>
                  <strong>{inr(b.amount_paise)}</strong>
                </dd>
              </div>
              <div>
                <dt>Name</dt>
                <dd>{b.customer_name}</dd>
              </div>
              <div>
                <dt>Booked</dt>
                <dd>{dateTime(b.created_at)}</dd>
              </div>
              {p?.utr && (
                <div>
                  <dt>UTR submitted</dt>
                  <dd>{p.utr}</dd>
                </div>
              )}
            </dl>
            <p className={s.inlineNote}>
              Need help? {support.length ? `Contact ${support.join(" · ")}` : <Link href="/contact">Contact CLUB SZN</Link>} and quote{" "}
              {b.code}. Keep this page&apos;s link private: it opens your booking.
            </p>
          </div>
        </aside>
      </div>
    </section>
  );
}
