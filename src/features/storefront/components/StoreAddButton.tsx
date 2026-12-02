"use client";

import { Plus } from "lucide-react";
import { useCart } from "@/features/cart/CartProvider";
import { useToast } from "@/components/ui/Toast";
import { toNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ProductCardData } from "@/features/catalog/queries";

/** Compact "add to cart" used by the menu, plans and table storefront layouts. */
export function StoreAddButton({ p, pill, label = "Add", className }: { p: Pick<ProductCardData, "id" | "name" | "price" | "image_path" | "seller_name" | "stock">; pill: string; label?: string; className?: string }) {
  const { add } = useCart();
  const { toast } = useToast();
  const out = toNumber(p.stock) <= 0;
  return (
    <button
      type="button"
      disabled={out}
      onClick={() => {
        add({ id: p.id, name: p.name, price: toNumber(p.price), image: p.image_path, seller: p.seller_name });
        toast({ kind: "success", title: "Added to cart", body: p.name });
      }}
      className={cn("inline-flex h-10 shrink-0 items-center justify-center gap-1.5 bg-[var(--s-accent)] px-4 text-[13px] font-semibold text-[var(--s-on-accent)] transition hover:brightness-110 disabled:opacity-40", pill, className)}
    >
      <Plus className="size-4" /> {out ? "Sold out" : label}
    </button>
  );
}
