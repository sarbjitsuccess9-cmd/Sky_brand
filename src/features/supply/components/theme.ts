// One set of class names per host so the same components fit the Engine (Tailwind tokens) and the Seller Hub (Phoenix vars, dark mode).
export type Host = "engine" | "seller";

const engine = {
  card: "rounded-2xl border border-line bg-white",
  soft: "bg-mist",
  line: "border-line",
  muted: "text-muted",
  faint: "text-faint",
  strong: "text-ink",
  accent: "text-brand",
  accentBg: "bg-brand-50 text-brand",
  input: "h-10 w-full rounded-xl border border-line bg-white px-3 text-[14px] outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/15",
  textarea: "w-full rounded-xl border border-line bg-white px-3 py-2 text-[14px] outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/15",
  btn: "inline-flex h-10 items-center justify-center gap-2 rounded-full bg-brand px-4 text-[13.5px] font-semibold text-white transition hover:bg-brand-600 active:scale-95 disabled:opacity-50",
  btnOut: "inline-flex h-10 items-center justify-center gap-2 rounded-full border border-line bg-white px-4 text-[13.5px] font-semibold transition hover:border-ink active:scale-95 disabled:opacity-50",
  btnSm: "inline-flex h-8 items-center justify-center gap-1.5 rounded-full bg-ink px-3 text-[12.5px] font-semibold text-white transition hover:bg-brand active:scale-95 disabled:opacity-50",
  btnSmOut: "inline-flex h-8 items-center justify-center gap-1.5 rounded-full border border-line bg-white px-3 text-[12.5px] font-semibold transition hover:border-ink active:scale-95 disabled:opacity-50",
  chip: "rounded-full border border-line bg-white px-3 py-1.5 text-[13px] font-medium transition hover:border-ink",
  chipOn: "rounded-full border border-ink bg-ink px-3 py-1.5 text-[13px] font-semibold text-white",
  ok: "bg-ok/10 text-ok",
  warn: "bg-gold/15 text-gold",
  bad: "bg-sale/10 text-sale",
};

const seller: typeof engine = {
  card: "ph-card",
  soft: "ph-surface",
  line: "ph-border",
  muted: "ph-muted",
  faint: "ph-faint",
  strong: "ph-strong",
  accent: "ph-primary",
  accentBg: "ph-surface ph-primary",
  input: "ph-input w-full",
  textarea: "ph-input w-full",
  btn: "ph-btn ph-btn-primary",
  btnOut: "ph-btn ph-btn-outline",
  btnSm: "ph-btn ph-btn-primary ph-btn-sm",
  btnSmOut: "ph-btn ph-btn-outline ph-btn-sm",
  chip: "ph-btn ph-btn-outline ph-btn-sm",
  chipOn: "ph-btn ph-btn-primary ph-btn-sm",
  ok: "ph-badge-success",
  warn: "ph-badge-warning",
  bad: "ph-badge-danger",
};

export const themeFor = (host: Host) => (host === "engine" ? engine : seller);
export type Theme = ReturnType<typeof themeFor>;
export const pretty = (s: string) => s.replace(/[_-]+/g, " ").replace(/^\w/, (c) => c.toUpperCase());
