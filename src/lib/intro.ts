"use client";

import { useEffect, useState } from "react";

/** Event fired by the preloader when the opening sequence has finished. */
export const INTRO_DONE = "szn:intro-done";

/** True once the first-visit preloader is out of the way (immediately on later visits). */
export function useIntroReady() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!document.documentElement.classList.contains("intro-playing")) {
      setReady(true);
      return;
    }
    const on = () => setReady(true);
    window.addEventListener(INTRO_DONE, on, { once: true });
    return () => window.removeEventListener(INTRO_DONE, on);
  }, []);
  return ready;
}
