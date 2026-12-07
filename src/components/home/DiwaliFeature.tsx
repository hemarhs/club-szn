"use client";

import Link from "next/link";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { useRef } from "react";
import { SmartImage } from "@/components/ui/Media";
import { RoundBadge } from "@/components/ui/RoundButton";
import { Reveal } from "@/components/ui/Reveal";
import { ArrowRight } from "@/components/ui/Icons";
import type { ImageItem, Resolved } from "@/lib/types";
import s from "./DiwaliFeature.module.css";

interface Props {
  slug: string;
  title: string;
  tagline: string | undefined;
  summary: string;
  description: string[];
  city: string;
  dateLabel: string;
  cover: Resolved<ImageItem>;
  memories: Resolved<ImageItem>[];
  index: string;
}

/**
 * The past-event feature: a pinned, scroll-driven reveal where the event
 * window opens to full-bleed behind its title, followed by an editorial
 * spread with memory previews.
 */
export function DiwaliFeature({ slug, title, tagline, summary, description, city, dateLabel, cover, memories, index }: Props) {
  const pin = useRef<HTMLDivElement>(null);
  const spread = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: pin, offset: ["start start", "end end"] });
  const clip = useTransform(
    scrollYProgress,
    [0, 0.65],
    reduce ? ["inset(0% 0% 0% 0%)", "inset(0% 0% 0% 0%)"] : ["inset(24% 28% 24% 28%)", "inset(0% 0% 0% 0%)"],
  );
  const imgScale = useTransform(scrollYProgress, [0, 0.8], [reduce ? 1 : 1.35, 1]);
  const leftX = useTransform(scrollYProgress, [0, 0.7], ["0vw", reduce ? "0vw" : "-3vw"]);
  const rightX = useTransform(scrollYProgress, [0, 0.7], ["0vw", reduce ? "0vw" : "3vw"]);
  const capOpacity = useTransform(scrollYProgress, [0.5, 0.8], [0, 1]);
  const kickerOpacity = useTransform(scrollYProgress, [0, 0.35], [1, 0]);

  const { scrollYProgress: sp } = useScroll({ target: spread, offset: ["start end", "end start"] });
  const y1 = useTransform(sp, [0, 1], reduce ? [0, 0] : [80, -80]);
  const y2 = useTransform(sp, [0, 1], reduce ? [0, 0] : [160, -120]);
  const y3 = useTransform(sp, [0, 1], reduce ? [0, 0] : [40, -40]);
  const ys = [y1, y2, y3];

  const [first, ...rest] = title.split(" ");

  return (
    <section className={s.feature} aria-labelledby="diwali-title">
      <div ref={pin} className={s.pin}>
        <div className={s.sticky}>
          <motion.div className={s.kicker} style={{ opacity: kickerOpacity }}>
            <p className="section-num">{index} — Past event</p>
            <p className={s.story}>
              Every night <em>has a story.</em>
            </p>
          </motion.div>

          <motion.div className={s.window} style={{ clipPath: clip }}>
            <motion.div className={s.windowInner} style={{ scale: imgScale }}>
              <SmartImage item={cover} sizes="100vw" quiet art={{ title, accent: "gold", city, bare: true, compact: true }} />
            </motion.div>
            <div className={s.windowShade} />
          </motion.div>

          <h2 id="diwali-title" className={s.title}>
            <motion.span style={{ x: leftX }}>{first}</motion.span>{" "}
            <motion.em style={{ x: rightX }}>{rest.join(" ")}</motion.em>
          </h2>

          <motion.div className={s.caption} style={{ opacity: capOpacity }}>
            <span>{city}</span>
            <span>{tagline}</span>
            <span>{dateLabel}</span>
          </motion.div>
        </div>
      </div>

      <div ref={spread} className={`container ${s.spread}`}>
        <div className={s.copy}>
          <Reveal>
            <p className="section-num">The night</p>
          </Reveal>
          <Reveal delay={0.05}>
            <p className={s.lead}>{summary}</p>
          </Reveal>
          <Reveal delay={0.1} className={`body-copy ${s.body}`}>
            {description.slice(0, 1).map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </Reveal>
          <Reveal delay={0.15} className={s.actions}>
            <Link href={`/memories/${slug}`} className={s.round} aria-label={`Explore ${title} memories`} data-cursor="Open">
              <RoundBadge id="ring-diwali" text="Explore memories ✦ Explore memories ✦ " icon={<ArrowRight />} size={156} />
            </Link>
            <div className={s.links}>
              <Link href={`/memories/${slug}`} className="link-arrow">
                Explore memories
              </Link>
              <Link href={`/events/${slug}`} className="link-arrow">
                Event details
              </Link>
            </div>
          </Reveal>
        </div>

        <div className={s.plates}>
          {memories.slice(0, 3).map((m, i) => (
            <motion.div key={m.src} className={`${s.plate} ${s[`p${i}`]}`} style={{ y: ys[i] }}>
              <Link href={`/memories/${slug}`} className={s.plateLink} data-cursor="View" aria-label={`${m.alt}${m.available ? "" : " (placeholder)"}`}>
                <SmartImage item={m} tone="warm" sizes="(min-width: 980px) 24vw, 45vw" />
              </Link>
              <span className={s.fig}>Fig. 0{i + 1}</span>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
