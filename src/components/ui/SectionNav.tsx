"use client";

import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import s from "./SectionNav.module.css";

/** Sticky in-page navigation with an indicator that follows the section in view. */
export function SectionNav({ items, label }: { items: { id: string; label: string; count?: number }[]; label: string }) {
  const [active, setActive] = useState(items[0]?.id);

  useEffect(() => {
    const els = items.map((i) => document.getElementById(i.id)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver(
      (entries) => {
        const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (vis[0]) setActive(vis[0].target.id);
      },
      { rootMargin: "-35% 0px -55% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [items]);

  return (
    <nav className={s.nav} aria-label={label}>
      <div className={s.pill}>
        {items.map((i) => (
          <a key={i.id} href={`#${i.id}`} className={i.id === active ? s.on : undefined} aria-current={i.id === active ? "true" : undefined}>
            {i.id === active && <motion.span layoutId={`secnav-${label}`} className={s.ind} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }} />}
            <span className={s.lbl}>
              {i.label}
              {typeof i.count === "number" && <sup>{i.count}</sup>}
            </span>
          </a>
        ))}
      </div>
    </nav>
  );
}
