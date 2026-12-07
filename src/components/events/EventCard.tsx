import Link from "next/link";
import { SmartImage } from "@/components/ui/Media";
import { ArrowRight, Calendar, Clock, MapPin } from "@/components/ui/Icons";
import { cx } from "@/lib/format";
import type { EventCardData } from "./types";
import s from "./EventCard.module.css";

export function EventCard({ event, wide }: { event: EventCardData; wide?: boolean }) {
  const href = `/events/${event.slug}`;
  const isPast = event.status === "past";
  return (
    <article className={cx(s.card, wide && s.wide)}>
      <Link href={href} className={`${s.media} shine`} aria-label={`${event.title}: view event`}>
        <div className={s.inner}>
          <SmartImage
            item={event.visual}
            sizes={wide ? "(min-width: 860px) 55vw, 100vw" : "(min-width: 860px) 33vw, 100vw"}
            art={{ title: event.title, accent: event.accent, city: event.place }}
          />
        </div>
        <span className={cx("chip", s.chip, isPast ? "chip--past" : "chip--live")}>{isPast ? "Past event" : "Upcoming"}</span>
      </Link>
      <div>
        <div className={s.meta}>
          <span>
            <Calendar /> {event.dateLabel}
          </span>
          {event.time && (
            <span>
              <Clock /> {event.time}
            </span>
          )}
          <span>
            <MapPin /> {event.place}
          </span>
        </div>
        <h3 className={s.title}>
          <Link href={href}>{event.title}</Link>
        </h3>
        <p className={s.summary}>{event.summary}</p>
        <div className={s.actions}>
          {isPast ? (
            <>
              <Link href={`/memories/${event.slug}`} className="btn btn--primary btn--sm">
                View Memories <ArrowRight />
              </Link>
              <Link href={href} className="link-arrow">
                Event details
              </Link>
            </>
          ) : (
            <Link href={href} className="btn btn--primary btn--sm">
              View Details <ArrowRight />
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
