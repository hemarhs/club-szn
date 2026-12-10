import Link from "next/link";
import { tone } from "@/lib/status";
import { IEmpty } from "./icons";
import s from "./admin.module.css";

export { s as ui };

export function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <header className={s.pageHead}>
      <div>
        {eyebrow && <span className={s.eyebrow}>{eyebrow}</span>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {actions && <div className={s.headActions}>{actions}</div>}
    </header>
  );
}

export function Pill({ status, label }: { status: string; label?: string }) {
  return (
    <span className={s.pill} data-tone={tone(status)}>
      {label ?? status.replace(/_/g, " ")}
    </span>
  );
}

export function Panel({
  title,
  meta,
  actions,
  children,
  flush,
  className,
}: {
  title?: React.ReactNode;
  meta?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  flush?: boolean;
  className?: string;
}) {
  return (
    <section className={cx(s.panel, className)}>
      {(title || actions) && (
        <div className={s.panelHead}>
          <div>
            {title && <h2>{title}</h2>}
            {meta && <small>{meta}</small>}
          </div>
          {actions}
        </div>
      )}
      {flush ? children : <div className={s.panelBody}>{children}</div>}
    </section>
  );
}

export function Empty({ title, body, action }: { title: string; body?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className={s.empty}>
      <span className={s.emptyMark}>
        <IEmpty width={20} height={20} />
      </span>
      <h3>{title}</h3>
      {body && <p>{body}</p>}
      {action}
    </div>
  );
}

export function Stat({
  label,
  value,
  hint,
  href,
  hero,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  href?: string;
  hero?: boolean;
}) {
  const inner = (
    <>
      <span className={s.statLabel}>{label}</span>
      <span className={s.statValue}>{value}</span>
      {hint && <span className={s.statHint}>{hint}</span>}
    </>
  );
  return href ? (
    <Link href={href} className={cx(s.stat, hero && s.statHero)}>
      {inner}
    </Link>
  ) : (
    <div className={cx(s.stat, hero && s.statHero)}>{inner}</div>
  );
}

/** Builds a URL for the current list page with some params replaced. */
export function withParams(base: string, current: Record<string, string | undefined>, changes: Record<string, string | number | undefined | null>) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...current, ...changes })) {
    if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
  }
  const q = p.toString();
  return q ? `${base}?${q}` : base;
}

export function Pager({
  base,
  params,
  page,
  pageSize,
  total,
}: {
  base: string;
  params: Record<string, string | undefined>;
  page: number;
  pageSize: number;
  total: number;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <nav className={s.pager} aria-label="Pagination">
      <span>
        {from}–{to} of {total.toLocaleString("en-IN")}
      </span>
      <span style={{ display: "flex", gap: 6 }}>
        {page > 1 ? (
          <Link className={cx(s.btn, s.sm)} href={withParams(base, params, { page: page - 1 })}>
            Previous
          </Link>
        ) : (
          <span className={cx(s.btn, s.sm)} aria-disabled="true">
            Previous
          </span>
        )}
        {page < pages ? (
          <Link className={cx(s.btn, s.sm)} href={withParams(base, params, { page: page + 1 })}>
            Next
          </Link>
        ) : (
          <span className={cx(s.btn, s.sm)} aria-disabled="true">
            Next
          </span>
        )}
      </span>
    </nav>
  );
}

export function Field({
  label,
  help,
  children,
  span2,
}: {
  label: string;
  help?: React.ReactNode;
  children: React.ReactNode;
  span2?: boolean;
}) {
  return (
    <label className={cx(s.field, span2 && s.span2)}>
      <span className={s.label}>{label}</span>
      {children}
      {help && <span className={s.help}>{help}</span>}
    </label>
  );
}

export function Notice({ tone, title, children }: { tone?: "ok" | "warn" | "bad"; title?: string; children: React.ReactNode }) {
  return (
    <div className={s.notice} data-tone={tone}>
      {title && <b>{title}</b>}
      <div>{children}</div>
    </div>
  );
}
