"use client";

import Link from "next/link";
import { AnimatePresence, motion, useMotionValue, useSpring } from "framer-motion";
import { useRef, useState } from "react";
import { SmartImage } from "@/components/ui/Media";
import { ArrowUpRight } from "@/components/ui/Icons";
import { cx } from "@/lib/format";
import type { EventCardData } from "./types";
import s from "./EventIndex.module.css";

/**
 * Events as an editorial index: oversized titles in rows, with the
 * event's poster following the cursor on desktop and inline on mobile.
 */
export function EventIndex({ events, startAt = 1 }: { events: EventCardData[]; startAt?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const placed = useRef(false);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const sx = useSpring(x, { stiffness: 240, damping: 28 });
  const sy = useSpring(y, { stiffness: 240, damping: 28 });

  return (
    <div
      onPointerMove={(e) => {
        const nx = e.clientX + 28;
        const ny = e.clientY - 180;
        if (!placed.current) {
          x.jump(nx);
          y.jump(ny);
          sx.jump(nx);
          sy.jump(ny);
          placed.current = true;
        } else {
          x.set(nx);
          y.set(ny);
        }
      }}
      onPointerLeave={() => {
        setHover(null);
        placed.current = false;
      }}
    >
      <ol className={s.list}>
        {events.map((ev, i) => {
          const [first, ...rest] = ev.title.split(" ");
          const isPast = ev.status === "past";
          return (
            <li
              key={ev.slug}
              className={cx(s.row, ev.accent === "gold" ? s.ember : s.violet)}
              onPointerEnter={(e) => e.pointerType === "mouse" && setHover(i)}
            >
              <Link href={`/events/${ev.slug}`} className={s.link} data-cursor="Open">
                <span className={s.num}>{String(i + startAt).padStart(2, "0")}</span>
                <span className={s.thumb} aria-hidden>
                  <SmartImage item={ev.visual} sizes="120px" quiet art={{ title: ev.title, accent: ev.accent, bare: true, compact: true }} />
                </span>
                <span className={s.title}>
                  {first} {rest.length > 0 && <em>{rest.join(" ")}</em>}
                </span>
                <span className={s.meta}>
                  <span>{ev.dateLabel}</span>
                  <span>{ev.place}</span>
                </span>
                <span className={s.status}>
                  <span className={cx("chip", isPast ? "chip--past" : "chip--live")}>{isPast ? "Past event" : "Upcoming"}</span>
                </span>
                <span className={s.arrow} aria-hidden>
                  <ArrowUpRight />
                </span>
              </Link>
              {isPast && ev.hasMemories && (
                <Link href={`/memories/${ev.slug}`} className={s.memLink}>
                  View memories
                </Link>
              )}
            </li>
          );
        })}
      </ol>
      <AnimatePresence>
        {hover !== null && events[hover] && (
          <motion.div
            className={s.preview}
            style={{ x: sx, y: sy }}
            initial={{ opacity: 0, scale: 0.85, clipPath: "inset(100% 0 0 0)" }}
            animate={{ opacity: 1, scale: 1, clipPath: "inset(0% 0 0 0)" }}
            exit={{ opacity: 0, scale: 0.9 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            aria-hidden
          >
            <SmartImage key={hover} item={events[hover].poster} sizes="280px" quiet
              art={{ title: events[hover].title, accent: events[hover].accent, city: events[hover].place, compact: true }} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
