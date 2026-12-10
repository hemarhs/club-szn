import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { db, isDbConfigured } from "@/server/db";
import { getCustomerBooking } from "@/server/bookings";
import { signTicket } from "@/server/crypto";
import { dateOnly } from "@/lib/money";
import { TICKET_STATUS } from "@/lib/status";
import { PrintButton } from "@/features/booking/PrintButton";
import s from "@/features/booking/Checkout.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your tickets", robots: { index: false, follow: false } };

type Props = { params: Promise<{ code: string }>; searchParams: Promise<{ k?: string }> };

export default async function TicketsPage({ params, searchParams }: Props) {
  if (!isDbConfigured()) notFound();
  const [{ code }, { k }] = await Promise.all([params, searchParams]);
  const b = await getCustomerBooking(code, k ?? "");
  if (!b) notFound();

  const back = `/booking/${b.code}?k=${encodeURIComponent(k ?? "")}`;
  if (b.status !== "confirmed" && b.status !== "cancelled") {
    return (
      <section className={`container ${s.page}`}>
        <div className={s.state} data-tone="muted">
          <h2>No tickets yet.</h2>
          <p>Tickets are issued only after CLUB SZN verifies your payment.</p>
          <div className={s.actions}>
            <Link href={back} className="btn btn--ghost">
              Back to booking
            </Link>
          </div>
        </div>
      </section>
    );
  }

  const tickets = await db()<{ code: string; seq: number; status: string; admits: number; holder_name: string; checked_in_at: Date | null }[]>`
    select t.code, t.seq, t.status, t.admits, t.holder_name, t.checked_in_at
      from tickets t join bookings b on b.id = t.booking_id where b.code = ${b.code} order by t.seq`;
  const qrs = await Promise.all(
    tickets.map((t) =>
      QRCode.toString(signTicket(t.code), { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#0a090d", light: "#ffffff" } }),
    ),
  );

  return (
    <section className={`container ${s.page}`}>
      <header className={s.head}>
        <div>
          <p className="eyebrow">Your tickets</p>
          <h1>{b.event_title}</h1>
        </div>
        <div className={s.actions}>
          <PrintButton />
          <Link href={back} className="btn btn--ghost btn--sm">
            Booking details
          </Link>
        </div>
      </header>
      <p className={s.inlineNote} style={{ marginTop: 18 }}>
        Show each QR code at the entrance. Each code admits once. Don&apos;t share screenshots of your tickets publicly.
      </p>
      <div className={s.tickets}>
        {tickets.map((t, i) => (
          <article key={t.code} className={`${s.ticket} ${t.status === "cancelled" ? s.ticketVoid : ""}`}>
            <div className={s.ticketInfo}>
              <p className={s.legend}>
                Ticket {t.seq} of {tickets.length} · {TICKET_STATUS[t.status as keyof typeof TICKET_STATUS]}
              </p>
              <h2 className={s.amount} style={{ fontSize: "1.8rem", textTransform: "uppercase" }}>
                {b.event_title}
              </h2>
              <dl className={s.kv}>
                <div>
                  <dt>Name</dt>
                  <dd>{t.holder_name}</dd>
                </div>
                <div>
                  <dt>Ticket</dt>
                  <dd>
                    {b.category_name}
                    {t.admits > 1 ? ` · admits ${t.admits}` : ""}
                  </dd>
                </div>
                <div>
                  <dt>Date</dt>
                  <dd>
                    {b.event_starts_at ? dateOnly(b.event_starts_at, { weekday: true }) : "To be announced"}
                    {b.event_time_label ? ` · ${b.event_time_label}` : ""}
                  </dd>
                </div>
                <div>
                  <dt>Venue</dt>
                  <dd>{b.event_venue ? `${b.event_venue}, ${b.event_city}` : b.event_city}</dd>
                </div>
                <div>
                  <dt>Booking ID</dt>
                  <dd>{b.code}</dd>
                </div>
              </dl>
            </div>
            <div className={s.ticketQr}>
              <div dangerouslySetInnerHTML={{ __html: qrs[i] }} aria-label={`QR code for ticket ${t.code}`} role="img" />
              <span>{t.code}</span>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
