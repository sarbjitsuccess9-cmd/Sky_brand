import { cn } from "@/lib/utils";

/** Compact form bits shared by the STF admin pages (server-safe). */
export const inp = "h-9 w-full rounded-lg border border-line bg-white px-2.5 text-[13px] outline-none focus:border-brand focus:ring-4 focus:ring-brand/10";
export const sel = inp;
export const area = "w-full rounded-lg border border-line bg-white px-2.5 py-2 text-[13px] outline-none focus:border-brand focus:ring-4 focus:ring-brand/10";
export const lbl = "mb-1 block text-[11px] font-semibold uppercase tracking-wider text-faint";

export function F({ label, children, className, hint }: { label: string; children: React.ReactNode; className?: string; hint?: string }) {
  return (
    <label className={cn("block min-w-0", className)}>
      <span className={lbl}>{label}</span>
      {children}
      {hint && <span className="mt-0.5 block text-[11px] text-muted">{hint}</span>}
    </label>
  );
}

export function Check({ name, label, defaultChecked, value }: { name: string; label: string; defaultChecked?: boolean; value?: string }) {
  return (
    <label className="inline-flex min-h-8 items-center gap-2 text-[13px]">
      <input type="checkbox" name={name} value={value} defaultChecked={defaultChecked} className="size-4 rounded border-line accent-[var(--color-brand)]" />
      {label}
    </label>
  );
}

export function Meter({ value, tone = "brand", label }: { value: number | null; tone?: "brand" | "ok" | "warn" | "sale"; label?: string }) {
  const v = value === null ? 0 : Math.max(0, Math.min(100, value));
  const color = { brand: "bg-brand", ok: "bg-ok", warn: "bg-warn", sale: "bg-sale" }[tone];
  return (
    <div className="flex items-center gap-2" title={label}>
      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-mist sm:w-28"><div className={cn("h-full rounded-full", color)} style={{ width: `${v}%` }} /></div>
      <span className="w-9 text-right text-[12px] tabular-nums text-muted">{value === null ? "—" : Math.round(v)}</span>
    </div>
  );
}
export const scoreTone = (v: number | null, risk = 60): "ok" | "warn" | "sale" | "brand" => (v === null ? "brand" : v >= 80 ? "ok" : v >= risk ? "warn" : "sale");
