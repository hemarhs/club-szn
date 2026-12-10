import type { ReactNode } from "react";
import { Reveal } from "./Reveal";
import { LightField } from "@/components/fx/LightField";
import { LocalTime } from "@/components/fx/LocalTime";
import s from "./PageIntro.module.css";

interface Props {
  eyebrow: string;
  title: ReactNode;
  lede?: ReactNode;
  children?: ReactNode;
  id?: string;
  /** Index shown in the label rail, e.g. "02" */
  index?: string;
}

/** Shared cinematic opening for interior pages. */
export function PageIntro({ eyebrow, title, lede, children, id = "page-title", index }: Props) {
  return (
    <header className={s.intro}>
      <div className={s.field} aria-hidden>
        <LightField beams={4} intensity={0.55} interactive={false} />
      </div>
      <div className={`container ${s.rail}`}>
        <span>
          {index && <b>{index}</b>} {eyebrow}
        </span>
        <span className={s.railMid}>Club SZN · Chennai</span>
        <LocalTime />
      </div>
      <div className="container">
        <Reveal y={60}>
          <h1 id={id} className={s.title}>
            {title}
          </h1>
        </Reveal>
        {(lede || children) && (
          <div className={s.bottom}>
            {lede && (
              <Reveal className={s.ledeCol} delay={0.15}>
                <p className={s.lede}>{lede}</p>
              </Reveal>
            )}
            <Reveal className={s.aside} delay={0.25}>
              {children}
              <span className={s.scrollCue} aria-hidden>
                <span /> Scroll
              </span>
            </Reveal>
          </div>
        )}
      </div>
    </header>
  );
}
