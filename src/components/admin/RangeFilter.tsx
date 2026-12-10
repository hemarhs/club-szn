import Link from "next/link";
import type { Range } from "@/server/analytics";
import s from "./admin.module.css";

const PRESETS: [string, string][] = [
  ["today", "Today"],
  ["7d", "Last 7 days"],
  ["30d", "Last 30 days"],
  ["month", "This month"],
];

/** Date range filter: presets first, custom range after. Works without JavaScript (GET form). */
export function RangeFilter({ base, range }: { base: string; range: Range }) {
  return (
    <div className={s.filters} style={{ alignItems: "center" }}>
      <div className={s.seg} role="group" aria-label="Date range">
        {PRESETS.map(([k, l]) => (
          <Link key={k} href={`${base}?range=${k}`} aria-current={range.key === k ? "true" : undefined}>
            {l}
          </Link>
        ))}
      </div>
      <form action={base} method="get" style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
        <input type="hidden" name="range" value="custom" />
        <input className={s.input} style={{ width: 150, minHeight: 34 }} type="date" name="from" defaultValue={range.fromDate} aria-label="From" />
        <span className={s.faint}>to</span>
        <input className={s.input} style={{ width: 150, minHeight: 34 }} type="date" name="to" defaultValue={range.toDate} aria-label="To" />
        <button className={`${s.btn} ${s.sm}`} type="submit" aria-current={range.key === "custom" ? "true" : undefined}>
          Apply
        </button>
      </form>
    </div>
  );
}
