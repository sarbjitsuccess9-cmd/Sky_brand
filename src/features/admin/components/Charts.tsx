import { formatCompact } from "@/lib/format";

/* Hand-drawn SVG charts (server components, no chart library). Every mark is placed with one scale. */

function niceMax(v: number) {
  if (v <= 0) return 1;
  const pow = 10 ** Math.floor(Math.log10(v));
  const n = v / pow;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return step * pow;
}

/** Area + line chart with bars for a second series (e.g. GMV line over order-count bars). */
export function AreaBarChart({
  points,
  line,
  bars,
  lineLabel,
  barLabel,
  formatLine = (v) => `₹${formatCompact(v)}`,
}: {
  points: { label: string; line: number; bar: number }[];
  line?: boolean;
  bars?: boolean;
  lineLabel: string;
  barLabel: string;
  formatLine?: (v: number) => string;
}) {
  const W = 720;
  const H = 220;
  const pad = { l: 48, r: 12, t: 14, b: 26 };
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const maxLine = niceMax(Math.max(...points.map((p) => p.line), 0));
  const maxBar = niceMax(Math.max(...points.map((p) => p.bar), 0));
  const step = iw / Math.max(1, points.length);
  const x = (i: number) => pad.l + step * i + step / 2;
  const yL = (v: number) => pad.t + ih - (v / maxLine) * ih;
  const yB = (v: number) => pad.t + ih - (v / maxBar) * ih;
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${yL(p.line).toFixed(1)}`).join(" ");
  const area = `${path} L${x(points.length - 1).toFixed(1)},${pad.t + ih} L${x(0).toFixed(1)},${pad.t + ih} Z`;
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const last = points[points.length - 1];
  const labelEvery = Math.ceil(points.length / 6);
  return (
    <div>
      <div className="mb-2 flex items-center gap-4 text-[12px] text-muted">
        {line !== false && (
          <span className="flex items-center gap-1.5">
            <i className="h-0.5 w-4 rounded bg-brand" /> {lineLabel}
          </span>
        )}
        {bars !== false && (
          <span className="flex items-center gap-1.5">
            <i className="size-2.5 rounded-sm bg-brand-200" /> {barLabel}
          </span>
        )}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`${lineLabel} and ${barLabel}`}>
        <defs>
          <linearGradient id="admin-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1463ff" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#1463ff" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={pad.t + ih - t * ih} y2={pad.t + ih - t * ih} stroke="#e3e8f1" strokeDasharray={t === 0 ? undefined : "3 4"} />
            <text x={pad.l - 8} y={pad.t + ih - t * ih + 4} textAnchor="end" fontSize="10" fill="#8e96a8">
              {formatLine(maxLine * t)}
            </text>
          </g>
        ))}
        {bars !== false &&
          points.map((p, i) => (
            <rect key={i} x={x(i) - Math.min(9, step * 0.32)} y={yB(p.bar)} width={Math.min(18, step * 0.64)} height={pad.t + ih - yB(p.bar)} rx="3" fill="#b9d1ff">
              <title>{`${p.label}: ${p.bar} ${barLabel.toLowerCase()}`}</title>
            </rect>
          ))}
        {line !== false && (
          <>
            <path d={area} fill="url(#admin-area)" />
            <path d={path} fill="none" stroke="#1463ff" strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" />
            {last && (
              <>
                <circle cx={x(points.length - 1)} cy={yL(last.line)} r="8" fill="#1463ff" opacity="0.15" />
                <circle cx={x(points.length - 1)} cy={yL(last.line)} r="3.5" fill="#1463ff" />
              </>
            )}
          </>
        )}
        {points.map((p, i) =>
          i % labelEvery === 0 || i === points.length - 1 ? (
            <text key={i} x={x(i)} y={H - 8} textAnchor="middle" fontSize="10" fill="#8e96a8">
              {p.label}
            </text>
          ) : null,
        )}
      </svg>
    </div>
  );
}

/** Stacked weekly bars (two series). */
export function StackedBars({ points, aLabel, bLabel }: { points: { label: string; a: number; b: number }[]; aLabel: string; bLabel: string }) {
  const W = 440;
  const H = 210;
  const pad = { l: 26, r: 6, t: 12, b: 24 };
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const max = niceMax(Math.max(...points.map((p) => p.a + p.b), 1));
  const step = iw / points.length;
  const bw = Math.min(30, step * 0.6);
  const y = (v: number) => (v / max) * ih;
  const ticks = [0, 0.5, 1];
  return (
    <div>
      <div className="mb-2 flex items-center gap-4 text-[12px] text-muted">
        <span className="flex items-center gap-1.5">
          <i className="size-2.5 rounded-sm bg-brand" /> {aLabel}
        </span>
        <span className="flex items-center gap-1.5">
          <i className="size-2.5 rounded-sm bg-glow" /> {bLabel}
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`${aLabel} and ${bLabel} per week`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={pad.t + ih - t * ih} y2={pad.t + ih - t * ih} stroke="#e3e8f1" strokeDasharray={t ? "3 4" : undefined} />
            <text x={pad.l - 6} y={pad.t + ih - t * ih + 4} textAnchor="end" fontSize="10" fill="#8e96a8">
              {Math.round(max * t)}
            </text>
          </g>
        ))}
        {points.map((p, i) => {
          const cx = pad.l + step * i + step / 2;
          const ha = y(p.a);
          const hb = y(p.b);
          return (
            <g key={i}>
              <title>{`Week of ${p.label}: ${p.a} ${aLabel.toLowerCase()}, ${p.b} ${bLabel.toLowerCase()}`}</title>
              {p.a > 0 && <rect x={cx - bw / 2} y={pad.t + ih - ha} width={bw} height={ha} rx="3" fill="#1463ff" />}
              {p.b > 0 && <rect x={cx - bw / 2} y={pad.t + ih - ha - hb} width={bw} height={hb} rx="3" fill="#22d3ee" />}
              {i % 3 === 0 && (
                <text x={cx} y={H - 7} textAnchor="middle" fontSize="10" fill="#8e96a8">
                  {p.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
