"use client";

import Lenis from "lenis";
import { useEffect } from "react";

/** Inertial smooth scrolling on desktop. Off for reduced motion; touch keeps native scrolling. */
export function SmoothScroll() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Automated screenshot/test runs can opt out of inertial scrolling
    if ((window as unknown as { __SZN_NO_SMOOTH?: boolean }).__SZN_NO_SMOOTH) return;
    const lenis = new Lenis({
      duration: 1.15,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      anchors: { offset: -90 },
      autoRaf: true,
    });
    (window as unknown as { __lenis?: Lenis }).__lenis = lenis;
    return () => {
      lenis.destroy();
      delete (window as unknown as { __lenis?: Lenis }).__lenis;
    };
  }, []);
  return null;
}
