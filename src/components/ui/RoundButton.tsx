import type { ReactNode } from "react";
import s from "./RoundButton.module.css";

/**
 * A circular call-to-action with a slowly rotating caption ring.
 * Render inside a link or button.
 */
export function RoundBadge({ text, icon, size = 150, id }: { text: string; icon: ReactNode; size?: number; id: string }) {
  return (
    <span className={s.badge} style={{ ["--size" as string]: `${size}px` }}>
      <svg viewBox="0 0 100 100" className={s.ring} aria-hidden>
        <defs>
          <path id={id} d="M50,50 m-40,0 a40,40 0 1,1 80,0 a40,40 0 1,1 -80,0" />
        </defs>
        <text>
          <textPath href={`#${id}`} textLength="248" lengthAdjust="spacing">
            {text}
          </textPath>
        </text>
      </svg>
      <span className={s.core}>{icon}</span>
    </span>
  );
}
