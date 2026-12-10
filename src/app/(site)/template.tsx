"use client";

import s from "./template.module.css";

/**
 * Route transition: a dark curtain lifts off each new page while the
 * content settles in. Pure CSS, so it still works before JS hydrates.
 */
export default function Template({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div className={s.curtain} aria-hidden>
        <span />
      </div>
      <div className={s.page}>{children}</div>
    </>
  );
}
