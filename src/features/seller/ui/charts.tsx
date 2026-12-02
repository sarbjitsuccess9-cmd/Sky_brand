import { formatINR } from "@/lib/format";
import type { Tone } from "./kit";

// Small server-rendered SVG charts for the Seller Hub (no chart library).

const PALETTE: Tone[] = ["primary", "success", "info", "warning", "danger", "secondary"];

/** Horizontal bars with value labels. */
export function BarList({ rows, money = true }: { rows: { label: string; value: number; hint?: string }[]; money?: boolean }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-3">
      {rows.map((r, i) => (
        <li key={`${r.label}-${i}`}>
          <div className="flex items-baseline justify-between gap-3 text-[13px]">
            <span className="ph-strong truncate font-semibold">{r.label}</span>
            <span className="shrink-0 tabular-nums font-bold">{money ? formatINR(r.value) : r.value.toLocaleString("en-IN")}</span>
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full" style={{ background: "var(--phoenix-gray-100)" }}>
            <div className="h-full rounded-full" style={{ width: `${(r.value / max) * 100}%`, background: `var(--phoenix-${PALETTE[i % PALETTE.length]})` }} />
          </div>
          {r.hint && <p className="ph-faint mt-1 text-[11px]">{r.hint}</p>}
        </li>
      ))}
    </ul>
  );
}

/** Donut with legend. */
export function Donut({ parts, center, size = 150 }: { parts: { label: string; value: number }[]; center?: React.ReactNode; size?: number }) {
  const total = parts.reduce((s, p) => s + p.value, 0) || 1;
  const r = 42;
  const c = 2 * Math.PI * r;
  let acc = 0;
  return (
    <div className="flex flex-wrap items-center gap-5">
      <div className="relative" style={{ width: size, height: size }}>
        <svg viewBox="0 0 100 100" className="size-full -rotate-90">
          <circle cx="50" cy="50" r={r} fill="none" stroke="var(--phoenix-gray-100)" strokeWidth="12" />
          {parts.map((p, i) => {
            const len = (p.value / total) * c;
            const el = (
              <circle
                key={p.label}
                cx="50"
                cy="50"
                r={r}
                fill="none"
                stroke={`var(--phoenix-${PALETTE[i % PALETTE.length]})`}
                strokeWidth="12"
                strokeDasharray={`${Math.max(0, len - 1.2)} ${c}`}
                strokeDashoffset={-acc}
                strokeLinecap="butt"
              />
            );
            acc += len;
            return el;
          })}
        </svg>
        {center && <div className="absolute inset-0 grid place-items-center text-center">{center}</div>}
      </div>
      <ul className="min-w-[9rem] flex-1 space-y-1.5 text-[12.5px]">
        {parts.map((p, i) => (
          <li key={p.label} className="flex items-center gap-2">
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: `var(--phoenix-${PALETTE[i % PALETTE.length]})` }} />
            <span className="ph-strong flex-1 truncate">{p.label}</span>
            <span className="ph-muted tabular-nums">{Math.round((p.value / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Vertical bars (e.g. weekdays). */
export function Columns({ rows, height = 140 }: { rows: { label: string; value: number }[]; height?: number }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="flex items-end gap-2" style={{ height }}>
      {rows.map((r) => (
        <div key={r.label} className="flex flex-1 flex-col items-center gap-1.5" title={`${r.label}: ${formatINR(r.value)}`}>
          <div className="flex w-full flex-1 items-end">
            <div
              className="w-full rounded-t-lg transition-[height] duration-700"
              style={{ height: `${Math.max(3, (r.value / max) * 100)}%`, background: "linear-gradient(180deg, var(--phoenix-primary), rgba(var(--phoenix-primary-rgb), .35))" }}
            />
          </div>
          <span className="ph-faint text-[10.5px] font-bold uppercase">{r.label}</span>
        </div>
      ))}
    </div>
  );
}
