import type { Metadata } from "next";
import Link from "next/link";
import { PageIntro } from "@/components/ui/PageIntro";
import { Reveal } from "@/components/ui/Reveal";
import { GalleryGrid } from "@/components/gallery/GalleryGrid";
import { PREVIEW_PATTERN } from "@/lib/gallery";
import { EmptyState } from "@/components/gallery/EmptyState";
import { ArrowRight } from "@/components/ui/Icons";
import { getPastEvents } from "@/server/catalog";
import { resolveEvent } from "@/lib/media";
import { eventPlace, formatEventDate } from "@/lib/format";
import type { MediaItem, Resolved } from "@/lib/types";
import s from "./memories.module.css";

export const metadata: Metadata = {
  title: "Memories",
  description: "Photos, videos and reels from past CLUB SZN events in Chennai, including Diwali SZN.",
  openGraph: { title: "CLUB SZN Memories", url: "/memories" },
  alternates: { canonical: "/memories" },
};


// Reads the live event catalogue (database) on every request.
export const dynamic = "force-dynamic";

export default async function MemoriesPage() {
  const past = (await getPastEvents()).map(resolveEvent);

  return (
    <>
      <PageIntro
        index="04"
        eyebrow="Memories"
        title={
          <>
            Moments <em className="metal">we keep.</em>
          </>
        }
        lede="Every SZN leaves something behind. Photographs, films and reels from the nights we've shared."
      />

      <section className={`section ${s.archive}`}>
        <div className="container">
          {past.length === 0 && <EmptyState title="No memories yet." body="Galleries appear here after each event." />}
          {past.map((ev, idx) => {
            const tone = ev.slug.includes("diwali") ? "warm" : "neutral";
            const preview: Resolved<MediaItem>[] = [
              ...[...ev.gallery.images].sort((a, b) => Number(b.available) - Number(a.available)).slice(0, 5),
              ...ev.gallery.videos.slice(0, 1),
            ];
            const photos = ev.gallery.images.filter((i) => i.available).length;
            const videos = ev.gallery.videos.filter((v) => v.available).length;
            const reels = ev.gallery.reels.length;
            const [first, ...rest] = ev.title.split(" ");
            return (
              <article key={ev.slug} className={`${s.chapter} ${ev.accent === "gold" ? s.ember : s.violet}`} aria-labelledby={`m-${ev.slug}`}>
                <div className={s.chapterHead}>
                  <Reveal className={s.chapterNum}>
                    <span>Chapter</span>
                    <b>{String(idx + 1).padStart(2, "0")}</b>
                  </Reveal>
                  <Reveal delay={0.05}>
                    <h2 id={`m-${ev.slug}`} className={s.chapterTitle}>
                      <Link href={`/memories/${ev.slug}`}>
                        {first} {rest.length > 0 && <em>{rest.join(" ")}</em>}
                      </Link>
                    </h2>
                  </Reveal>
                  <Reveal delay={0.1} className={s.chapterMeta}>
                    <dl>
                      <div>
                        <dt>Date</dt>
                        <dd>{formatEventDate(ev, "short")}</dd>
                      </div>
                      <div>
                        <dt>Place</dt>
                        <dd>{eventPlace(ev)}</dd>
                      </div>
                      <div>
                        <dt>Archive</dt>
                        <dd>
                          {photos + videos + reels > 0
                            ? `${photos} photos · ${videos} films · ${reels} reels`
                            : "Being curated — media coming soon"}
                        </dd>
                      </div>
                    </dl>
                    <div className={s.chapterBtns}>
                      <Link href={`/memories/${ev.slug}`} className="btn btn--primary">
                        Explore gallery <ArrowRight />
                      </Link>
                      <Link href={`/events/${ev.slug}`} className="link-arrow">
                        Event details
                      </Link>
                    </div>
                  </Reveal>
                </div>
                {preview.length > 0 ? (
                  <GalleryGrid items={preview} tone={tone} label={`${ev.title} preview`} pattern={PREVIEW_PATTERN} />
                ) : (
                  <EmptyState title="Gallery coming soon." body="Photos and videos from this event will be added here." />
                )}
              </article>
            );
          })}
        </div>
      </section>
    </>
  );
}
