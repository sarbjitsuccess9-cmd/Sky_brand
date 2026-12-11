// Class sets so the same inbox components fit the light panels (Engine, site, franchise, admin), the Seller Hub (Phoenix tokens) and the dark Network panel.
export type InboxTone = "light" | "seller" | "dark";

const light = {
  card: "rounded-2xl border border-line bg-white",
  hair: "border-line",
  strong: "text-ink",
  muted: "text-muted",
  faint: "text-faint",
  row: "hover:bg-mist",
  unreadRow: "bg-brand-50/50",
  chipOn: "bg-ink text-white",
  chipOff: "bg-mist text-ink/80 hover:bg-mist-2",
  input: "h-10 w-full rounded-xl border border-line bg-white px-3 text-[14px] outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/15",
  btn: "inline-flex h-10 items-center justify-center gap-2 rounded-full bg-brand px-5 text-[13.5px] font-semibold text-white transition hover:bg-brand-600 active:scale-95 disabled:opacity-50",
  btnOut: "inline-flex h-9 items-center justify-center gap-1.5 rounded-full border border-line bg-white px-3.5 text-[13px] font-semibold transition hover:border-ink active:scale-95 disabled:opacity-50",
  tabOn: "border-ink text-ink",
  tabOff: "border-transparent text-muted hover:text-ink",
  dot: "bg-brand",
};

const dark: typeof light = {
  card: "rounded-2xl border border-white/10 bg-white/[0.04]",
  hair: "border-white/10",
  strong: "text-white",
  muted: "text-white/60",
  faint: "text-white/40",
  row: "hover:bg-white/5",
  unreadRow: "bg-white/[0.05]",
  chipOn: "bg-white text-ink",
  chipOff: "bg-white/10 text-white/80 hover:bg-white/15",
  input: "h-10 w-full rounded-xl border border-white/15 bg-white/5 px-3 text-[14px] text-white outline-none transition focus:border-glow [color-scheme:dark]",
  btn: "inline-flex h-10 items-center justify-center gap-2 rounded-full bg-gradient-to-r from-brand to-glow px-5 text-[13.5px] font-semibold text-white transition hover:brightness-110 active:scale-95 disabled:opacity-50",
  btnOut: "inline-flex h-9 items-center justify-center gap-1.5 rounded-full border border-white/20 px-3.5 text-[13px] font-semibold text-white transition hover:bg-white/10 active:scale-95 disabled:opacity-50",
  tabOn: "border-glow text-white",
  tabOff: "border-transparent text-white/55 hover:text-white",
  dot: "bg-glow",
};

const seller: typeof light = {
  card: "ph-card",
  hair: "ph-border",
  strong: "ph-strong",
  muted: "ph-muted",
  faint: "ph-faint",
  row: "ph-hover",
  unreadRow: "ph-surface",
  chipOn: "ph-btn ph-btn-primary ph-btn-sm",
  chipOff: "ph-btn ph-btn-outline ph-btn-sm",
  input: "ph-input w-full",
  btn: "ph-btn ph-btn-primary",
  btnOut: "ph-btn ph-btn-outline ph-btn-sm",
  tabOn: "border-[color:var(--phoenix-primary)] ph-strong",
  tabOff: "border-transparent ph-muted hover:ph-strong",
  dot: "bg-[color:var(--phoenix-primary)]",
};

export const inboxTheme = (t: InboxTone) => (t === "dark" ? dark : t === "seller" ? seller : light);
