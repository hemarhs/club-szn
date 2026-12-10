import type { Metadata } from "next";
import { PageIntro } from "@/components/ui/PageIntro";
import { Reveal } from "@/components/ui/Reveal";
import { EventIndex } from "@/components/events/EventIndex";
import { EmptyState } from "@/components/gallery/EmptyState";
import { getPastEvents, getUpcomingEvents } from "@/server/catalog";
import { toCardData } from "@/lib/eventCards";
import s from "./events.module.css";

export const metadata: Metadata = {
  title: "Events",
  description: "Upcoming and past CLUB SZN events in Chennai: parties, celebrations and social gatherings.",
  openGraph: { title: "CLUB SZN Events", url: "/events" },
  alternates: { canonical: "/events" },
};


// Reads the live event catalogue (database) on every request.
export const dynamic = "force-dynamic";

export default async function EventsPage() {
  const upcoming = (await getUpcomingEvents()).map((e) => toCardData(e, "poster"));
  const past = (await getPastEvents()).map((e) => toCardData(e));

  return (
    <>
      <PageIntro
        index="03"
        eyebrow="Events"
        title={
          <>
            Find your <em className="metal">SZN.</em>
          </>
        }
        lede="Parties, celebrations and gatherings from CLUB SZN in Chennai. New events are announced on Instagram first."
      >
        <nav className={s.jump} aria-label="Event categories">
          <a href="#upcoming">
            Upcoming <sup>{String(upcoming.length).padStart(2, "0")}</sup>
          </a>
          <a href="#past">
            Past <sup>{String(past.length).padStart(2, "0")}</sup>
          </a>
        </nav>
      </PageIntro>

      <section id="upcoming" className={`section section--tight ${s.block}`} aria-labelledby="upcoming-title">
        <div className="container">
          <div className={s.blockHead}>
            <p className="section-num">01 — On the calendar</p>
            <h2 id="upcoming-title" className={s.blockTitle}>
              Upcoming <em>events</em>
            </h2>
          </div>
          {upcoming.length > 0 ? (
            <EventIndex events={upcoming} />
          ) : (
            <Reveal>
              <EmptyState
                title="The next SZN is yet to be announced."
                body="There are no upcoming events listed right now. New dates are shared on Instagram first, so follow along to hear about the next one before anyone else."
              />
            </Reveal>
          )}
        </div>
      </section>

      <section id="past" className={`section section--tight ${s.block}`} aria-labelledby="past-title">
        <div className="container">
          <div className={s.blockHead}>
            <p className="section-num">02 — The archive</p>
            <h2 id="past-title" className={s.blockTitle}>
              Past <em>events</em>
            </h2>
          </div>
          {past.length > 0 ? (
            <EventIndex events={past} />
          ) : (
            <EmptyState title="No past events yet." body="Once an event has happened, it will appear here with its memories." />
          )}
        </div>
      </section>
    </>
  );
}
