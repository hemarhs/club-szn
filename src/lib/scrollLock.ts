/** Keep the background still while the menu or lightbox is open. */
export function lockScroll(): () => void {
  const root = document.documentElement;
  const prev = root.style.overflow;
  root.style.overflow = "hidden";
  return () => {
    root.style.overflow = prev;
  };
}
