"use client";

import { useSyncExternalStore } from "react";

// Match the server during hydration, then detach scroll-driven transforms
// for touch screens and anyone who prefers less motion.
const query = "(pointer: coarse), (prefers-reduced-motion: reduce)";

function subscribe(onChange: () => void) {
  const media = window.matchMedia(query);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

export function useStaticScroll() {
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);
}
