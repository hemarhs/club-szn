"use client";

import { useEffect, useRef, useState } from "react";
import s from "./Cursor.module.css";

/**
 * A quiet custom cursor for mouse users: a dot plus a trailing ring.
 * Elements can set data-cursor="View" (or "Drag", "Open") to show a label.
 * Disabled on touch devices and for reduced motion.
 */
export function Cursor() {
  const dot = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const [label, setLabel] = useState<string | null>(null);
  const [hover, setHover] = useState(false);
  const [on, setOn] = useState(false);

  useEffect(() => {
    const fine = window.matchMedia("(pointer: fine)").matches;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!fine || reduce) return;
    setOn(true);
    document.documentElement.classList.add("has-cursor");

    let x = -100,
      y = -100,
      rx = -100,
      ry = -100,
      raf = 0,
      visible = false;

    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      x = e.clientX;
      y = e.clientY;
      if (!visible) {
        visible = true;
        rx = x;
        ry = y;
        dot.current?.classList.add(s.visible);
        ring.current?.classList.add(s.visible);
      }
      const t = e.target as HTMLElement | null;
      const labelled = t?.closest<HTMLElement>("[data-cursor]");
      setLabel(labelled?.dataset.cursor ?? null);
      setHover(!!t?.closest("a, button, [role='button'], label, summary"));
    };
    const leave = () => {
      visible = false;
      dot.current?.classList.remove(s.visible);
      ring.current?.classList.remove(s.visible);
    };
    const loop = () => {
      rx += (x - rx) * 0.16;
      ry += (y - ry) * 0.16;
      if (dot.current) dot.current.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      if (ring.current) ring.current.style.transform = `translate3d(${rx}px, ${ry}px, 0)`;
      raf = requestAnimationFrame(loop);
    };
    window.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("pointerleave", leave);
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", move);
      document.removeEventListener("pointerleave", leave);
      document.documentElement.classList.remove("has-cursor");
    };
  }, []);

  if (!on) return null;
  return (
    <>
      <div ref={ring} className={`${s.ring} ${hover ? s.hover : ""} ${label ? s.labelled : ""}`} aria-hidden>
        <span className={s.label}>{label}</span>
      </div>
      <div ref={dot} className={`${s.dot} ${label ? s.hideDot : ""}`} aria-hidden />
    </>
  );
}
