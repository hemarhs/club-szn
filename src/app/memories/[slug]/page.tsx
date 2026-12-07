import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { events, getEvent } from "@/data/events";
import { site } from "@/data/site";
import { eventVisual, resolveEvent } from "@/lib/media";
import { eventPlace, formatEventDate } from "@/lib/format";
import { SmartImage } from "@/components/ui/Media";
import { Reveal } from "@/components/ui/Reveal";
import { ArrowRight, Instagram } from "@/components/ui/Icons";
import { SectionNav } from "@/components/ui/SectionNav";
import { GALLERY_PATTERN } from "@/lib/gallery";
import { EventArt } from "@/components/ui/Media";
import { GalleryGrid } from "@/components/gallery/GalleryGrid";
import { VideoGallery } from "@/components/gallery/VideoGallery";
import { ReelGrid } from "@/components/gallery/InstagramReel";
import { EmptyState } from "@/components/gallery/EmptyState";
import s from "../memories.module.css";

type Params = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return events.filter((e) => e.status === "past").map((e) => ({ slug: e.slug }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const event = getEvent(slug);
  if (!event) return {};
  const visual = eventVisual(resolveEvent(event));
  const images = visual?.available ? [{ url: visual.src, alt: visual.alt }] : undefined;
  const title = `${event.title} Memories`;
  const description = `Photos, videos and reels from ${event.title} by CLUB SZN, ${event.city}.`;
  return {
    title,
    description,
    alternates: { canonical: `/memories/${slug}` },
    openGraph: { title: `${title} | CLUB SZN`, description, url: `/memories/${slug}`, ...(images ? { images } : {}) },
    twitter: { title: `${title} | CLUB SZN`, description, ...(images ? { images } : {}) },
  };
}

export default async function GalleryPage({ params }: Params) {
  const { slug } = await params;
  const raw = getEvent(slug);
  if (!raw || raw.status !== "past") notFound();
  const event = resolveEvent(raw);
  const tone = slug.includes("diwali") ? "warm" : "neutral";
  const { images, videos, reels } = event.gallery;
  const realPhotos = images.filter((i) => i.available).length;
  const realVideos = videos.filter((v) => v.available).length;
  const [first, ...rest] = event.title.split(" ");

  const accent = event.accent ?? "violet";

  return (
    <div className={accent === "gold" ? s.ember : s.violet}>
      {/* ---------- Cover ---------- */}
      <section className={s.cover} aria-labelledby="gallery-title">
        <div className={s.coverMedia}>
          <SmartImage item={event.cover} sizes="100vw" priority quiet art={{ title: event.title, accent, city: event.city, compact: true, bare: true }} />
        </div>
        <div className={s.coverShade} aria-hidden />
        <div className={`container ${s.coverRail}`}>
          <span>The memories</span>
          <span>{eventPlace(event)}</span>
          <span>{formatEventDate(event, "short")}</span>
        </div>
        <div className={`container ${s.coverContent}`}>
          <Reveal y={60}>
            <h1 id="gallery-title" className={s.coverTitle}>
              <span>{first}</span> {rest.length > 0 && <em>{rest.join(" ")}</em>}
            </h1>
          </Reveal>
          <Reveal delay={0.15} className={s.coverRow}>
            <p className={s.coverSub}>
              The night, <em>kept.</em>
            </p>
            <p className={s.coverLede}>{event.summary}</p>
          </Reveal>
        </div>
      </section>

      <div className={s.navScope}>
      <SectionNav
        label="Gallery sections"
        items={[
          { id: "about", label: "About" },
          { id: "photos", label: "Photos", count: images.length },
          { id: "videos", label: "Films", count: videos.length },
          { id: "reels", label: "Reels", count: reels.length },
          { id: "highlights", label: "Highlights" },
        ]}
      />

      {/* ---------- About ---------- */}
      <section id="about" className={`section ${s.block}`} aria-labelledby="about-title">
        <div className={`container ${s.intro}`}>
          <Reveal className={s.poster} y={60}>
            {event.poster ? (
              <SmartImage item={event.poster} sizes="(min-width: 980px) 460px, 100vw" art={{ title: event.title, accent, city: event.city, line: event.tagline }} />
            ) : (
              <EventArt title={event.title} accent={accent} city={event.city} line={event.tagline} />
            )}
          </Reveal>
          <div className={s.introText}>
            <Reveal>
              <p className="section-num">01 — About {event.title}</p>
            </Reveal>
            <Reveal delay={0.05}>
              <h2 id="about-title" className={s.tagline}>
                {event.tagline ?? "The night, in pictures."}
              </h2>
            </Reveal>
            <Reveal className="body-copy dropcap" delay={0.1}>
              {event.description.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </Reveal>
            <Reveal delay={0.15} className={s.introActions}>
              <a href="#photos" className="btn btn--primary">
                View photos <ArrowRight />
              </a>
              <Link href={`/events/${slug}`} className="btn btn--ghost">
                Event details
              </Link>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ---------- Photos ---------- */}
      <section id="photos" className={`section ${s.block}`} aria-labelledby="photos-title">
        <div className="container">
          <div className={s.blockHead}>
            <div>
              <p className="section-num">02 — Photography</p>
              <h2 id="photos-title" className={s.blockTitle}>
                Photo <em>gallery</em>
              </h2>
            </div>
            <p className={s.hint}>Tap any frame to view it full screen</p>
          </div>
          {images.length > 0 && realPhotos === 0 && (
            <p className={`placeholder-note ${s.note}`}>
              Placeholder frames: add photos to <code>public/assets/events/{slug}/images/</code>
            </p>
          )}
          {images.length > 0 ? (
            <GalleryGrid items={images} tone={tone} label={`${event.title} photos`} pattern={GALLERY_PATTERN} />
          ) : (
            <EmptyState title="Photos coming soon." body="Photos from this event will be added here." />
          )}
        </div>
      </section>

      {/* ---------- Videos ---------- */}
      <section id="videos" className={`section ${s.block} ${s.films}`} aria-labelledby="videos-title">
        <div className="container">
          <div className={s.blockHead}>
            <div>
              <p className="section-num">03 — Film</p>
              <h2 id="videos-title" className={s.blockTitle}>
                Video <em>memories</em>
              </h2>
            </div>
          </div>
          {videos.length > 0 && realVideos === 0 && (
            <p className={`placeholder-note ${s.note}`}>
              Placeholder films: add .mp4 files to <code>public/assets/events/{slug}/videos/</code>
            </p>
          )}
          {videos.length > 0 ? (
            <VideoGallery videos={videos} tone={tone} />
          ) : (
            <EmptyState title="Videos coming soon." body="Video moments from this event will be added here." />
          )}
        </div>
      </section>

      {/* ---------- Reels ---------- */}
      <section id="reels" className={`section ${s.block}`} aria-labelledby="reels-title">
        <div className="container">
          <div className={s.blockHead}>
            <div>
              <p className="section-num">04 — Instagram</p>
              <h2 id="reels-title" className={s.blockTitle}>
                The <em>reels</em>
              </h2>
            </div>
            <a href={site.social.instagram.url} target="_blank" rel="noopener noreferrer" className="link-arrow">
              <Instagram /> {site.social.instagram.handle}
            </a>
          </div>
          {reels.length > 0 ? (
            <ReelGrid reels={reels} />
          ) : (
            <EmptyState
              title="Reels are on Instagram."
              body={`Reels from ${event.title} will be shown here soon. Until then, you can watch them on the CLUB SZN Instagram.`}
              hint={
                <>
                  Placeholder: add public reel links to <code>gallery.reels</code> in <code>src/data/events.ts</code>
                </>
              }
            />
          )}
        </div>
      </section>

      {/* ---------- Highlights ---------- */}
      <section id="highlights" className={`section ${s.block}`} aria-labelledby="hl-title">
        <div className="container">
          <div className={s.blockHead}>
            <div>
              <p className="section-num">05 — Highlights</p>
              <h2 id="hl-title" className={s.blockTitle}>
                Event <em>highlights</em>
              </h2>
            </div>
          </div>
          {event.highlights.length > 0 ? (
            <ol className={s.highlights}>
              {event.highlights.map((h, i) => (
                <li key={h}>
                  <span>{String(i + 1).padStart(2, "0")}</span>
                  {h}
                </li>
              ))}
            </ol>
          ) : (
            <div className={s.hlEmpty}>
              <p>Highlights from the night are being written up.</p>
              <p className="placeholder-note">
                Placeholder: add <code>highlights</code> in <code>src/data/events.ts</code>
              </p>
            </div>
          )}
        </div>
      </section>
      </div>

      <section className={`section ${s.closingSec}`} aria-label="Next steps">
        <div className="container">
          <div className={s.closing}>
            <p className={s.closingLine}>
              Your next memory <em>starts here.</em>
            </p>
            <div className={s.closingBtns}>
              <Link href="/events" className="btn btn--primary">
                Explore Events <ArrowRight />
              </Link>
              <a href={site.social.instagram.url} target="_blank" rel="noopener noreferrer" className="btn btn--ghost">
                <Instagram /> Follow {site.social.instagram.handle}
              </a>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
