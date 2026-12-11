import { site } from "@/data/site";
import { Instagram } from "@/components/ui/Icons";
import s from "./EmptyState.module.css";

interface Props {
  title: string;
  body: string;
  /** Developer hint shown as a placeholder note */
  action?: React.ReactNode;
  hint?: React.ReactNode;
  showInstagram?: boolean;
}

/** A considered empty state: never a blank box, always a next step. */
export function EmptyState({ title, body, hint, action, showInstagram = true }: Props) {
  return (
    <div className={s.empty}>
      <span className={s.beam} aria-hidden />
      <span className={s.mark} aria-hidden>
        SZN.
      </span>
      <div className={s.body}>
        <p className={s.title}>{title}</p>
        <p className={s.text}>{body}</p>
        {showInstagram && (
          <a href={site.social.instagram.url} target="_blank" rel="noopener noreferrer" className="btn btn--ghost btn--sm">
            <Instagram /> {site.social.instagram.handle}
          </a>
        )}
        {action}
        {hint && <p className="placeholder-note">{hint}</p>}
      </div>
    </div>
  );
}
