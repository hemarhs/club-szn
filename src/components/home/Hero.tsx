"use client";

import Link from "next/link";
import { SmartImage } from "@/components/ui/Media";
import type { Resolved, ImageItem } from "@/lib/types";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { useRef } from "react";
import { site } from "@/data/site";
import type { EventCardData } from "@/components/events/types";
import { ArrowRight, ArrowUpRight } from "@/components/ui/Icons";
import { LightField } from "@/components/fx/LightField";
import { FitText } from "@/components/fx/FitText";
import { LocalTime } from "@/components/fx/LocalTime";
import { Magnetic } from "@/components/ui/Magnetic";
import { useIntroReady } from "@/lib/intro";
import s from "./Hero.module.css";

const ease = [0.16, 1, 0.3, 1] as const;

interface Props {
  video: string | null;
  image: Resolved<ImageItem>;
  feature?: EventCardData;
}

/** Splits a word into letters that rise one after another. */
function Letters({ text, delay, play, step = 0.05 }: { text: string; delay: number; play: boolean; step?: number }) {
  const reduce = useReducedMotion();
  return (
    <>
      {Array.from(text).map((ch, i) => (
        <span key={i} className={s.letterMask}>
          <motion.span
            className={s.letter}
            initial={reduce ? false : { y: "105%" }}
            animate={play ? { y: 0 } : undefined}
            transition={{ duration: 1.5, ease, delay: delay + i * step }}
          >
            {ch === " " ? " " : ch}
          </motion.span>
        </span>
      ))}
    </>
  );
}

export function Hero({ video, image, feature }: Props) {
  const ref = useRef<HTMLElement>(null);
  const labelsRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const markRef = useRef<HTMLDivElement>(null);

  /*
   * The wordmark spans the full width, but never so tall that it pushes the
   * headline up into the label row or runs off the bottom of the first screen.
   * The free space between the label row and the headline is how much the
   * wordmark may grow; if it is negative the wordmark shrinks instead.
   */
  const capWordmark = (fitted: number) => {
    const labels = labelsRef.current;
    const content = contentRef.current;
    const mark = markRef.current;
    if (!labels || !content || !mark) return fitted;
    const kids = Array.from(content.children) as HTMLElement[];
    if (!kids.length) return fitted;
    const top = Math.min(...kids.map((k) => k.getBoundingClientRect().top));
    const breath = Math.max(28, window.innerHeight * 0.07);
    const free = top - labels.getBoundingClientRect().bottom - breath;
    const h = mark.offsetHeight;
    if (h <= 0) return fitted;
    return Math.max(48, fitted * ((h + free) / h));
  };
  const reduce = useReducedMotion();
  const ready = useIntroReady();
  const play = ready || !!reduce;

  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const bgY = useTransform(scrollYProgress, [0, 1], ["0%", reduce ? "0%" : "22%"]);
  const bgScale = useTransform(scrollYProgress, [0, 1], [1, reduce ? 1 : 1.12]);
  const markY = useTransform(scrollYProgress, [0, 1], ["0%", reduce ? "0%" : "-28%"]);
  const fade = useTransform(scrollYProgress, [0, 0.55], [1, 0]);

  const fadeIn = (delay: number, y = 16) => ({
    initial: reduce ? false : { opacity: 0, y },
    animate: play ? { opacity: 1, y: 0 } : undefined,
    transition: { duration: 1.2, ease, delay },
  });

  return (
    <section ref={ref} className={s.hero} aria-labelledby="hero-title">
      {/* Atmosphere / media */}
      <motion.div className={s.bg} style={{ y: bgY, scale: bgScale }}>
        {video ? (
          <video className={s.media} src={video} poster={image.available ? image.src : undefined} autoPlay muted loop playsInline preload="metadata" aria-hidden />
        ) : image.available ? (
          <SmartImage item={image} priority sizes="100vw" imgClassName={s.media} quality={75} quiet />
        ) : (
          <LightField className={s.field} beams={7} />
        )}
      </motion.div>
      <div className={s.vignette} aria-hidden />

      {/* Cinematic letterbox that opens on load */}
      <motion.span
        className={`${s.bar} ${s.barTop}`}
        aria-hidden
        initial={reduce ? false : { scaleY: 1 }}
        animate={play ? { scaleY: 0 } : undefined}
        transition={{ duration: 1.6, ease: [0.76, 0, 0.24, 1], delay: 0.05 }}
      />
      <motion.span
        className={`${s.bar} ${s.barBottom}`}
        aria-hidden
        initial={reduce ? false : { scaleY: 1 }}
        animate={play ? { scaleY: 0 } : undefined}
        transition={{ duration: 1.6, ease: [0.76, 0, 0.24, 1], delay: 0.05 }}
      />

      <motion.div className={s.frame} style={{ opacity: fade }}>
        {/* Editorial label row */}
        <motion.div ref={labelsRef} className={`container ${s.labels}`} {...fadeIn(0.5, 0)}>
          <span>
            <b>Club SZN</b> — Social &amp; events community
          </span>
          <span className={s.hideSm}>Chennai, Tamil Nadu · 13.08° N 80.27° E</span>
          <LocalTime />
        </motion.div>

        <div ref={contentRef} className={`container ${s.content}`}>
          <div className={s.titleCol}>
            {feature && (
              <motion.div {...fadeIn(0.9)}>
                <Link href={`/memories/${feature.slug}`} className={s.now} data-cursor="Relive">
                  <span className={s.nowDot} aria-hidden />
                  <span className={s.nowLabel}>Now showing</span>
                  <span className={s.nowTitle}>{feature.title} — the memories</span>
                  <ArrowUpRight />
                </Link>
              </motion.div>
            )}
            <h1 id="hero-title" className={s.title} aria-label="It's your SZN.">
              <span className={s.tLine} aria-hidden>
                <motion.span
                  className={s.tCaps}
                  initial={reduce ? false : { y: "110%" }}
                  animate={play ? { y: 0 } : undefined}
                  transition={{ duration: 1.4, ease, delay: 0.55 }}
                >
                  It&apos;s your
                </motion.span>
              </span>
              <span className={s.tLine} aria-hidden>
                <motion.span
                  className={`${s.tSerif} metal`}
                  initial={reduce ? false : { y: "110%" }}
                  animate={play ? { y: 0 } : undefined}
                  transition={{ duration: 1.4, ease, delay: 0.68 }}
                >
                  SZN.
                </motion.span>
              </span>
            </h1>
          </div>

          <motion.div className={s.side} {...fadeIn(1.15)}>
            <p className={s.lede}>
              Parties, celebrations and gatherings for good people in {site.location.city}. Come for the night, stay for
              the community.
            </p>
            <div className={s.actions}>
              <Magnetic>
                <Link href="/events" className="btn btn--primary">
                  Explore Events <ArrowRight />
                </Link>
              </Magnetic>
              <Link href="/about" className={`link-arrow ${s.secondary}`}>
                Our community
              </Link>
            </div>
          </motion.div>
        </div>
      </motion.div>

      {/* Full-bleed wordmark */}
      <motion.div ref={markRef} className={s.mark} style={{ y: markY }} aria-hidden>
        <div className={s.markInner}>
          <FitText className={s.word} fallback="min(26vw, 34svh)" maxSize={capWordmark}>
            <Letters text="CLUB SZN" delay={0.35} play={play} />
          </FitText>
        </div>
      </motion.div>

      <motion.a href="#featured" className={s.scroll} aria-label="Scroll to featured events" {...fadeIn(1.4, 0)}>
        <svg viewBox="0 0 60 60" aria-hidden>
          <circle cx="30" cy="30" r="28" className={s.scrollTrack} />
          <motion.circle cx="30" cy="30" r="28" className={s.scrollFill} style={{ pathLength: scrollYProgress }} />
        </svg>
        <span className={s.scrollArrow} aria-hidden>
          ↓
        </span>
        <span className={s.scrollText}>Scroll</span>
      </motion.a>
    </section>
  );
}
