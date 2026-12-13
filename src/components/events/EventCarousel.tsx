"use client";

import Link from "next/link";
import { animate, motion, useMotionValue, useReducedMotion, type PanInfo } from "framer-motion";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { site } from "@/data/site";
import { SmartImage } from "@/components/ui/Media";
import { ArrowUpRight, Instagram } from "@/components/ui/Icons";
import { cx } from "@/lib/format";
import type { EventCardData } from "./types";
import s from "./EventCarousel.module.css";

interface Props {
  events: EventCardData[];
  announcement: EventCardData["visual"];
  announcementPoster: EventCardData["visual"];
  /** Adds a final "next SZN, to be announced" slide that links to Instagram */
  showAnnouncementSlide?: boolean;
  heading: React.ReactNode;
  eyebrow?: string;
}

type Slide =
  | { kind: "event"; ev: EventCardData }
  | { kind: "next" };

const ease = [0.16, 1, 0.3, 1] as const;

function LongArrow({ dir }: { dir: "left" | "right" }) {
  return (
    <svg viewBox="0 0 44 14" width="44" height="14" aria-hidden style={{ transform: dir === "left" ? "scaleX(-1)" : undefined }}>
      <path d="M0 7h42M36 1l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="1" />
    </svg>
  );
}

/**
 * Editorial event carousel: the active event fills most of the stage and
 * the neighbours wait at the edge. Drag/swipe, arrows, keys and progress.
 */
export function EventCarousel({ events, announcement, announcementPoster, showAnnouncementSlide = true, heading, eyebrow = "Featured events" }: Props) {
  const slides: Slide[] = [...events.map((ev) => ({ kind: "event" as const, ev })), ...(showAnnouncementSlide ? [{ kind: "next" as const }] : [])];
  const total = slides.length;
  const reduce = useReducedMotion();
  const viewport = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [step, setStep] = useState(0);
  const x = useMotionValue(0);
  const dragged = useRef(false);

  // Slide width + gap, from the first slide's layout
  useLayoutEffect(() => {
    const vp = viewport.current;
    if (!vp) return;
    const measure = () => {
      const first = vp.querySelector<HTMLElement>("[data-slide]");
      const second = vp.querySelectorAll<HTMLElement>("[data-slide]")[1];
      if (!first) return;
      setStep(second ? second.offsetLeft - first.offsetLeft : first.offsetWidth);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(vp);
    return () => ro.disconnect();
  }, [total]);

  useEffect(() => {
    const controls = animate(x, -active * step, reduce ? { duration: 0 } : { type: "spring", stiffness: 140, damping: 26, mass: 0.9 });
    return () => controls.stop();
  }, [active, step, x, reduce]);

  const goTo = useCallback((i: number) => setActive(Math.max(0, Math.min(total - 1, i))), [total]);

  const onDragEnd = (_: unknown, info: PanInfo) => {
    const threshold = Math.min(120, step * 0.18);
    if (info.offset.x < -threshold || info.velocity.x < -500) goTo(active + 1);
    else if (info.offset.x > threshold || info.velocity.x > 500) goTo(active - 1);
    else animate(x, -active * step, { type: "spring", stiffness: 200, damping: 30 });
    window.setTimeout(() => (dragged.current = false), 50);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      goTo(active + 1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      goTo(active - 1);
    }
  };

  // A click on a neighbour brings it forward instead of navigating
  const guard = (i: number) => (e: React.MouseEvent) => {
    if (dragged.current) {
      e.preventDefault();
      return;
    }
    if (i !== active) {
      e.preventDefault();
      goTo(i);
    }
  };

  const current = slides[active];
  const accent = current.kind === "event" ? current.ev.accent : "violet";

  return (
    <div className={cx(s.wrap, accent === "gold" ? s.isEmber : s.isViolet)}>
      <div className={s.ambient} aria-hidden />
      <div className={cx("container", s.head)}>
        <div className={s.headLeft}>
          <p className="section-num">{eyebrow}</p>
          <h2 className={s.heading}>{heading}</h2>
        </div>
        <div className={s.headRight}>
          <p className={s.headNote}>
            Swipe, drag or use the arrows. Every SZN has its own story — tap one to open it.
          </p>
        </div>
      </div>

      <div
        ref={viewport}
        className={s.viewport}
        role="region"
        aria-roledescription="carousel"
        aria-label="Featured events"
        tabIndex={0}
        onKeyDown={onKeyDown}
      >
        <motion.ul
          className={s.track}
          style={{ x }}
          drag={total > 1 ? "x" : false}
          dragConstraints={{ left: -(total - 1) * step - 80, right: 80 }}
          dragElastic={0.12}
          dragMomentum={false}
          onDragStart={() => (dragged.current = true)}
          onDragEnd={onDragEnd}
          data-cursor="Drag"
        >
          {slides.map((sl, i) => {
            const isActive = i === active;
            const num = String(i + 1).padStart(2, "0");
            if (sl.kind === "next") {
              return (
                <li
                  key="next"
                  data-slide
                  className={cx(s.slide, s.violetSlide, isActive && s.active)}
                  aria-roledescription="slide"
                  aria-label={`${i + 1} of ${total}: Next SZN, to be announced`}
                >
                  <a
                    href={site.social.instagram.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={s.card}
                    draggable={false}
                    onClick={guard(i)}
                    data-cursor={isActive ? "Follow" : "Next"}
                  >
                    <div className={s.stage}>
                      <SmartImage item={announcement} sizes="80vw" quiet art={{ title: "Next SZN", accent: "violet", compact: true, bare: true }} />
                    </div>
                    <div className={s.shade} />
                    <span className={s.num} aria-hidden>
                      {num}
                    </span>
                    <div className={s.poster}>
                      <SmartImage item={announcementPoster} sizes="300px" quiet art={{ title: "Next SZN", accent: "violet", compact: true, line: "To be announced" }} />
                    </div>
                    <div className={s.body}>
                      <span className="chip">To be announced</span>
                      <h3 className={s.title}>
                        The next <em>SZN.</em>
                      </h3>
                      <dl className={s.meta}>
                        <div>
                          <dt>When</dt>
                          <dd>Announced on Instagram first</dd>
                        </div>
                        <div>
                          <dt>Where</dt>
                          <dd>{site.location.city}</dd>
                        </div>
                      </dl>
                      <span className={s.cta}>
                        <Instagram /> Follow {site.social.instagram.handle}
                      </span>
                    </div>
                  </a>
                </li>
              );
            }
            const ev = sl.ev;
            const [first, ...rest] = ev.title.split(" ");
            return (
              <li
                key={ev.slug}
                data-slide
                className={cx(s.slide, ev.accent === "gold" ? s.emberSlide : s.violetSlide, isActive && s.active)}
                aria-roledescription="slide"
                aria-label={`${i + 1} of ${total}: ${ev.title}`}
              >
                <Link href={`/events/${ev.slug}`} className={s.card} draggable={false} onClick={guard(i)} data-cursor={isActive ? "View" : "Next"}>
                  <div className={s.stage}>
                    <SmartImage
                      item={ev.visual}
                      sizes="(min-width: 860px) 76vw, 90vw"
                      priority={i === 0}
                      quiet
                      art={{ title: ev.title, accent: ev.accent, city: ev.place, bare: true, compact: true }}
                    />
                  </div>
                  <div className={s.shade} />
                  <span className={s.num} aria-hidden>
                    {num}
                  </span>
                  <div className={s.poster}>
                    <SmartImage item={ev.poster} sizes="300px" quiet art={{ title: ev.title, accent: ev.accent, compact: true, city: ev.place }} />
                  </div>
                  <div className={s.body}>
                    <span className={cx("chip", ev.status === "upcoming" ? "chip--live" : "chip--past")}>
                      {ev.status === "upcoming" ? "Upcoming" : "Past event"}
                    </span>
                    <h3 className={s.title}>
                      {first} {rest.length > 0 && <em>{rest.join(" ")}</em>}
                    </h3>
                    <dl className={s.meta}>
                      <div>
                        <dt>Date</dt>
                        <dd>{ev.dateLabel}</dd>
                      </div>
                      <div>
                        <dt>Where</dt>
                        <dd>{ev.place}</dd>
                      </div>
                    </dl>
                    <p className={s.summary}>{ev.summary}</p>
                    <span className={s.cta}>
                      View event <ArrowUpRight />
                    </span>
                  </div>
                </Link>
              </li>
            );
          })}
        </motion.ul>
      </div>

      {total > 1 && (
        <div className={cx("container", s.foot)}>
          <span className={s.count} aria-live="polite">
            <b>{String(active + 1).padStart(2, "0")}</b>
            <span>/</span>
            {String(total).padStart(2, "0")}
          </span>
          <div className={s.progress} aria-hidden>
            <motion.span
              className={s.progressFill}
              animate={{ scaleX: (active + 1) / total }}
              transition={{ duration: 0.9, ease }}
            />
          </div>
          <div className={s.arrows}>
            <button type="button" className={s.arrow} onClick={() => goTo(active - 1)} disabled={active === 0} aria-label="Previous event">
              <LongArrow dir="left" />
            </button>
            <button type="button" className={s.arrow} onClick={() => goTo(active + 1)} disabled={active >= total - 1} aria-label="Next event">
              <LongArrow dir="right" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
