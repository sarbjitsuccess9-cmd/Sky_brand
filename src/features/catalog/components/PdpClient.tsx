"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Plus, ShoppingBag } from "lucide-react";
import { useCart } from "@/features/cart/CartProvider";
import { useToast } from "@/components/ui/Toast";
import { Carousel } from "@/components/ui/Interactive";
import { wishlistProductsAction } from "@/features/shop/actions";
import { formatINR, idSlug, toNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ProductCardData } from "../queries";
import { ProductCard } from "./ProductCard";

type Mini = Pick<ProductCardData, "id" | "name" | "price" | "image_path" | "seller_name">;

/** "Frequently bought together": the product + up to 3 companions, tick what you want, add all in one tap. */
export function FrequentlyBought({ current, others }: { current: Mini; others: Mini[] }) {
  const { add } = useCart();
  const { toast } = useToast();
  const all = [current, ...others];
  const [on, setOn] = useState<number[]>(all.map((x) => x.id));
  const picked = all.filter((x) => on.includes(x.id));
  const total = picked.reduce((n, x) => n + toNumber(x.price), 0);
  return (
    <div className="rounded-3xl border border-line bg-white p-4 sm:p-6">
      <ul className="no-scrollbar flex items-stretch gap-2 overflow-x-auto pb-1">
        {all.map((x, i) => {
          const sel = on.includes(x.id);
          return (
            <li key={x.id} className="flex items-center gap-2">
              {i > 0 && <Plus className="size-4 shrink-0 text-faint" />}
              <label className={cn("relative block w-[132px] shrink-0 cursor-pointer rounded-2xl border p-2 transition sm:w-40", sel ? "border-brand bg-brand-50/50" : "border-line opacity-60")}>
                <input
                  type="checkbox"
                  checked={sel}
                  disabled={i === 0}
                  onChange={(e) => setOn((xs) => (e.target.checked ? [...xs, x.id] : xs.filter((v) => v !== x.id)))}
                  className="absolute right-2 top-2 z-10 size-5 accent-brand"
                  aria-label={`Include ${x.name}`}
                />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={x.image_path} alt="" width={160} height={160} loading="lazy" className="aspect-square w-full rounded-xl bg-mist object-cover" />
                <span className="mt-2 line-clamp-2 block text-[12.5px] font-medium leading-snug">{i === 0 ? "This item" : x.name}</span>
                <span className="block text-[13px] font-bold tabular-nums">{formatINR(toNumber(x.price))}</span>
                {i > 0 && (
                  <Link href={`/shop/p/${idSlug(x.id, x.name)}`} className="text-[11px] font-semibold text-brand">View</Link>
                )}
              </label>
            </li>
          );
        })}
      </ul>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <p className="text-[14px]">
          <span className="text-muted">Total for {picked.length} item{picked.length === 1 ? "" : "s"}: </span>
          <b className="font-display text-xl tabular-nums">{formatINR(total)}</b>
        </p>
        <button
          onClick={() => {
            for (const x of picked) add({ id: x.id, name: x.name, price: toNumber(x.price), image: x.image_path, seller: x.seller_name });
            toast({ kind: "success", title: `${picked.length} item${picked.length === 1 ? "" : "s"} added to cart`, body: picked.map((x) => x.name).join(" · ").slice(0, 90) });
          }}
          className="inline-flex h-12 items-center gap-2 rounded-full bg-ink px-6 text-[14px] font-semibold text-white transition hover:bg-brand active:scale-[0.98]"
        >
          <ShoppingBag className="size-4" /> Add {picked.length > 1 ? "all" : ""} to cart
        </button>
      </div>
    </div>
  );
}

const KEY = "sky_recent_v1";

/** Remembers this product in localStorage and shows the last few others. Renders nothing until there's something to show. */
export function RecentlyViewed({ currentId }: { currentId: number }) {
  const [items, setItems] = useState<ProductCardData[]>([]);
  useEffect(() => {
    let ids: number[] = [];
    try {
      ids = (JSON.parse(localStorage.getItem(KEY) ?? "[]") as unknown[]).map(Number).filter((n) => Number.isInteger(n) && n > 0);
    } catch {}
    const others = ids.filter((i) => i !== currentId).slice(0, 10);
    try {
      localStorage.setItem(KEY, JSON.stringify([currentId, ...others].slice(0, 12)));
    } catch {}
    if (others.length) wishlistProductsAction(others).then((rows) => setItems(others.map((i) => rows.find((r) => r.id === i)).filter((r): r is ProductCardData => !!r)));
  }, [currentId]);
  if (!items.length) return null;
  return (
    <section className="wrap mt-14">
      <h2 className="mb-4 font-display text-2xl font-bold tracking-tight">Recently viewed</h2>
      <Carousel slideClass="basis-[46%] sm:basis-1/3 lg:basis-1/5 xl:basis-1/6" gap="gap-3 sm:gap-4">
        {items.map((x) => (
          <ProductCard key={x.id} p={x} />
        ))}
      </Carousel>
    </section>
  );
}
