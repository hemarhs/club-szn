import {getMember,memberAuthReady} from "@/server/member-auth";
import Link from "next/link";
import { site } from "@/data/site";
import { ArrowRight, ArrowUpRight, Instagram } from "@/components/ui/Icons";
import type { BookingConfig, TicketTier } from "./types";
import { TicketSelector } from "./TicketSelector";
import { WaitlistForm } from "./WaitlistForm";
import s from "./BookingPanel.module.css";

interface Props {
  eventSlug: string;
  eventTitle: string;
  booking: BookingConfig;
  hasMemories: boolean;
}

const inr = (n: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n);

function Tiers({ tiers }: { tiers: TicketTier[] }) {
  return (
    <ul className={s.tiers}>
      {tiers.map((t) => (
        <li key={t.id} className={s.tier}>
          <span>
            {t.name}
            {t.description && <small>{t.description}</small>}
          </span>
          <span className={s.price}>{t.priceInr === null ? "Price TBA" : inr(t.priceInr)}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * The event page's call-to-action area.
 *
 * Booking goes live only when the event is in the database with booking mode
 * "tickets" AND a Super Admin has configured the merchant UPI details
 * (booking.live). Otherwise it honestly says registration isn't open.
 */
export async function BookingPanel({ eventSlug, eventTitle, booking, hasMemories }: Props) {
  const ig = site.social.instagram;

  if (booking.mode === "closed") {
    return (
      <aside className={s.panel} aria-label="Event memories">
        <div className={s.stub} aria-hidden>
          <span>Club SZN</span>
          <span>Archive · {eventTitle}</span>
        </div>
        <p className={s.status}>This event has happened</p>
        <p className={s.title}>Relive {eventTitle}.</p>
        <p className="muted">Photos, videos and reels from the night, all in one place.</p>
        <div className={s.actions}>
          <Link href={`/memories/${eventSlug}`} className="btn btn--primary">
            Explore Memories <ArrowRight />
          </Link>
          <a href={ig.url} target="_blank" rel="noopener noreferrer" className="btn btn--ghost">
            <Instagram /> More on Instagram
          </a>
        </div>
        {!hasMemories && <p className={s.note}>The gallery for this event is being put together.</p>}
      </aside>
    );
  }

  if (booking.mode === "tickets" && booking.live) {
    const member=await getMember();
    return (
      <aside className={s.panel} aria-label="Book tickets" id="book">
        <div className={s.stub} aria-hidden>
          <span>Admit one</span>
          <span>{eventTitle}</span>
        </div>
        <p className={s.status}>Passes</p>
        <p className={s.title}>Get your pass.</p>
        <TicketSelector eventSlug={eventSlug} booking={booking} signInRequired={memberAuthReady() && !member} member={member?{name:member.name,email:member.email,phone:member.phone}:null} />
        <p className={s.note}>
          Pay by UPI to CLUB SZN&apos;s official merchant QR. Your booking is confirmed and tickets are issued only after our team
          verifies the payment.
        </p>
      </aside>
    );
  }

  if (booking.mode === "waitlist" && booking.tiers !== undefined && booking.live !== undefined) {
    // Database-backed event collecting a waitlist.
    return (
      <aside className={s.panel} aria-label="Waitlist" id="book">
        <div className={s.stub} aria-hidden>
          <span>Waitlist</span>
          <span>{eventTitle}</span>
        </div>
        <p className={s.status}>Waitlist</p>
        <p className={s.title}>Be first in line.</p>
        {booking.tiers.length > 0 && <Tiers tiers={booking.tiers} />}
        <WaitlistForm eventSlug={eventSlug} />
        <p className={s.note}>Joining the waitlist doesn&apos;t reserve a ticket. We&apos;ll contact you when passes are available.</p>
      </aside>
    );
  }

  return (
    <aside className={s.panel} aria-label="Registration" data-booking-slot={eventSlug}>
      <div className={s.stub} aria-hidden>
        <span>Admit one</span>
        <span>{eventTitle}</span>
      </div>
      <p className={s.status}>
        {booking.mode === "waitlist" ? "Waitlist" : booking.mode === "tickets" ? "Passes" : "Registration"}
      </p>
      <p className={s.title}>Registration opens soon.</p>

      {booking.tiers && booking.tiers.length > 0 && <Tiers tiers={booking.tiers} />}

      <div className={s.actions}>
        {booking.externalUrl ? (
          <a href={booking.externalUrl} target="_blank" rel="noopener noreferrer" className="btn btn--primary">
            Book on partner site <ArrowUpRight />
          </a>
        ) : (
          <button type="button" className="btn btn--primary" disabled aria-disabled="true">
            {booking.mode === "waitlist" ? "Join waitlist" : "Book now"}: opening soon
          </button>
        )}
        <a href={ig.url} target="_blank" rel="noopener noreferrer" className="btn btn--ghost">
          <Instagram /> Get updates on Instagram
        </a>
      </div>
      <p className={s.note}>
        {booking.note ??
          "Online registration isn't open yet. Nothing can be booked or paid for on this site at the moment. Dates, passes and prices will be shared on Instagram first."}
      </p>
    </aside>
  );
}
