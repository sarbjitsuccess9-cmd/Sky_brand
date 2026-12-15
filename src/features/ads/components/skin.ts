// Look of the advertiser screens in each panel: Engine (light), Seller Hub (ph-* classes), Admin (same as Engine).
export type Skin = "engine" | "seller" | "admin";
export const skinClass = (skin: Skin) =>
  skin === "seller"
    ? { input: "ph-input", card: "ph-card", muted: "ph-muted", strong: "ph-strong", label: "ph-label", soft: "ph-card" }
    : {
        input: "h-10 w-full rounded-xl border border-line bg-white px-3 text-[14px] text-ink outline-none placeholder:text-faint focus:border-brand focus:ring-4 focus:ring-brand/10",
        card: "rounded-2xl border border-line bg-white",
        muted: "text-muted",
        strong: "text-ink",
        label: "mb-1 block text-[11px] font-semibold uppercase tracking-wider text-faint",
        soft: "rounded-2xl border border-line bg-mist/50",
      };
