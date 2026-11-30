"use client";

import { useEffect, useState } from "react";
import { Heart, ShoppingBag } from "lucide-react";
import { useCart } from "@/features/cart/CartProvider";
import { ProductCard } from "@/features/catalog/components/ProductCard";
import { ButtonLink, Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/Bits";
import { useToast } from "@/components/ui/Toast";
import { toNumber } from "@/lib/format";
import type { ProductCardData } from "@/features/catalog/queries";
import { wishlistProductsAction } from "../actions";

export function WishlistView() {
  const { wishlist, ready, add } = useCart();
  const { toast } = useToast();
  const [items, setItems] = useState<ProductCardData[] | null>(null);
  const key = wishlist.join(",");

  useEffect(() => {
    if (!ready) return;
    let live = true;
    wishlistProductsAction(wishlist).then((r) => live && setItems(r));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, ready]);

  if (!ready || items === null) {
    return (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => <div key={i} className="skeleton aspect-[3/4]" />)}
      </div>
    );
  }
  if (!items.length) {
    return (
      <EmptyState
        icon={<Heart className="size-6" />}
        title="Nothing saved yet"
        body="Tap the heart on anything you love and it'll wait for you here — on this device, no account needed."
        action={<ButtonLink href="/shop" arrow>Explore the shop</ButtonLink>}
      />
    );
  }
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13px] text-muted"><b className="text-ink">{items.length}</b> saved {items.length === 1 ? "item" : "items"}</p>
        <Button
          variant="dark"
          size="sm"
          onClick={() => {
            items.forEach((p) => add({ id: p.id, name: p.name, price: toNumber(p.price), image: p.image_path, seller: p.seller_name }));
            toast({ kind: "success", title: "All saved items added to cart" });
          }}
        >
          <ShoppingBag className="size-4" /> Add all to cart
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
        {items.map((p) => <ProductCard key={p.id} p={p} />)}
      </div>
    </div>
  );
}
