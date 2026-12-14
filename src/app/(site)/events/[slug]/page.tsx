import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { getEvents, getEvent } from "@/server/catalog";
import { safeJsonLd } from "@/lib/safeJsonLd";
import { site } from "@/data/site";
import { resolveEvent, eventVisual } from "@/lib/media";
import { eventPlace, formatEventDate } from "@/lib/format";
import { toCardData } from "@/lib/eventCards";
import type { MediaItem, Resolved } from "@/lib/types";
import { SmartImage } from "@/components/ui/Media";
import { Reveal } from "@/components/ui/Reveal";
import { ArrowRight, ArrowUpRight, Instagram } from "@/components/ui/Icons";
import { GalleryGrid } from "@/components/gallery/GalleryGrid";
import { PREVIEW_PATTERN } from "@/lib/gallery";
import { VideoGallery } from "@/components/gallery/VideoGallery";
import { ReelGrid } from "@/components/gallery/InstagramReel";
import { EventIndex } from "@/components/events/EventIndex";
import { EventArt } from "@/components/ui/Media";
import { LocalTime } from "@/components/fx/LocalTime";
import { EmptyState } from "@/components/gallery/EmptyState";
import { BookingPanel } from "@/features/booking/BookingPanel";
import s from "./detail.module.css";

type Params = { params: Promise<{ slug: string }> };

// Reads the live event catalogue (database) on every request.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const event = await getEvent(slug);
  if (!event) return {};
  const r = resolveEvent(event);
  const visual = eventVisual(r);
  const images = visual?.available ? [{ url: visual.src, alt: visual.alt }] : undefined;
  return {
    title: event.title,
    description: event.summary,
    alternates: { canonical: `/events/${slug}` },
    openGraph: {
      title: `${event.title} | CLUB SZN`,
      description: event.summary,
      url: `/events/${slug}`,
      type: "website",
      ...(images ? { images } : {}),
    },
    twitter: { title: `${event.title} | CLUB SZN`, description: event.summary, ...(images ? { images } : {}) },
  };
}

export default async function EventPage({ params }: Params) {
  const { slug } = await params;
  const raw = await getEvent(slug);
  if (!raw) notFound();
  const event = resolveEvent(raw);
  const isPast = event.status === "past";
  const tone = slug.includes("diwali") ? "warm" : "neutral";
  const { images, videos, reels } = event.gallery;
  const hasMemories = images.length + videos.length + reels.length > 0;
  const mediaPreview: Resolved<MediaItem>[] = [...images].sort((a, b) => Number(b.available) - Number(a.available)).slice(0, 6);
  const dateLabel = formatEventDate(event);
  const others = (await getEvents()).filter((e) => e.slug !== slug).slice(0, 2).map((e) => toCardData(e));

  // Structured data for search engines
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Event",
    name: event.title,
    description: event.summary,
    ...(event.date ? { startDate: event.date } : {}),
    eventStatus: "https://schema.org/EventScheduled",
    location: { "@type": "Place", name: event.venue ?? event.city, address: { "@type": "PostalAddress", addressLocality: event.city, addressCountry: "IN" } },
    organizer: { "@type": "Organization", name: site.name, url: site.url },
  };

  const accent = event.accent ?? "violet";
  const [first, ...rest] = event.title.split(" ");
  const tbc = isPast ? "To be added" : "To be announced";
  // [label, value, pending]: pending values are styled as quiet placeholders, not facts
  const facts: [string, string, boolean][] = [
    ["Date", event.date ? dateLabel : tbc, !event.date],
    ["Time", event.time ?? tbc, !event.time],
    ["Venue", event.venue ?? tbc, !event.venue],
    ["City", event.city, false],
  ];

  return (
    <div className={accent === "gold" ? s.ember : s.violet}>
      <script nonce={(await headers()).get("x-nonce") ?? undefined} type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }} />

      {/* ---------- Campaign hero ---------- */}
      <section className={s.hero} aria-labelledby="event-title">
        <div className={s.heroMedia}>
          <SmartImage item={eventVisual(event)} sizes="100vw" priority quiet art={{ title: event.title, accent, city: event.city, compact: true, bare: true }} />
        </div>
        <div className={s.heroShade} aria-hidden />
        <div className={`container ${s.heroRail}`}>
          <nav className={s.crumbs} aria-label="Breadcrumb">
            <Link href="/events">Events</Link>
            <span aria-hidden>/</span>
            <span aria-current="page">{event.title}</span>
          </nav>
          <span className={`chip ${isPast ? "chip--past" : "chip--live"}`}>{isPast ? "Past event" : "Upcoming event"}</span>
        </div>
        <div className={`container ${s.heroContent}`}>
          <Reveal y={60}>
            <p className={s.presents}>Club SZN presents</p>
            <h1 id="event-title" className={s.title}>
              <span>{first}</span> {rest.length > 0 && <em>{rest.join(" ")}</em>}
            </h1>
          </Reveal>
          <Reveal delay={0.15}>
            <dl className={s.factsRow}>
              {facts.map(([k, v, pending]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd className={pending ? s.pending : undefined}>{v}</dd>
                </div>
              ))}
            </dl>
          </Reveal>
        </div>
      </section>

      {/* ---------- Story ---------- */}
      <section className={`section ${s.story}`} aria-labelledby="story-title">
        <div className={`container ${s.storyGrid}`}>
          <div className={s.posterCol}>
            <Reveal className={s.poster} y={60}>
              {event.poster ? (
                <SmartImage item={eventVisual(event, "poster")} sizes="(min-width: 980px) 34vw, 90vw" art={{ title: event.title, accent, city: event.city, line: event.tagline }} />
              ) : (
                <EventArt title={event.title} accent={accent} city={event.city} line={event.tagline} />
              )}
            </Reveal>
          </div>
          <div className={s.storyText}>
            <Reveal>
              <p className="section-num">01 — The story</p>
            </Reveal>
            <Reveal delay={0.05}>
              <h2 id="story-title" className={s.tagline}>
                {event.tagline ?? event.summary}
              </h2>
            </Reveal>
            <Reveal delay={0.1} className="body-copy dropcap">
              <p>{event.summary}</p>
              {event.description.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </Reveal>

            <div className={s.hlBlock}>
              <Reveal>
                <p className="section-num">02 — Highlights</p>
              </Reveal>
              {event.highlights.length > 0 ? (
                <ol className={s.highlights}>
                  {event.highlights.map((h, i) => (
                    <Reveal as="li" key={h} delay={i * 0.05}>
                      <span>{String(i + 1).padStart(2, "0")}</span>
                      {h}
                    </Reveal>
                  ))}
                </ol>
              ) : (
                <Reveal className={s.hlEmpty}>
                  <p>Highlights from the night are being written up.</p>
                  <p className="placeholder-note">
                    Placeholder: add <code>highlights</code> in <code>src/data/events.ts</code>
                  </p>
                </Reveal>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ---------- The details (big type) ---------- */}
      <section className={s.details} aria-labelledby="details-title">
        <div className="container">
          <h2 id="details-title" className="sr-only">
            Event details
          </h2>
          <dl className={s.detailGrid}>
            {facts.map(([k, v, pending], i) => (
              <Reveal key={k} delay={i * 0.06} className={s.detail}>
                <dt>
                  <span>0{i + 1}</span> {k}
                </dt>
                <dd className={pending ? s.pending : undefined}>{v}</dd>
              </Reveal>
            ))}
          </dl>
          <p className={s.localTime}>
            Local time in {event.city}: <LocalTime />
          </p>
        </div>
      </section>

      {/* ---------- Photos ---------- */}
      {(isPast || images.length > 0) && (
        <section className={`section ${s.block}`} aria-labelledby="photos">
          <div className="container">
            <div className={s.blockHead}>
              <div>
                <p className="section-num">03 — Photography</p>
                <h2 id="photos" className={s.blockTitle}>
                  The <em>night</em> in frames
                </h2>
              </div>
              {isPast && images.length > 6 && (
                <Link href={`/memories/${slug}`} className="link-arrow">
                  All {images.length} photos <ArrowRight />
                </Link>
              )}
            </div>
            {images.length > 0 ? (
              <GalleryGrid items={mediaPreview} tone={tone} label={`${event.title} photos`} pattern={PREVIEW_PATTERN} />
            ) : (
              <EmptyState title="Photos coming soon." body="The gallery for this event is being put together." />
            )}
          </div>
        </section>
      )}

      {/* ---------- Videos ---------- */}
      {videos.length > 0 && (
        <section className={`section section--tight ${s.block}`} aria-labelledby="videos">
          <div className="container">
            <div className={s.blockHead}>
              <div>
                <p className="section-num">04 — Film</p>
                <h2 id="videos" className={s.blockTitle}>
                  Video <em>memories</em>
                </h2>
              </div>
            </div>
            <VideoGallery videos={videos} tone={tone} />
          </div>
        </section>
      )}

      {/* ---------- Reels ---------- */}
      {reels.length > 0 && (
        <section className={`section section--tight ${s.block}`} aria-labelledby="reels">
          <div className="container">
            <div className={s.blockHead}>
              <div>
                <p className="section-num">05 — Instagram</p>
                <h2 id="reels" className={s.blockTitle}>
                  From <em>Instagram</em>
                </h2>
              </div>
            </div>
            <ReelGrid reels={reels} />
          </div>
        </section>
      )}

      {/* ---------- Registration / memories ---------- */}
      <section className={`section ${s.ticketSec}`} aria-labelledby="tickets-title">
        <div className={`container ${s.ticketGrid}`}>
          <div>
            <p className="section-num">{isPast ? "After the night" : "Registration"}</p>
            <h2 id="tickets-title" className={s.ticketTitle}>
              {isPast ? (
                <>
                  Relive <em>{event.title}.</em>
                </>
              ) : (
                <>
                  Save your <em>spot.</em>
                </>
              )}
            </h2>
            <div className={s.social}>
              <a href={site.social.instagram.url} target="_blank" rel="noopener noreferrer" className="link-arrow">
                <Instagram /> {site.social.instagram.handle}
              </a>
              {event.links
                ?.filter((l) => l.url !== site.social.instagram.url)
                .map((l) => (
                  <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer" className="link-arrow">
                    {l.label} <ArrowUpRight />
                  </a>
                ))}
            </div>
          </div>
          <BookingPanel eventSlug={slug} eventTitle={event.title} booking={event.booking} hasMemories={hasMemories} />
        </div>
      </section>

      {/* ---------- More ---------- */}
      <section className={`section section--tight ${s.more}`} aria-labelledby="more">
        <div className="container">
          <div className={s.blockHead}>
            <div>
              <p className="section-num">More from Club SZN</p>
              <h2 id="more" className={s.blockTitle}>
                Other <em>SZNs</em>
              </h2>
            </div>
            <Link href="/events" className="link-arrow">
              All events <ArrowRight />
            </Link>
          </div>
          {others.length > 0 ? (
            <EventIndex events={others} />
          ) : (
            <EmptyState
              title="The next SZN is yet to be announced."
              body="Follow CLUB SZN on Instagram to hear about new events first."
            />
          )}
        </div>
      </section>
    </div>
  );
}
