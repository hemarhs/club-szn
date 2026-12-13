"use client";

import Link from "next/link";
import { AnimatePresence, motion, useMotionValue, useSpring } from "framer-motion";
import { useRef, useState } from "react";
import { ArrowRight } from "@/components/ui/Icons";
import { SmartImage } from "@/components/ui/Media";
import type { Resolved, ImageItem } from "@/lib/types";
import s from "./Formats.module.css";

const FORMATS = [
  { id: "parties", first: "Parties", rest: "", desc: "Nights built around music, a good crowd and somewhere worth dressing up for.", accent: "violet" as const },
  { id: "festive", first: "Festive", rest: "celebrations", desc: "Seasonal moments celebrated together, like Diwali SZN.", accent: "gold" as const },
  { id: "social", first: "Social", rest: "gatherings", desc: "Easy-going meetups where the point is simply to be around good people.", accent: "violet" as const },
] as const;

/** Hover-reveal list of the kinds of experiences CLUB SZN hosts. */
export function Formats({ images }: { images: Record<(typeof FORMATS)[number]["id"], Resolved<ImageItem>> }) {
  const [hover, setHover] = useState<number | null>(null);
  const placed = useRef(false);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const sx = useSpring(x, { stiffness: 260, damping: 28 });
  const sy = useSpring(y, { stiffness: 260, damping: 28 });

  return (
    <div
      onPointerMove={(e) => {
        const nx = e.clientX + 24;
        const ny = e.clientY - 150;
        // First frame: place the preview under the cursor instead of flying in from the corner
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
      <ul className={s.list}>
        {FORMATS.map((f, i) => (
          <li key={f.first} className={s.row} onPointerEnter={(e) => e.pointerType === "mouse" && setHover(i)}>
            <Link href="/events" className={s.link}>
              <span className={s.num}>0{i + 1}</span>
              <span className={s.name}>
                {f.first} {f.rest && <em>{f.rest}</em>}
              </span>
              <span className={s.desc}>{f.desc}</span>
              <span className={s.arrow} aria-hidden>
                <ArrowRight />
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <AnimatePresence>
        {hover !== null && (
          <motion.div
            className={s.preview}
            style={{ x: sx, y: sy }}
            initial={{ opacity: 0, scale: 0.8, rotate: -6 }}
            animate={{ opacity: 1, scale: 1, rotate: -3 }}
            exit={{ opacity: 0, scale: 0.8 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            aria-hidden
          >
            <SmartImage key={hover} item={images[FORMATS[hover].id]} sizes="240px" quiet
              art={{ title: `${FORMATS[hover].first} ${FORMATS[hover].rest}`.trim(), accent: FORMATS[hover].accent, compact: true }} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
