import s from "./admin.module.css";

/** Ranked horizontal bars, every value labelled (no hover needed, no colour-only meaning). */
export function BarList({ rows, format = (n: number) => n.toLocaleString("en-IN") }: { rows: { label: string; value: number }[]; format?: (n: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className={s.bars} role="list">
      {rows.map((r) => (
        <div key={r.label} className={s.barRow} role="listitem" title={`${r.label}: ${format(r.value)}`}>
          <span>{r.label}</span>
          <span className={s.barTrack}>
            <span className={s.barFill} style={{ width: `${(r.value / max) * 100}%`, display: "block" }} />
          </span>
          <span className={s.barValue}>{format(r.value)}</span>
        </div>
      ))}
    </div>
  );
}
