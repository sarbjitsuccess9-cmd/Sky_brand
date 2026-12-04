import { buttonClass } from "@/components/ui/Button";
import { btnClass } from "@/features/seller/ui/kit";
import { cn } from "@/lib/utils";

// The lead generator renders inside two different shells: the Engine (Tailwind tokens) and the Seller Hub (--phoenix-* tokens,
// dark mode). Components take a `skin` and use these class names. Drawers (Sheet) are portaled to <body>, outside the
// Seller Hub's CSS variables, so anything inside a Sheet must always use the "engine" skin.
export type Skin = "engine" | "seller";
type Variant = "primary" | "outline" | "dark" | "soft";

export function skin(s: Skin) {
  const seller = s === "seller";
  return {
    card: seller ? "ph-card" : "rounded-2xl border border-line bg-white",
    muted: seller ? "ph-muted" : "text-muted",
    soft: seller ? "bg-[var(--phoenix-gray-100)]" : "bg-mist",
    line: seller ? "border-[var(--phoenix-border-color)]" : "border-line",
    accent: seller ? "text-[var(--phoenix-primary)]" : "text-brand",
    input: seller ? "ph-input" : "h-11 w-full rounded-xl border border-line bg-white px-3 text-[14px] outline-none transition focus:border-brand",
    textarea: seller ? "ph-input" : "w-full rounded-xl border border-line bg-white px-3 py-2.5 text-[14px] outline-none transition focus:border-brand",
    label: seller ? "ph-label" : "mb-1 block text-[12px] font-semibold text-ink",
    btn: (v: Variant = "primary", size: "sm" | "md" = "md", className?: string) =>
      seller
        ? btnClass(v === "dark" ? "secondary" : v === "soft" ? "soft-primary" : v, size, false, className)
        : buttonClass({ variant: v === "soft" ? "outline" : v, size, className }),
  };
}

export const pill = (tone: "ok" | "warn" | "brand" | "muted" | "sale") =>
  cn(
    "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
    tone === "ok" && "bg-ok/12 text-ok",
    tone === "warn" && "bg-warn/15 text-warn",
    tone === "brand" && "bg-brand/10 text-brand",
    tone === "sale" && "bg-sale/10 text-sale",
    tone === "muted" && "bg-black/5 text-muted dark:bg-white/10",
  );
