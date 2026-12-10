import Link from "next/link";
import { Hero } from "@/components/home/Hero";
import { EventCarousel } from "@/components/events/EventCarousel";
import { GalleryGrid } from "@/components/gallery/GalleryGrid";
import { Marquee } from "@/components/ui/Marquee";
import { Reveal, RevealText } from "@/components/ui/Reveal";
import { ScrollStatement } from "@/components/ui/ScrollStatement";
import { Formats } from "@/components/home/Formats";
import { DiwaliFeature } from "@/components/home/DiwaliFeature";
import { CityBand } from "@/components/home/CityBand";
import { LightField } from "@/components/fx/LightField";
import { RoundBadge } from "@/components/ui/RoundButton";
import { SmartImage } from "@/components/ui/Media";
import { ArrowRight, ArrowUpRight, Instagram } from "@/components/ui/Icons";
import { getEvent, getFeaturedEvents, getPastEvents } from "@/server/catalog";
import { site } from "@/data/site";
import { findAsset, resolveEvent, resolveImage } from "@/lib/media";
import { formatEventDate } from "@/lib/format";
import { toCardData } from "@/lib/eventCards";
import type { MediaItem, Resolved } from "@/lib/types";
import { GALLERY_PATTERN } from "@/lib/gallery";
import s from "./home.module.css";


// Reads the live event catalogue (database) on every request.
export const dynamic = "force-dynamic";

export default async function HomePage() {
  const featured = (await getFeaturedEvents()).map((e) => toCardData(e));
  const diwaliRaw = await getEvent("diwali-szn");
  const diwali = diwaliRaw ? resolveEvent(diwaliRaw) : null;

  const past = (await getPastEvents()).map(resolveEvent);
  const memories: Resolved<MediaItem>[] = [];
  for (const ev of past) {
    const imgs = [...ev.gallery.images].sort((a, b) => Number(b.available) - Number(a.available));
    memories.push(...imgs.slice(3, 8));
    if (ev.gallery.videos[0]) memories.splice(2, 0, ev.gallery.videos[0]);
    if (ev.gallery.videos[1]) memories.push(ev.gallery.videos[1]);
    if (memories.length >= 7) break;
  }

  const aboutA = resolveImage({ type: "image", src: site.assets.aboutImages[0], alt: "CLUB SZN community" });
  const aboutB = resolveImage({ type: "image", src: site.assets.aboutImages[1], alt: "CLUB SZN event moment" });

  return (
    <>
      <Hero video={findAsset(site.assets.heroVideo, "video")} image={findAsset(site.assets.heroImage)} feature={featured[0]} />

      <Marquee items={["It's social szn", "Chennai", "Parties", "Celebrations", "Community", "Good people", "Memories", "Your SZN"]} />

      {/* ---------- 01 Featured events ---------- */}
      <section id="featured" className={`section ${s.featured}`} aria-label="Featured events">
        <EventCarousel
          events={featured}
          eyebrow="01 — Featured"
          heading={
            <>
              The SZN <em>edit.</em>
            </>
          }
        />
        <div className="container" style={{ marginTop: 40 }}>
          <Link href="/events" className="link-arrow">
            See all events <ArrowRight />
          </Link>
        </div>
      </section>

      {/* ---------- 02 About: editorial spread on paper ---------- */}
      <section className={`on-paper ${s.about}`} aria-labelledby="about-title">
        <div className="container">
          <div className={s.rail}>
            <span>02 — About the club</span>
            <span className={s.railMid}>Club SZN · {site.location.city}</span>
            <span>A social &amp; events community</span>
          </div>

          <h2 id="about-title" className={s.aboutTitle}>
            <span className={s.aLine}>
              <RevealText text="We don't" />
            </span>
            <span className={`${s.aLine} ${s.aIndent}`}>
              <RevealText text="just host." delay={0.08} />
            </span>
            <span className={`${s.aLine} ${s.aSerif}`}>
              <RevealText text="We create moments." delay={0.16} />
            </span>
          </h2>

          <div className={s.aboutGrid}>
            <Reveal className={s.figA} y={60}>
              <figure>
                <div className={s.frame}>
                  <SmartImage item={aboutA} sizes="(min-width: 980px) 34vw, 70vw" />
                </div>
                <figcaption>Fig. 01 — The SZN community</figcaption>
              </figure>
            </Reveal>

            <div className={s.aboutText}>
              <Reveal>
                <p className={s.standfirst}>
                  CLUB SZN is a community-driven social and event brand from Chennai, bringing people together through
                  parties, celebrations and social gatherings.
                </p>
              </Reveal>
              <Reveal delay={0.08} className={`body-copy dropcap ${s.cols}`}>
                <p>
                  The kind of nights where you arrive knowing a few faces and leave with a few more friends. Every event
                  is its own season, its own SZN: a new theme, a new reason to celebrate and a new set of memories.
                </p>
                <p>
                  What stays the same is the community that shows up for it, and the care that goes into every detail,
                  from the first invite to the last photo.
                </p>
              </Reveal>
              <Reveal delay={0.12}>
                <Link href="/about" className="btn btn--primary">
                  Discover more <ArrowRight />
                </Link>
              </Reveal>
            </div>

            <Reveal className={s.figB} y={100} delay={0.1}>
              <figure>
                <div className={s.frame}>
                  <SmartImage item={aboutB} sizes="(min-width: 980px) 26vw, 60vw" />
                </div>
                <figcaption>Fig. 02 — A night out</figcaption>
              </figure>
            </Reveal>

            <Reveal className={s.quote} delay={0.15}>
              <blockquote>
                &ldquo;Good people. Great energy. <em>Unforgettable memories.</em>&rdquo;
              </blockquote>
              <span className="mono">— The SZN promise</span>
            </Reveal>
          </div>

          <ol className={s.pillars}>
            {[
              ["Experiences", "Parties, festive celebrations and nights out, planned with care from the first detail to the last."],
              ["Community", "A growing circle of people who show up for the energy and stay for each other."],
              ["Moments", "Nights worth remembering, with the photos and videos to bring them back."],
            ].map(([t, d], i) => (
              <Reveal as="li" key={t} className={s.pillar} delay={i * 0.08}>
                <span className={s.pNum}>0{i + 1}</span>
                <h3>{t}</h3>
                <p>{d}</p>
              </Reveal>
            ))}
          </ol>
        </div>
      </section>

      {/* ---------- 03 Statement ---------- */}
      <section className={`section ${s.statementSec}`} aria-label="What CLUB SZN is about">
        <div className="container">
          <p className="section-num" style={{ marginBottom: 36 }}>
            03 — The idea
          </p>
          <ScrollStatement
            className={s.statement}
            text="Every SZN is a new reason to dress up, show up and meet the people who make Chennai feel like home."
            accentWords={["dress", "show", "home"]}
          />
        </div>
      </section>

      {/* ---------- 04 Formats ---------- */}
      <section className={`section ${s.formats}`} aria-labelledby="formats-title" style={{ paddingTop: 0 }}>
        <div className="container">
          <div className={s.secHead}>
            <p className="section-num">04 — What we host</p>
            <h2 id="formats-title" className={s.secTitle}>
              Different nights, <em>same energy.</em>
            </h2>
          </div>
          <Formats />
        </div>
      </section>

      {/* ---------- 05 Diwali SZN feature ---------- */}
      {diwali && (
        <DiwaliFeature
          index="05"
          slug={diwali.slug}
          title={diwali.title}
          tagline={diwali.tagline}
          summary={diwali.summary}
          description={diwali.description}
          city={diwali.city}
          dateLabel={formatEventDate(diwali)}
          cover={diwali.cover}
          memories={diwali.gallery.images.slice(0, 3)}
        />
      )}

      <CityBand a="The city is yours" b="It's your szn" />

      {/* ---------- 06 Memories ---------- */}
      {memories.length > 0 && (
        <section className={`section ${s.memories}`} aria-labelledby="memories-title">
          <div className="container">
            <div className={s.memHead}>
              <div className={s.secHead}>
                <p className="section-num">06 — Memories</p>
                <h2 id="memories-title" className={s.secTitle}>
                  Moments <em>we keep.</em>
                </h2>
              </div>
              <div className={s.memAside}>
                <p className="muted">Photos and films from the nights we&apos;ve shared. Tap any frame to view it full screen.</p>
                <Link href="/memories" className="link-arrow">
                  View all memories <ArrowRight />
                </Link>
              </div>
            </div>
            <GalleryGrid items={memories} tone="warm" label="Memories preview" pattern={GALLERY_PATTERN} />
          </div>
        </section>
      )}

      {/* ---------- Closing ---------- */}
      <section className={s.cta} aria-labelledby="cta-title">
        <div className={s.ctaField} aria-hidden>
          <LightField beams={5} intensity={0.7} />
        </div>
        <div className={`container ${s.ctaInner}`}>
          <Reveal>
            <p className="section-num">Join the community</p>
          </Reveal>
          <h2 id="cta-title" className={s.ctaTitle}>
            <span className={s.cLine}>
              <RevealText text="Your next" />
            </span>
            <span className={`${s.cLine} ${s.cSerif}`}>
              <RevealText text="memory" delay={0.1} />
            </span>
            <span className={s.cLine}>
              <RevealText text="starts here." delay={0.2} />
            </span>
          </h2>
          <Reveal delay={0.2} className={s.ctaRow}>
            <a
              href={site.social.instagram.url}
              target="_blank"
              rel="noopener noreferrer"
              className={s.igRound}
              aria-label={`Follow ${site.social.instagram.handle} on Instagram`}
              data-cursor="Follow"
            >
              <RoundBadge id="ring-ig" text={`Follow ${site.social.instagram.handle} ✦ On Instagram ✦ `} icon={<Instagram />} size={170} />
            </a>
            <div className={s.ctaText}>
              <p>
                New events are announced on Instagram first. Follow <b>{site.social.instagram.handle}</b> and be the
                first to know when the next SZN drops.
              </p>
              <div className={s.ctaBtns}>
                <Link href="/events" className="btn btn--primary">
                  Explore Events <ArrowRight />
                </Link>
                <a href={site.social.instagram.url} target="_blank" rel="noopener noreferrer" className="btn btn--ghost">
                  Instagram <ArrowUpRight />
                </a>
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}
