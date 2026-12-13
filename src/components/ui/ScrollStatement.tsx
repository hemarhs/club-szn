"use client";

import { useStaticScroll } from "@/components/fx/useStaticScroll";

import { motion, useScroll, useTransform, type MotionValue } from "framer-motion";
import { useRef } from "react";

function Word({ word, range, progress, accent, still }: { word: string; range: [number, number]; progress: MotionValue<number>; accent?: boolean; still?: boolean }) {
  const opacity = useTransform(progress, range, [0.14, 1]);
  return (
    <motion.span
      style={{
        opacity: still ? 1 : opacity,
        color: accent ? "var(--lavender)" : undefined,
        fontFamily: accent ? "var(--font-serif)" : undefined,
        fontStyle: accent ? "italic" : undefined,
        textTransform: accent ? "none" : undefined,
        fontWeight: accent ? 400 : undefined,
        fontStretch: accent ? "100%" : undefined,
      }}
    >
      {word}{" "}
    </motion.span>
  );
}

/** A large statement whose words light up as you scroll through it. */
export function ScrollStatement({ text, accentWords = [], className }: { text: string; accentWords?: string[]; className?: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const still = useStaticScroll();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.85", "end 0.45"] });
  const words = text.split(" ");
  return (
    <p ref={ref} className={className} aria-label={text}>
      <span aria-hidden>
        {words.map((w, i) => (
          <Word
            key={i}
            word={w}
            progress={scrollYProgress}
            range={[i / words.length, (i + 1) / words.length]}
            accent={accentWords.includes(w.replace(/[.,]/g, ""))}
            still={still}
          />
        ))}
      </span>
    </p>
  );
}
