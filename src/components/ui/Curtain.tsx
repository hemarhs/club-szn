"use client";

import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { useRef, type ReactNode } from "react";

/**
 * Section transition: the block grows from an inset, rounded card to full
 * bleed as it scrolls into view.
 */
export function Curtain({ children, className, id, ...aria }: { children: ReactNode; className?: string; id?: string; "aria-labelledby"?: string; "aria-label"?: string }) {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "start 0.25"] });
  const scale = useTransform(scrollYProgress, [0, 1], [reduce ? 1 : 0.9, 1]);
  const radius = useTransform(scrollYProgress, [0, 1], [reduce ? 0 : 48, 0]);
  return (
    <motion.section ref={ref} id={id} className={className} style={{ scale, borderRadius: radius, transformOrigin: "50% 0%" }} {...aria}>
      {children}
    </motion.section>
  );
}
