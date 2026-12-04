// One class map per panel look so a single component set fits every panel:
//   light  → Engine, Franchise (site tokens)     dark → Network (dark glass shell)     seller → Seller Hub (Phoenix variables, light/dark aware)
export type Theme = "light" | "dark" | "seller";

type Tone = "ok" | "warn" | "bad" | "info" | "muted";
type T = {
  card: string; soft: string; text: string; muted: string; line: string; divide: string; input: string; btn: string; btn2: string; accent: string;
  bubbleIn: string; bubbleOut: string; tone: Record<Tone, string>; dot: string; dotOn: string; dotBad: string;
};

const light: T = {
  card: "rounded-2xl border border-line bg-white text-ink",
  soft: "bg-mist",
  text: "text-ink",
  muted: "text-muted",
  line: "border-line",
  divide: "divide-line",
  input: "border border-line bg-white text-ink placeholder:text-faint focus:border-brand",
  btn: "bg-brand text-white hover:bg-brand-600",
  btn2: "border border-line bg-white text-ink hover:border-ink",
  accent: "text-brand",
  bubbleIn: "bg-mist text-ink",
  bubbleOut: "bg-brand text-white",
  tone: { ok: "bg-emerald-50 text-emerald-700", warn: "bg-amber-50 text-amber-700", bad: "bg-red-50 text-red-700", info: "bg-blue-50 text-blue-700", muted: "bg-mist text-muted" },
  dot: "bg-mist text-faint border border-line",
  dotOn: "bg-brand text-white",
  dotBad: "bg-red-500 text-white",
};

const dark: T = {
  card: "rounded-2xl border border-white/10 bg-white/[0.05] text-white backdrop-blur",
  soft: "bg-white/[0.06]",
  text: "text-white",
  muted: "text-white/60",
  line: "border-white/10",
  divide: "divide-white/10",
  input: "border border-white/15 bg-white/[0.06] text-white placeholder:text-white/35 focus:border-glow",
  btn: "bg-gradient-to-r from-brand to-glow text-white hover:opacity-90",
  btn2: "border border-white/20 bg-white/5 text-white hover:bg-white/10",
  accent: "text-glow",
  bubbleIn: "bg-white/10 text-white",
  bubbleOut: "bg-brand text-white",
  tone: { ok: "bg-emerald-400/15 text-emerald-300", warn: "bg-amber-400/15 text-amber-300", bad: "bg-red-400/15 text-red-300", info: "bg-sky-400/15 text-sky-300", muted: "bg-white/10 text-white/60" },
  dot: "bg-white/10 text-white/50 border border-white/15",
  dotOn: "bg-glow text-night",
  dotBad: "bg-red-500 text-white",
};

const seller: T = {
  card: "rounded-xl border border-[color:var(--phoenix-border-color)] bg-[var(--phoenix-card-bg)] text-[color:var(--phoenix-body-color)]",
  soft: "bg-[var(--phoenix-gray-soft)]",
  text: "text-[color:var(--phoenix-emphasis-color)]",
  muted: "text-[color:var(--phoenix-secondary-color)]",
  line: "border-[color:var(--phoenix-border-color)]",
  divide: "divide-[color:var(--phoenix-border-color)]",
  input: "border border-[color:var(--phoenix-input-border-color)] bg-[var(--phoenix-input-bg)] text-[color:var(--phoenix-emphasis-color)] focus:border-[color:var(--phoenix-primary)]",
  btn: "bg-[var(--phoenix-primary)] text-[color:var(--phoenix-white)] hover:opacity-90",
  btn2: "border border-[color:var(--phoenix-border-color)] bg-[var(--phoenix-card-bg)] text-[color:var(--phoenix-emphasis-color)] hover:border-[color:var(--phoenix-primary)]",
  accent: "text-[color:var(--phoenix-primary)]",
  bubbleIn: "bg-[var(--phoenix-gray-soft)] text-[color:var(--phoenix-body-color)]",
  bubbleOut: "bg-[var(--phoenix-primary)] text-[color:var(--phoenix-white)]",
  tone: {
    ok: "bg-[rgba(var(--phoenix-success-rgb),0.14)] text-[color:var(--phoenix-success)]",
    warn: "bg-[rgba(var(--phoenix-warning-rgb),0.14)] text-[color:var(--phoenix-warning)]",
    bad: "bg-[rgba(var(--phoenix-danger-rgb),0.14)] text-[color:var(--phoenix-danger)]",
    info: "bg-[rgba(var(--phoenix-info-rgb),0.14)] text-[color:var(--phoenix-info)]",
    muted: "bg-[var(--phoenix-gray-soft)] text-[color:var(--phoenix-secondary-color)]",
  },
  dot: "bg-[var(--phoenix-gray-soft)] text-[color:var(--phoenix-tertiary-color)] border border-[color:var(--phoenix-border-color)]",
  dotOn: "bg-[var(--phoenix-primary)] text-[color:var(--phoenix-white)]",
  dotBad: "bg-[var(--phoenix-danger)] text-[color:var(--phoenix-white)]",
};

export const THEMES: Record<Theme, T> = { light, dark, seller };

export const btnBase = "inline-flex h-11 items-center justify-center gap-2 rounded-full px-5 text-[14px] font-semibold transition active:scale-95 disabled:opacity-60";
export const inputBase = "h-11 w-full rounded-xl px-3 text-[14px] outline-none";
