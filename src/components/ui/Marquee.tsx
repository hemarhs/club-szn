import { Fragment } from "react";
import { Spark } from "./Icons";
import s from "./Marquee.module.css";

export function Marquee({ items }: { items: string[] }) {
  const group = (hidden?: boolean) => (
    <div className={s.group} aria-hidden={hidden}>
      {items.map((t, i) => (
        <Fragment key={i}>
          <span className={s.item}>{t}</span>
          <Spark className={s.star} />
        </Fragment>
      ))}
    </div>
  );
  return (
    <div className={s.marquee}>
      <p className="sr-only">{items.join(", ")}</p>
      <div className={s.track} aria-hidden>
        {group(true)}
        {group(true)}
      </div>
    </div>
  );
}
