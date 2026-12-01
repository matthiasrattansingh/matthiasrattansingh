"use client";

import type { PricePoint } from "@/types";

/** Dependency-free SVG line chart of the Yes price (0–100c). */
export default function PriceChart({ points, height = 180 }: { points: PricePoint[]; height?: number }) {
  if (points.length < 2) {
    return (
      <div className="grid h-40 place-items-center rounded-xl bg-black/[0.02] text-sm text-ink-600">
        Price history starts with the first trade.
      </div>
    );
  }
  const W = 600;
  const H = height;
  const pad = { l: 34, r: 10, t: 10, b: 22 };
  const t0 = new Date(points[0].t).getTime();
  const t1 = new Date(points[points.length - 1].t).getTime();
  const span = Math.max(1, t1 - t0);
  const x = (t: string) => pad.l + ((new Date(t).getTime() - t0) / span) * (W - pad.l - pad.r);
  const y = (p: number) => pad.t + (1 - p / 100) * (H - pad.t - pad.b);
  const d = points.map((pt, i) => `${i ? "L" : "M"}${x(pt.t).toFixed(1)},${y(pt.p).toFixed(1)}`).join(" ");
  const area = `${d} L${x(points[points.length - 1].t).toFixed(1)},${y(0)} L${x(points[0].t).toFixed(1)},${y(0)} Z`;
  const last = points[points.length - 1];
  const short = span < 2 * 86400_000;
  const fmt = (t: number) =>
    short
      ? new Date(t).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
      : new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Yes price history">
      {[0, 25, 50, 75, 100].map((g) => (
        <g key={g}>
          <line x1={pad.l} x2={W - pad.r} y1={y(g)} y2={y(g)} stroke="#0001" strokeDasharray={g === 50 ? "4 4" : undefined} />
          <text x={pad.l - 6} y={y(g) + 4} fontSize="10" textAnchor="end" fill="#8693a0">
            {g}%
          </text>
        </g>
      ))}
      <path d={area} fill="#0f9d8f14" />
      <path d={d} fill="none" stroke="#0b8074" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(last.t)} cy={y(last.p)} r="4.5" fill="#0b8074" stroke="white" strokeWidth="2" />
      <text x={pad.l} y={H - 6} fontSize="10" fill="#8693a0">
        {fmt(t0)}
      </text>
      <text x={W - pad.r} y={H - 6} fontSize="10" textAnchor="end" fill="#8693a0">
        {fmt(t1)}
      </text>
    </svg>
  );
}
