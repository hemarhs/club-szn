"use client";

import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { useRef } from "react";
import s from "./CityBand.module.css";

/** Two rows of oversized type that slide in opposite directions as you scroll. */
export function CityBand({ a, b }: { a: string; b: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const x1 = useTransform(scrollYProgress, [0, 1], reduce ? ["-10%", "-10%"] : ["0%", "-32%"]);
  const x2 = useTransform(scrollYProgress, [0, 1], reduce ? ["-20%", "-20%"] : ["-36%", "-4%"]);
  const row = (t: string) => Array.from({ length: 4 }, () => t);
  return (
    <div ref={ref} className={s.band} role="img" aria-label={`${a} ${b}`}>
      <motion.div className={s.row} style={{ x: x1 }} aria-hidden>
        {row(a).map((t, i) => (
          <span key={i} className={i % 2 ? s.outline : s.solid}>
            {t}
            <i>✦</i>
          </span>
        ))}
      </motion.div>
      <motion.div className={`${s.row} ${s.row2}`} style={{ x: x2 }} aria-hidden>
        {row(b).map((t, i) => (
          <span key={i} className={i % 2 ? s.serif : s.outline}>
            {t}
            <i>✦</i>
          </span>
        ))}
      </motion.div>
    </div>
  );
}
