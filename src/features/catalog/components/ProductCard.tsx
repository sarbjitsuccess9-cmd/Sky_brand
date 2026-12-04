"use client";

import Link from "next/link";
import { Boxes, Heart, ShoppingBag, Sparkles, Truck } from "lucide-react";
import { useCart } from "@/features/cart/CartProvider";
import { useToast } from "@/components/ui/Toast";
import { Img, Price, Rating } from "@/components/ui/Bits";
import { discountPercent, idSlug, toNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ProductCardData } from "../queries";
import { SaleBadge } from "@/features/sales/components/SaleBadge";
import { billingLabel } from "@/features/sales/billing-label";

/** The one product tile used everywhere (home rails, shop grid, storefronts). */
export function ProductCard({ p, className, dark }: { p: ProductCardData; className?: string; dark?: boolean }) {
  const { add, wishlist, toggleWish } = useCart();
  const { toast } = useToast();
  const off = discountPercent(p.price, p.reg_price);
  const href = `/shop/p/${idSlug(p.id, p.name)}`;
  const wished = wishlist.includes(p.id);
  // Channel badges (sky_product_channels): bulk products carry an MOQ, MLM specials pay commission to members.
  const moq = p.channel === "b2b" ? Math.max(1, Number(p.moq) || 1) : 1;

  return (
    <article
      className={cn(
        "group relative flex h-full flex-col overflow-hidden rounded-2xl border transition-all duration-500 hover:-translate-y-1",
        dark ? "border-white/10 bg-night-2 hover:border-white/25" : "border-line bg-white hover:border-ink/15 hover:shadow-lift",
        className,
      )}
    >
      <Link href={href} className={cn("relative block aspect-square overflow-hidden", dark ? "bg-night-3" : "bg-mist")}>
        <Img src={p.image_path} alt={p.name} className="size-full transition-transform duration-700 ease-out group-hover:scale-[1.07]" />
        {p.sale && <SaleBadge info={p.sale} className="absolute bottom-3 left-3" />}
        {off > 0 && <span className="absolute left-3 top-3 rounded-md bg-sale px-2 py-0.5 text-[11px] font-bold text-white">-{off}%</span>}
        {p.is_trending === 1 && off === 0 && (
          <span className="absolute left-3 top-3 rounded-md bg-ink px-2 py-0.5 text-[11px] font-bold text-white">Trending</span>
        )}
        {(p.channel === "b2b" || p.channel === "mlm_special") && (
          <span
            className={cn(
              "absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold shadow-card backdrop-blur",
              p.channel === "b2b" ? "bg-white/95 text-ink" : "bg-gradient-to-r from-brand to-glow text-white",
            )}
          >
            {p.channel === "b2b" ? (
              <>
                <Boxes className="size-3.5" /> Bulk{moq > 1 ? ` · MOQ ${moq}` : ""}
              </>
            ) : (
              <>
                <Sparkles className="size-3.5" /> Earns MLM commission
              </>
            )}
          </span>
        )}
      </Link>
      <button
        onClick={() => toggleWish(p.id)}
        aria-label={wished ? "Remove from wishlist" : "Save to wishlist"}
        className="absolute right-3 top-3 grid size-8 place-items-center rounded-full bg-white/90 text-ink shadow-card backdrop-blur transition hover:scale-110"
      >
        <Heart className={cn("size-4", wished && "fill-sale text-sale")} />
      </button>

      <div className="flex flex-1 flex-col gap-1.5 p-3.5">
        <p className={cn("truncate text-[11px] font-medium uppercase tracking-wider", dark ? "text-white/50" : "text-faint")}>
          {p.seller_name}
        </p>
        <Link href={href} className={cn("line-clamp-2 text-[14px] font-semibold leading-snug", dark ? "text-white" : "text-ink")}>
          {p.name}
        </Link>
        <div className="flex items-center gap-2">
          <Rating value={p.rating} count={Number(p.review_count)} className={dark ? "text-white/60 [&_span.text-ink]:text-white" : ""} />
          {p.delivery_free === 1 && (
            <span className={cn("inline-flex items-center gap-1 text-[11px]", dark ? "text-glow" : "text-ok")}>
              <Truck className="size-3" /> Free
            </span>
          )}
        </div>
        <div className="mt-auto flex items-end justify-between gap-2 pt-1">
          {p.billing && p.billing.cycle !== "one_time" && <p className="mb-0.5 text-[11px] font-semibold text-brand">{billingLabel(p.billing, p.price)}</p>}
          <Price price={p.price} regular={p.reg_price} size="sm" className={cn("[&>span:last-child]:hidden", dark && "[&>span:first-child]:text-white")} />
          <button
            onClick={() => {
              add({ id: p.id, name: p.name, price: toNumber(p.price), image: p.image_path, seller: p.seller_name }, moq);
              toast({ kind: "success", title: "Added to cart", body: moq > 1 ? `${p.name} · minimum order ${moq} units` : p.name });
            }}
            className={cn(
              "grid size-9 shrink-0 place-items-center rounded-full transition-all hover:scale-110 active:scale-95",
              dark ? "bg-white text-ink hover:bg-glow" : "bg-ink text-white hover:bg-brand",
            )}
            aria-label={`Add ${p.name} to cart`}
          >
            <ShoppingBag className="size-4" />
          </button>
        </div>
      </div>
    </article>
  );
}
