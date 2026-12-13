"use client";

import { useStaticScroll } from "@/components/fx/useStaticScroll";

import Link from "next/link";
import { SmartImage } from "@/components/ui/Media";
import type { Resolved, ImageItem } from "@/lib/types";
import { motion, useInView, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { useEffect, useRef } from "react";
import { site } from "@/data/site";
import { ArrowRight, ArrowUpRight } from "@/components/ui/Icons";
import { LightField } from "@/components/fx/LightField";
import { FitText } from "@/components/fx/FitText";
import { LocalTime } from "@/components/fx/LocalTime";
import { Magnetic } from "@/components/ui/Magnetic";
import s from "./Hero.module.css";

interface Props {
  video: string | null;
  image: Resolved<ImageItem>;
  memory?: { title: string; slug: string };
}

function HeroVideo({ src, poster }: { src: string; poster?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const visible = useInView(ref);
  const reduce = useReducedMotion();
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    if (visible && !reduce) void video.play().catch(() => {});
    else video.pause();
  }, [visible, reduce, src]);
  return <video ref={ref} className={s.media} src={src} poster={poster} muted loop playsInline preload={poster ? "none" : "metadata"} aria-hidden />;
}

/** Splits a word into letters that rise one after another. */
function Letters({ text }: { text: string }) {
  return Array.from(text).map((ch, i) => (
    <span key={i} className={s.letterMask}>
      <span className={s.letter} style={{ animationDelay: `${i * 30}ms` }}>
        {ch === " " ? " " : ch}
      </span>
    </span>
  ));
}

export function Hero({ video, image, memory }: Props) {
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
    const overflow = Math.max(0, (ref.current?.offsetHeight ?? 0) - window.innerHeight);
    const free = top - labels.getBoundingClientRect().bottom - breath - overflow;
    const h = mark.offsetHeight;
    if (h <= 0) return fitted;
    return Math.max(48, fitted * ((h + free) / h));
  };
  const still = useStaticScroll();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const bgY = useTransform(scrollYProgress, [0, 1], ["0%", "22%"]);
  const bgScale = useTransform(scrollYProgress, [0, 1], [1, 1.12]);
  const markY = useTransform(scrollYProgress, [0, 1], ["0%", "-28%"]);
  const fade = useTransform(scrollYProgress, [0, 0.55], [1, 0]);

  return (
    <section ref={ref} className={s.hero} aria-labelledby="hero-title">
      {/* Atmosphere / media */}
      <motion.div className={s.bg} style={{ y: still ? 0 : bgY, scale: still ? 1 : bgScale }}>
        {video ? (
          <HeroVideo src={video} poster={image.available ? image.src : undefined} />
        ) : image.available ? (
          <SmartImage item={image} priority sizes="100vw" imgClassName={s.media} quality={75} quiet />
        ) : (
          <LightField className={s.field} beams={7} />
        )}
      </motion.div>
      <div className={s.vignette} aria-hidden />

      {/* Cinematic letterbox that opens on load */}
      <span className={`${s.bar} ${s.barTop}`} aria-hidden />
      <span className={`${s.bar} ${s.barBottom}`} aria-hidden />

      <motion.div className={s.frame} style={{ opacity: still ? 1 : fade }}>
        {/* Editorial label row */}
        <div ref={labelsRef} className={`container ${s.labels}`}>
          <span>
            <b>Club SZN</b> — Social &amp; events community
          </span>
          <span className={s.hideSm}>Chennai, Tamil Nadu · 13.08° N 80.27° E</span>
          <LocalTime />
        </div>

        <div ref={contentRef} className={`container ${s.content}`}>
          <div className={s.titleCol}>
            {memory && (
              <div>
                <Link href={`/memories/${memory.slug}`} className={s.now} data-cursor="Relive">
                  <span className={s.nowDot} aria-hidden />
                  <span className={s.nowLabel}>Now showing</span>
                  <span className={s.nowTitle}>{memory.title} — Memories</span>
                  <ArrowUpRight />
                </Link>
              </div>
            )}
            <h1 id="hero-title" className={s.title} aria-label="It's your SZN.">
              <span className={s.tLine} aria-hidden>
                <span className={s.tCaps}>It&apos;s your</span>
              </span>
              <span className={s.tLine} aria-hidden>
                <span className={`${s.tSerif} metal`}>SZN.</span>
              </span>
            </h1>
          </div>

          <div className={s.side}>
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
          </div>
        </div>
      </motion.div>

      {/* Full-bleed wordmark */}
      <motion.div ref={markRef} className={s.mark} style={{ y: still ? 0 : markY }} aria-hidden>
        <div className={s.markInner}>
          <FitText className={s.word} fallback="min(26vw, 34svh)" maxSize={capWordmark}>
            <Letters text="CLUB SZN" />
          </FitText>
        </div>
      </motion.div>

      <a href="#featured" className={s.scroll} aria-label="Scroll to featured events">
        <svg viewBox="0 0 60 60" aria-hidden>
          <circle cx="30" cy="30" r="28" className={s.scrollTrack} />
          <motion.circle cx="30" cy="30" r="28" className={s.scrollFill} style={{ pathLength: scrollYProgress }} />
        </svg>
        <span className={s.scrollArrow} aria-hidden>
          ↓
        </span>
        <span className={s.scrollText}>Scroll</span>
      </a>
    </section>
  );
}
