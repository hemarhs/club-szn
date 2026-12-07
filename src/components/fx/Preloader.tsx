"use client";

import { useEffect, useRef, useState } from "react";
import { INTRO_DONE } from "@/lib/intro";
import s from "./Preloader.module.css";

/**
 * First-visit opening sequence (once per browser session).
 * Visibility is decided by an inline script in <head> before paint,
 * so returning visitors never see a flash of it.
 */
export function Preloader() {
  const [count, setCount] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const html = document.documentElement;
    if (!html.classList.contains("intro-playing")) return;
    const start = performance.now();
    const DURATION = 1500;
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / DURATION);
      const eased = 1 - Math.pow(1 - t, 3);
      setCount(Math.round(eased * 100));
      if (t < 1) raf = requestAnimationFrame(tick);
      else {
        setLeaving(true);
        window.setTimeout(() => {
          try {
            sessionStorage.setItem("szn-intro", "1");
          } catch {}
          html.classList.remove("intro-playing");
          window.dispatchEvent(new Event(INTRO_DONE));
        }, 650);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div ref={root} className={`${s.pre} ${leaving ? s.leaving : ""}`} aria-hidden>
      <div className={s.panel} />
      <div className={s.panel2} />
      <div className={s.inner}>
        <div className={s.top}>
          <span>Club SZN</span>
          <span>Chennai, IN</span>
        </div>
        <div className={s.mark}>
          <span className={s.word}>SZN.</span>
        </div>
        <div className={s.bottom}>
          <span>It&apos;s social szn</span>
          <span className={s.count}>{String(count).padStart(3, "0")}</span>
        </div>
        <div className={s.bar}>
          <span style={{ transform: `scaleX(${count / 100})` }} />
        </div>
      </div>
    </div>
  );
}
