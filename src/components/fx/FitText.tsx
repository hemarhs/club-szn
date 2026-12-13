"use client";

import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";

/**
 * Sets its font-size so a single line of text spans exactly the width of
 * its container. Used for full-bleed wordmark typography.
 */
export function FitText({
  children,
  className,
  style,
  fallback = "20vw",
  as = "span",
  maxSize,
}: {
  children: React.ReactNode;
  className?: string;
  style?: CSSProperties;
  /** Font-size used for the server render, before measuring */
  fallback?: string;
  as?: "span" | "p" | "div";
  /**
   * Optional cap. Called with the width-fitted size already applied, returns
   * the largest font-size (px) allowed — e.g. so the line also fits the
   * height that is left on screen.
   */
  maxSize?: (fitted: number) => number;
}) {
  const maxRef = useRef(maxSize);
  maxRef.current = maxSize;
  const ref = useRef<HTMLElement>(null);
  const [size, setSize] = useState<string>(fallback);

  useLayoutEffect(() => {
    const el = ref.current;
    const parent = el?.parentElement;
    if (!el || !parent) return;
    let lastWidth = 0;
    const fit = () => {
      const parentStyle = getComputedStyle(parent);
      const avail = parent.clientWidth - parseFloat(parentStyle.paddingLeft) - parseFloat(parentStyle.paddingRight);
      lastWidth = parent.clientWidth;
      el.style.fontSize = "100px";
      const natural = el.scrollWidth;
      if (natural <= 0) return;
      let px = (avail / natural) * 100;
      el.style.fontSize = `${px}px`;
      if (maxRef.current) {
        const cap = maxRef.current(px);
        if (Number.isFinite(cap) && cap > 0 && cap < px) {
          px = cap;
          el.style.fontSize = `${px}px`;
        }
      }
      const next = `${px}px`;
      setSize(next);
    };
    fit();
    document.fonts?.ready.then(fit);
    // Changing the font size changes height too. Only refit when width changes.
    const ro = new ResizeObserver(() => {
      if (parent.clientWidth !== lastWidth) fit();
    });
    ro.observe(parent);
    // A height cap depends on the viewport height too, not just the width
    const onResize = () => maxRef.current && fit();
    window.addEventListener("resize", onResize);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", onResize);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const Tag = as as "span";
  return (
    <Tag
      ref={ref as React.Ref<HTMLSpanElement>}
      className={className}
      style={{ display: "inline-block", whiteSpace: "nowrap", lineHeight: 0.8, fontSize: size, ...style }}
    >
      {children}
    </Tag>
  );
}
