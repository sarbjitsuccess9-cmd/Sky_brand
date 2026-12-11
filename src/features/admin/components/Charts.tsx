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

/* ── CS (Users & insights) additions ───────────────────────────────────────────────────────── */
export const SERIES_COLORS = ["#1463ff", "#7c5cff", "#12b76a", "#ffb020", "#22d3ee", "#e5484d"];

/** Several lines on one scale (e.g. signups per user type). Legend on top; hover titles on the dots. */
export function LineSeriesChart({ labels, series, format = (v) => String(Math.round(v)) }: { labels: string[]; series: { name: string; values: number[]; color?: string }[]; format?: (v: number) => string }) {
  const W = 720;
  const H = 220;
  const pad = { l: 40, r: 12, t: 12, b: 26 };
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const max = niceMax(Math.max(0, ...series.flatMap((s) => s.values)));
  const n = Math.max(1, labels.length);
  const x = (i: number) => pad.l + (n === 1 ? iw / 2 : (iw * i) / (n - 1));
  const y = (v: number) => pad.t + ih - (v / max) * ih;
  const every = Math.ceil(n / 6);
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-muted">
        {series.map((s, i) => (
          <span key={s.name} className="flex items-center gap-1.5"><i className="h-0.5 w-4 rounded" style={{ background: s.color ?? SERIES_COLORS[i % SERIES_COLORS.length] }} /> {s.name}</span>
        ))}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={series.map((s) => s.name).join(", ")}>
        {[0, 0.25, 0.5, 0.75, 1].map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={pad.t + ih - t * ih} y2={pad.t + ih - t * ih} stroke="#e3e8f1" strokeDasharray={t === 0 ? undefined : "3 4"} />
            <text x={pad.l - 8} y={pad.t + ih - t * ih + 4} textAnchor="end" fontSize="10" fill="#8e96a8">{format(max * t)}</text>
          </g>
        ))}
        {series.map((s, si) => {
          const color = s.color ?? SERIES_COLORS[si % SERIES_COLORS.length];
          const d = s.values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
          return (
            <g key={s.name}>
              <path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
              {s.values.map((v, i) => (v > 0 || n < 20) && <circle key={i} cx={x(i)} cy={y(v)} r={n > 30 ? 1.6 : 2.6} fill={color}><title>{`${s.name} · ${labels[i]}: ${format(v)}`}</title></circle>)}
            </g>
          );
        })}
        {labels.map((l, i) => (i % every === 0 || i === n - 1 ? <text key={i} x={x(i)} y={H - 8} textAnchor="middle" fontSize="10" fill="#8e96a8">{l}</text> : null))}
      </svg>
    </div>
  );
}

/** Stacked columns with any number of series (e.g. activations per plan). */
export function StackedSeriesChart({ labels, series }: { labels: string[]; series: { name: string; values: number[]; color?: string }[] }) {
  const W = 720;
  const H = 220;
  const pad = { l: 40, r: 12, t: 12, b: 26 };
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const totals = labels.map((_, i) => series.reduce((a, s) => a + (s.values[i] ?? 0), 0));
  const max = niceMax(Math.max(0, ...totals));
  const step = iw / Math.max(1, labels.length);
  const bw = Math.min(26, step * 0.66);
  const every = Math.ceil(labels.length / 6);
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-muted">
        {series.map((s, i) => (
          <span key={s.name} className="flex items-center gap-1.5"><i className="size-2.5 rounded-sm" style={{ background: s.color ?? SERIES_COLORS[i % SERIES_COLORS.length] }} /> {s.name}</span>
        ))}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={series.map((s) => s.name).join(", ")}>
        {[0, 0.5, 1].map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={pad.t + ih - t * ih} y2={pad.t + ih - t * ih} stroke="#e3e8f1" strokeDasharray={t === 0 ? undefined : "3 4"} />
            <text x={pad.l - 8} y={pad.t + ih - t * ih + 4} textAnchor="end" fontSize="10" fill="#8e96a8">{Math.round(max * t)}</text>
          </g>
        ))}
        {labels.map((l, i) => {
          let acc = 0;
          const cx = pad.l + step * i + step / 2;
          return (
            <g key={i}>
              {series.map((s, si) => {
                const v = s.values[i] ?? 0;
                if (!v) return null;
                const h = (v / max) * ih;
                const yy = pad.t + ih - ((acc + v) / max) * ih;
                acc += v;
                return <rect key={s.name} x={cx - bw / 2} y={yy} width={bw} height={h} fill={s.color ?? SERIES_COLORS[si % SERIES_COLORS.length]} rx={si === series.length - 1 ? 3 : 0}><title>{`${s.name} · ${l}: ${v}`}</title></rect>;
              })}
              {(i % every === 0 || i === labels.length - 1) && <text x={cx} y={H - 8} textAnchor="middle" fontSize="10" fill="#8e96a8">{l}</text>}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** Ranked horizontal bars (category, state…). */
export function HBarList({ items, format = (v) => String(v), color = "#1463ff", empty = "No data in this range." }: { items: { label: string; value: number; sub?: string }[]; format?: (v: number) => string; color?: string; empty?: string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  if (!items.length) return <p className="py-4 text-center text-[13px] text-muted">{empty}</p>;
  return (
    <ul className="space-y-2.5">
      {items.map((i) => (
        <li key={i.label}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-[12.5px]">
            <span className="min-w-0 truncate font-medium text-ink">{i.label}</span>
            <span className="shrink-0 tabular-nums text-muted">{format(i.value)}{i.sub ? ` · ${i.sub}` : ""}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-mist"><div className="h-full rounded-full" style={{ width: `${Math.max(2, (i.value / max) * 100)}%`, background: color }} /></div>
        </li>
      ))}
    </ul>
  );
}

/** Funnel: each step as a bar against the first step, with the step-to-step conversion. */
export function FunnelChart({ steps }: { steps: { label: string; value: number; hint?: string }[] }) {
  const top = Math.max(1, steps[0]?.value ?? 1);
  return (
    <ol className="space-y-3">
      {steps.map((s, i) => {
        const prev = i === 0 ? null : steps[i - 1]!.value;
        const conv = prev ? Math.round((s.value / prev) * 100) : null;
        return (
          <li key={s.label}>
            <div className="mb-1 flex items-baseline justify-between gap-3 text-[13px]">
              <span className="font-medium text-ink">{i + 1}. {s.label}</span>
              <span className="tabular-nums text-muted"><b className="text-ink">{s.value.toLocaleString("en-IN")}</b>{conv !== null && <span className="ml-2 rounded-full bg-mist px-2 py-0.5 text-[11px] font-semibold">{conv}% of previous</span>}</span>
            </div>
            <div className="h-7 overflow-hidden rounded-lg bg-mist"><div className="h-full rounded-lg" style={{ width: `${Math.max(1.5, Math.min(100, (s.value / top) * 100))}%`, background: SERIES_COLORS[0], opacity: 1 - i * 0.18 }} /></div>
            {s.hint && <p className="mt-0.5 text-[11.5px] text-muted">{s.hint}</p>}
          </li>
        );
      })}
    </ol>
  );
}
