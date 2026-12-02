import type { DayPoint } from "../queries";

/** Clicks as bars, impressions as a line — last N days. Pure SVG, follows the Seller Hub tokens. */
export function AdChart({ points }: { points: DayPoint[] }) {
  const W = 640;
  const H = 180;
  const pad = { l: 8, r: 8, t: 14, b: 22 };
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const maxClicks = Math.max(1, ...points.map((p) => p.clicks));
  const maxImp = Math.max(1, ...points.map((p) => p.impressions));
  const step = iw / Math.max(1, points.length);
  const bw = Math.max(6, step * 0.5);
  const line = points
    .map((p, i) => `${(pad.l + step * i + step / 2).toFixed(1)},${(pad.t + ih - (p.impressions / maxImp) * ih).toFixed(1)}`)
    .join(" ");
  const empty = points.every((p) => !p.clicks && !p.impressions);

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-[180px] w-full" role="img" aria-label="Ad clicks and impressions by day">
        {[0.25, 0.5, 0.75, 1].map((g) => (
          <line key={g} x1={pad.l} x2={W - pad.r} y1={pad.t + ih * (1 - g)} y2={pad.t + ih * (1 - g)} stroke="var(--phoenix-border-color)" strokeDasharray="3 5" />
        ))}
        {points.map((p, i) => {
          const h = (p.clicks / maxClicks) * ih;
          return (
            <g key={p.day}>
              <rect
                x={pad.l + step * i + (step - bw) / 2}
                y={pad.t + ih - h}
                width={bw}
                height={Math.max(h, p.clicks ? 2 : 0)}
                rx={4}
                fill="rgba(var(--phoenix-primary-rgb), 0.85)"
              >
                <title>{`${p.day}: ${p.clicks} clicks · ${p.impressions} impressions · ₹${p.spend.toFixed(0)}`}</title>
              </rect>
              {(i % 2 === 0 || points.length <= 8) && (
                <text x={pad.l + step * i + step / 2} y={H - 6} textAnchor="middle" fontSize="10" fill="var(--phoenix-gray-600)">
                  {new Date(p.day).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                </text>
              )}
            </g>
          );
        })}
        <polyline points={line} fill="none" stroke="var(--phoenix-info)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      </svg>
      <div className="mt-2 flex items-center gap-4 text-[12px]">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm" style={{ background: "var(--phoenix-primary)" }} /> Clicks
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded" style={{ background: "var(--phoenix-info)" }} /> Impressions
        </span>
      </div>
      {empty && (
        <p className="ph-muted absolute inset-x-0 top-14 text-center text-[13px]">Your first clicks will draw this chart — launch an ad below.</p>
      )}
    </div>
  );
}
