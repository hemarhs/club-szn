"use client";

import { useId, useRef, useState } from "react";
import s from "./admin.module.css";

type Point = { day: string; value: number };
type Fmt = "inr" | "count";

const fmt = (v: number, f: Fmt) =>
  f === "inr"
    ? new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(v / 100)
    : v.toLocaleString("en-IN");
const fmtAxis = (v: number, f: Fmt) => {
  const n = f === "inr" ? v / 100 : v;
  const pre = f === "inr" ? "₹" : "";
  if (n >= 1e5) return `${pre}${(n / 1e5).toFixed(n >= 1e6 ? 0 : 1)}L`;
  if (n >= 1e3) return `${pre}${(n / 1e3).toFixed(n >= 1e4 ? 0 : 1)}K`;
  return `${pre}${Math.round(n)}`;
};
const dayLabel = (d: string, long = false) =>
  new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", ...(long ? { weekday: "short" } : {}), timeZone: "UTC" }).format(
    new Date(`${d}T00:00:00Z`),
  );

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

/**
 * Single-series time chart (area for money, bars for counts).
 * One hue, recessive grid, crosshair + tooltip, and a table view.
 */
export function TimeChart({ points, kind, format, title }: { points: Point[]; kind: "area" | "bars"; format: Fmt; title: string }) {
  const W = 640;
  const H = 220;
  const pad = { l: 44, r: 8, t: 12, b: 26 };
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const max = niceMax(Math.max(0, ...points.map((p) => p.value)));
  const n = Math.max(points.length, 1);
  const step = iw / n;
  const x = (i: number) => pad.l + step * i + step / 2;
  const y = (v: number) => pad.t + ih - (v / max) * ih;
  const [hover, setHover] = useState<number | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const gid = useId().replace(/:/g, "");
  const total = points.reduce((a, p) => a + p.value, 0);

  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join("");
  const area = points.length ? `${line}L${x(points.length - 1)},${pad.t + ih}L${x(0)},${pad.t + ih}Z` : "";
  const ticks = [0, 0.5, 1].map((t) => t * max);
  const labelEvery = Math.max(1, Math.ceil(points.length / 6));
  const bw = Math.max(2, Math.min(18, step - 2));

  function move(e: React.PointerEvent<SVGSVGElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const i = Math.round((px - pad.l - step / 2) / step);
    setHover(Math.min(points.length - 1, Math.max(0, i)));
  }

  const hp = hover !== null ? points[hover] : null;

  return (
    <div className={s.chart} ref={wrap}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`${title}: ${fmt(total, format)} total over ${points.length} days`}
        onPointerMove={move}
        onPointerLeave={() => setHover(null)}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") setHover((h) => Math.min(points.length - 1, (h ?? -1) + 1));
          if (e.key === "ArrowLeft") setHover((h) => Math.max(0, (h ?? points.length) - 1));
        }}
        onBlur={() => setHover(null)}
      >
        <defs>
          <linearGradient id={`g${gid}`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#a98bff" stopOpacity="0.28" />
            <stop offset="1" stopColor="#a98bff" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="rgba(241,238,233,0.07)" strokeDasharray={t ? "2 4" : undefined} />
            <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" fontSize="10.5" fill="rgba(236,233,242,0.42)">
              {fmtAxis(t, format)}
            </text>
          </g>
        ))}
        {points.map((p, i) =>
          i % labelEvery === 0 || i === points.length - 1 ? (
            <text key={p.day} x={x(i)} y={H - 6} textAnchor="middle" fontSize="10.5" fill="rgba(236,233,242,0.42)">
              {dayLabel(p.day)}
            </text>
          ) : null,
        )}
        {kind === "area" ? (
          <>
            <path d={area} fill={`url(#g${gid})`} />
            <path d={line} fill="none" stroke="#a98bff" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          </>
        ) : (
          points.map((p, i) => {
            const h = Math.max(p.value ? 2 : 0, pad.t + ih - y(p.value));
            const top = pad.t + ih - h;
            const r = Math.min(4, bw / 2, h);
            return (
              <path
                key={p.day}
                d={`M${x(i) - bw / 2},${pad.t + ih}V${top + r}Q${x(i) - bw / 2},${top} ${x(i) - bw / 2 + r},${top}H${x(i) + bw / 2 - r}Q${x(i) + bw / 2},${top} ${x(i) + bw / 2},${top + r}V${pad.t + ih}Z`}
                fill={hover === i ? "#cbbaf7" : "#a98bff"}
              />
            );
          })
        )}
        {hp && hover !== null && (
          <g pointerEvents="none">
            <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={pad.t + ih} stroke="rgba(236,233,242,0.3)" />
            {kind === "area" && <circle cx={x(hover)} cy={y(hp.value)} r="4.5" fill="#a98bff" stroke="#121118" strokeWidth="2" />}
          </g>
        )}
        <rect x={pad.l} y={pad.t} width={iw} height={ih} fill="transparent" />
      </svg>
      {hp && hover !== null && (
        <div className={s.chartTip} style={{ left: `${(x(hover) / W) * 100}%`, top: `${(y(hp.value) / H) * 100}%` }}>
          <b>{fmt(hp.value, format)}</b>
          <span>{dayLabel(hp.day, true)}</span>
        </div>
      )}
      <details className={s.chartTable}>
        <summary>View as table</summary>
        <table className={s.table}>
          <thead>
            <tr>
              <th>Day</th>
              <th className={s.num}>{title}</th>
            </tr>
          </thead>
          <tbody>
            {points
              .filter((p) => p.value)
              .map((p) => (
                <tr key={p.day}>
                  <td>{dayLabel(p.day, true)}</td>
                  <td className={s.num}>{fmt(p.value, format)}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
