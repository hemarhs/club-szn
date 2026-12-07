import { EventArt } from "@/components/ui/Media";
import s from "./CardFan.module.css";

/** Three fanned cards that spread on hover — decorative. */
export function CardFan() {
  return (
    <div className={s.fan} aria-hidden>
      <div className={`${s.card} ${s.c1}`}>
        <EventArt title="Diwali SZN" accent="gold" compact />
      </div>
      <div className={`${s.card} ${s.c3}`}>
        <EventArt title="Next SZN" accent="violet" compact />
      </div>
      <div className={`${s.card} ${s.c2}`}>
        <div className={s.you}>
          <small>Club SZN</small>
          you.
        </div>
      </div>
    </div>
  );
}
