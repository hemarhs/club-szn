import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getEvent } from "@/server/catalog";
import { TicketSelector } from "@/features/booking/TicketSelector";
import s from "@/features/booking/Checkout.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ticket checkout", robots: { index: false } };

export default async function Checkout({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const event = await getEvent(slug);
  if (!event) notFound();
  if (event.booking.mode !== "tickets" || !event.booking.live) redirect(`/events/${slug}`);
  return (
    <section className={`container ${s.page} ${s.guestCheckout}`}>
      <header className={s.head}>
        <div>
          <p className="eyebrow">Ticket checkout</p>
          <h1>{event.title}</h1>
        </div>
        <Link href={`/events/${slug}`}>← Back to event</Link>
      </header>
      <TicketSelector eventSlug={slug} booking={event.booking} />
    </section>
  );
}
