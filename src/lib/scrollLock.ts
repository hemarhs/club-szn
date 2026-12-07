/**
 * Locks page scroll (for the menu overlay and the lightbox) in a way that
 * also pauses the smooth-scroll engine. Returns an unlock function.
 */
type LenisLike = { stop(): void; start(): void };

export function lockScroll(): () => void {
  const w = window as unknown as { __lenis?: LenisLike };
  const root = document.documentElement;
  const prev = root.style.overflow;
  w.__lenis?.stop();
  root.style.overflow = "hidden";
  return () => {
    root.style.overflow = prev;
    w.__lenis?.start();
  };
}
