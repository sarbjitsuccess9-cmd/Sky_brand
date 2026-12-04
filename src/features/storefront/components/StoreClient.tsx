"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { motion } from "motion/react";
import { Check, Crown, Link2, Minus, Paintbrush, Plus, ShoppingBag, Sparkles, SquarePen, Zap } from "lucide-react";
import { useCart } from "@/features/cart/CartProvider";
import { useToast } from "@/components/ui/Toast";
import { Sheet } from "@/components/ui/Interactive";
import { formatINR, discountPercent, toNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { changeDesignAction } from "../actions";
import type { ProductCardData } from "@/features/catalog/queries";

/* ── Header cart button with live count ───────────────────────────────────────────────── */
export function StoreCartButton({ pill }: { pill: string }) {
  const { count, ready } = useCart();
  return (
    <Link href="/cart" className={cn("relative flex h-10 items-center gap-2 border border-[var(--s-line)] px-3.5 text-[13px] font-semibold transition hover:border-[var(--s-ink)]", pill)} aria-label={`Cart, ${count} items`}>
      <ShoppingBag className="size-4" />
      <span className="hidden sm:inline">Cart</span>
      {ready && count > 0 && (
        <motion.span key={count} initial={{ scale: 0.4 }} animate={{ scale: 1 }} className="grid h-5 min-w-5 place-items-center rounded-full bg-[var(--s-accent)] px-1 text-[10px] font-bold text-[var(--s-on-accent)]">
          {count}
        </motion.span>
      )}
    </Link>
  );
}

/* ── Product tile used inside storefronts (themed, links stay inside the store) ───────── */
export function StoreProductCard({
  p,
  slug,
  card,
  pill,
  variant = "default",
  index = 0,
  tall = false,
}: {
  p: ProductCardData;
  slug: string;
  card: string;
  pill: string;
  /** row = editorial list, index = numbered Swiss row, overlay = edge-to-edge tile with caption. */
  variant?: "default" | "minimal" | "dense" | "dark" | "row" | "index" | "overlay";
  index?: number;
  tall?: boolean; // masonry: alternate tall tiles
}) {
  const { add } = useCart();
  const { toast } = useToast();
  const off = discountPercent(p.price, p.reg_price);
  const href = `/store/${slug}/p/${p.id}`;
  const addIt = () => {
    add({ id: p.id, name: p.name, price: toNumber(p.price), image: p.image_path, seller: p.seller_name });
    toast({ kind: "success", title: "Added to cart", body: p.name });
  };

  const num = String(index + 1).padStart(2, "0");

  if (variant === "row") {
    const flip = index % 2 === 1;
    return (
      <article className="group grid items-center gap-6 border-t border-[var(--s-line)] py-8 sm:grid-cols-2 sm:gap-12">
        <Link href={href} className={cn("s-img relative block aspect-[4/5] overflow-hidden bg-[var(--s-soft)]", card, flip && "sm:order-2")}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.image_path} alt={p.name} loading="lazy" className="size-full object-cover transition duration-[1.4s] ease-out group-hover:scale-105" />
        </Link>
        <div className={cn("max-w-md", flip && "sm:justify-self-end")}>
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--s-accent)]">No. {num}{p.category_name ? ` · ${p.category_name}` : ""}</p>
          <Link href={href} className="s-h mt-3 block text-3xl leading-tight sm:text-4xl [font-family:var(--s-font-heading,inherit)]">{p.name}</Link>
          {p.headline && <p className="mt-3 text-[15px] leading-relaxed text-[var(--s-muted)]">{p.headline}</p>}
          <div className="mt-6 flex items-center gap-5">
            <span className="text-xl tabular-nums">{formatINR(p.price)}</span>
            {off > 0 && <span className="text-[14px] text-[var(--s-muted)] line-through">{formatINR(p.reg_price)}</span>}
          </div>
          <button onClick={addIt} className={cn("s-btn mt-6 inline-flex h-12 items-center gap-2 bg-[var(--s-accent)] px-7 text-[14px] font-semibold text-[var(--s-on-accent)] transition hover:brightness-110", pill)}>
            Add to bag <ShoppingBag className="size-4" />
          </button>
        </div>
      </article>
    );
  }

  if (variant === "index") {
    return (
      <article className="group grid grid-cols-[48px_72px_1fr_auto] items-center gap-4 border-t border-[var(--s-ink)] py-4 sm:grid-cols-[72px_96px_1fr_160px_auto] sm:gap-6">
        <span className="font-mono text-[13px] tabular-nums text-[var(--s-muted)]">{num}</span>
        <Link href={href} className="s-img relative block aspect-square overflow-hidden bg-[var(--s-soft)]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.image_path} alt={p.name} loading="lazy" className="size-full object-cover grayscale transition duration-500 group-hover:grayscale-0" />
        </Link>
        <Link href={href} className="min-w-0">
          <span className="s-h block truncate text-[17px] font-semibold sm:text-xl">{p.name}</span>
          {p.category_name && <span className="block truncate text-[12px] uppercase tracking-[0.16em] text-[var(--s-muted)]">{p.category_name}</span>}
        </Link>
        <span className="hidden text-right text-[17px] tabular-nums sm:block">{formatINR(p.price)}</span>
        <button onClick={addIt} className="grid size-11 place-items-center bg-[var(--s-ink)] text-[var(--s-bg)] transition group-hover:bg-[var(--s-accent)] group-hover:text-[var(--s-on-accent)]" aria-label={`Add ${p.name} to cart`}>
          <Plus className="size-5" />
        </button>
      </article>
    );
  }

  if (variant === "overlay") {
    return (
      <article className="group relative">
        <Link href={href} className={cn("relative block overflow-hidden bg-[var(--s-soft)]", tall ? "aspect-[3/4]" : "aspect-[4/5]")}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.image_path} alt={p.name} loading="lazy" className="size-full object-cover transition duration-[1.2s] ease-out group-hover:scale-[1.04]" />
          <span className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/0 to-transparent opacity-80 transition group-hover:opacity-100" />
          <span className="absolute inset-x-4 bottom-4 flex items-end justify-between gap-3 text-white">
            <span className="min-w-0">
              <span className="block truncate text-[15px] font-semibold">{p.name}</span>
              <span className="text-[13px] tabular-nums opacity-80">{formatINR(p.price)}</span>
            </span>
            <span
              role="button"
              tabIndex={0}
              onClick={(e) => {
                e.preventDefault();
                addIt();
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addIt();
                }
              }}
              className="grid size-10 shrink-0 translate-y-2 place-items-center rounded-full bg-white text-black opacity-0 transition group-hover:translate-y-0 group-hover:opacity-100"
              aria-label={`Add ${p.name} to cart`}
            >
              <Plus className="size-4" />
            </span>
          </span>
        </Link>
      </article>
    );
  }

  if (variant === "minimal") {
    return (
      <article className="group">
        <Link href={href} className={cn("s-img relative block overflow-hidden bg-[var(--s-soft)]", tall ? "aspect-[2/3]" : "aspect-[4/5]", card)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.image_path} alt={p.name} loading="lazy" className="size-full object-cover transition duration-[1.2s] ease-out group-hover:scale-105" />
          <button
            onClick={(e) => {
              e.preventDefault();
              addIt();
            }}
            className="absolute inset-x-3 bottom-3 translate-y-3 bg-[var(--s-ink)] py-2.5 text-center text-[12px] font-semibold uppercase tracking-[0.18em] text-[var(--s-bg)] opacity-0 transition group-hover:translate-y-0 group-hover:opacity-100"
          >
            Add to bag
          </button>
        </Link>
        <div className="mt-3 flex items-start justify-between gap-3">
          <Link href={href} className="text-[15px] leading-snug">{p.name}</Link>
          <span className="shrink-0 text-[14px] tabular-nums">{formatINR(p.price)}</span>
        </div>
        {off > 0 && <p className="mt-0.5 text-[12px] text-[var(--s-muted)] line-through">{formatINR(p.reg_price)}</p>}
      </article>
    );
  }

  return (
    <article
      className={cn(
        "s-card group relative flex h-full flex-col overflow-hidden border transition duration-500 hover:-translate-y-1",
        card,
        variant === "dark" ? "border-[var(--s-line)] bg-[var(--s-soft)] hover:border-[var(--s-accent)] hover:shadow-[0_0_0_1px_var(--s-accent),0_20px_50px_-20px_var(--s-accent)]" : "border-[var(--s-line)] bg-[var(--s-bg)] hover:shadow-lift",
      )}
    >
      <Link href={href} className={cn("relative block overflow-hidden bg-[var(--s-soft)]", variant === "dense" ? "aspect-[4/3]" : "s-img aspect-square")}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={p.image_path} alt={p.name} loading="lazy" className="size-full object-cover transition duration-700 group-hover:scale-110" />
        {off > 0 && <span className="absolute left-3 top-3 rounded-md bg-[var(--s-accent)] px-2 py-0.5 text-[11px] font-bold text-[var(--s-on-accent)]">-{off}%</span>}
        {variant === "dense" && p.pack_name && <span className="absolute right-3 top-3 rounded-md bg-black/70 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur">{p.pack_name}</span>}
      </Link>
      <div className={cn("flex flex-1 flex-col gap-1", variant === "dense" ? "p-3" : "p-4")}>
        {p.category_name && <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--s-muted)]">{p.category_name}</p>}
        <Link href={href} className="line-clamp-2 text-[14px] font-semibold leading-snug">{p.name}</Link>
        <div className="mt-auto flex items-end justify-between gap-2 pt-2">
          <div>
            <p className="text-[16px] font-bold tabular-nums">{formatINR(p.price)}</p>
            {off > 0 && <p className="text-[12px] text-[var(--s-muted)] line-through">{formatINR(p.reg_price)}</p>}
          </div>
          <button onClick={addIt} className={cn("grid size-10 place-items-center bg-[var(--s-accent)] text-[var(--s-on-accent)] transition hover:scale-110 active:scale-95", pill === "rounded-none" ? "rounded-none" : "rounded-full")} aria-label={`Add ${p.name} to cart`}>
            <ShoppingBag className="size-4" />
          </button>
        </div>
      </div>
    </article>
  );
}

/* ── Buy box on the in-store product page ─────────────────────────────────────────────── */
export function StoreBuyBox({ p, pill, stock }: { p: Pick<ProductCardData, "id" | "name" | "price" | "image_path" | "seller_name">; pill: string; stock: number }) {
  const { add } = useCart();
  const { toast } = useToast();
  const router = useRouter();
  const [qty, setQty] = useState(1);
  const item = { id: p.id, name: p.name, price: toNumber(p.price), image: p.image_path, seller: p.seller_name };
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <div className={cn("flex h-12 items-center border border-[var(--s-line)]", pill)}>
          <button onClick={() => setQty((q) => Math.max(1, q - 1))} className="grid size-12 place-items-center" aria-label="Fewer">
            <Minus className="size-4" />
          </button>
          <span className="w-8 text-center font-semibold tabular-nums">{qty}</span>
          <button onClick={() => setQty((q) => Math.min(Math.max(1, stock), q + 1))} className="grid size-12 place-items-center" aria-label="More">
            <Plus className="size-4" />
          </button>
        </div>
        <span className="text-[13px] text-[var(--s-muted)]">{stock > 0 ? (stock < 10 ? `Only ${stock} left` : "In stock · ships in 24 h") : "Out of stock"}</span>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <button
          disabled={stock <= 0}
          onClick={() => {
            add(item, qty);
            toast({ kind: "success", title: "Added to cart", body: `${qty} × ${p.name}` });
          }}
          className={cn("flex h-13 items-center justify-center gap-2 border border-[var(--s-ink)] py-3.5 text-[15px] font-semibold transition hover:bg-[var(--s-ink)] hover:text-[var(--s-bg)] disabled:opacity-40", pill)}
        >
          <ShoppingBag className="size-4" /> Add to cart
        </button>
        <button
          disabled={stock <= 0}
          onClick={() => {
            add(item, qty);
            router.push("/checkout");
          }}
          className={cn("flex h-13 items-center justify-center gap-2 bg-[var(--s-accent)] py-3.5 text-[15px] font-semibold text-[var(--s-on-accent)] transition hover:brightness-110 disabled:opacity-40", pill)}
        >
          <Zap className="size-4" /> Buy now
        </button>
      </div>
    </div>
  );
}

/* ── Owner tools: slim bar, welcome toast, change-design sheet ────────────────────────── */
export type TemplateLite = { slug: string; name: string; description: string | null; preview_image: string | null; category: string | null; is_premium: number };

export function OwnerTools({ slug, current, templates }: { slug: string; current: string; templates: TemplateLite[] }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [picking, setPicking] = useState<string | null>(null);
  const { toast } = useToast();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const welcomed = useRef(false);

  useEffect(() => {
    if (welcomed.current || params.get("welcome") !== "1") return;
    welcomed.current = true;
    // No cleanup on purpose: stripping ?welcome from the URL re-runs this effect and must not cancel the toast.
    setTimeout(() => {
      toast({
        kind: "success",
        title: "Your storefront is live — do you like this design?",
        body: "You can switch to another look in one tap, any time.",
        sticky: true,
        actions: [
          { label: "Love it", onClick: () => router.push("/engine") },
          { label: "Change design", onClick: () => setOpen(true) },
        ],
      });
      router.replace(pathname, { scroll: false });
    }, 700);
  }, [params, pathname, router, toast]);

  const choose = (t: TemplateLite) => {
    if (t.slug === current) return;
    setPicking(t.slug);
    start(async () => {
      const res = await changeDesignAction(slug, t.slug);
      setPicking(null);
      if (res.ok) {
        toast({ kind: "success", title: `Design changed to ${res.name}`, body: "Your customers see the new look right away." });
        router.refresh();
      } else toast({ kind: "error", title: "Couldn't change the design", body: res.error });
    });
  };

  const copy = async () => {
    const url = `${window.location.origin}/store/${slug}`;
    try {
      await navigator.clipboard.writeText(url);
      toast({ kind: "success", title: "Link copied", body: url });
    } catch {
      toast({ kind: "info", title: "Your store link", body: url });
    }
  };

  return (
    <>
      <div className="relative z-30 bg-ink font-sans text-white">
        <div className="mx-auto flex max-w-[1560px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 text-[12px] sm:px-6 lg:px-8">
          <span className="flex items-center gap-2">
            <span className="size-2 animate-pulse rounded-full bg-ok" /> <span className="hidden sm:inline">You&apos;re viewing your</span> Live store
          </span>
          <span className="hidden font-mono text-white/50 md:inline">/store/{slug}</span>
          <span className="ml-auto flex flex-wrap items-center gap-1.5">
            <Link href="/engine/storefront" className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 font-semibold transition hover:bg-white/20">
              <SquarePen className="size-3.5" /> <span className="hidden sm:inline">Edit in Engine</span>
            </Link>
            <button onClick={() => setOpen(true)} className="flex items-center gap-1.5 rounded-full bg-gradient-to-r from-brand to-glow px-3 py-1.5 font-semibold transition hover:brightness-110">
              <Paintbrush className="size-3.5" /> Change design
            </button>
            <button onClick={copy} className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 font-semibold transition hover:bg-white/20">
              <Link2 className="size-3.5" /> <span className="hidden sm:inline">Share link</span>
            </button>
          </span>
        </div>
      </div>

      {/* font/colour reset: the sheet lives inside the themed store tree */}
      <div className="font-sans text-ink">
      <Sheet open={open} onClose={() => setOpen(false)} title="Choose your storefront design">
        <div className="space-y-3 p-4">
          <p className="flex items-center gap-2 text-[13px] text-muted">
            <Sparkles className="size-4 text-brand" /> Same products, same link — only the look changes.
          </p>
          {templates.map((t) => {
            const isCurrent = t.slug === current;
            return (
              <button
                key={t.slug}
                onClick={() => choose(t)}
                disabled={pending}
                className={cn("group flex w-full gap-3 overflow-hidden rounded-2xl border p-2 text-left transition", isCurrent ? "border-brand ring-2 ring-brand" : "border-line hover:border-ink/30 hover:shadow-card")}
              >
                <span className="relative block h-24 w-32 shrink-0 overflow-hidden rounded-xl bg-mist">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={t.preview_image ?? ""} alt="" className="size-full object-cover transition duration-500 group-hover:scale-110" loading="lazy" />
                </span>
                <span className="min-w-0 flex-1 py-1">
                  <span className="flex items-center gap-2">
                    <span className="font-display text-lg font-bold">{t.name}</span>
                    {t.is_premium === 1 && (
                      <span className="flex items-center gap-1 rounded-full bg-gold/20 px-2 py-0.5 text-[10px] font-bold text-[#8a5a00]">
                        <Crown className="size-3" /> Premium
                      </span>
                    )}
                  </span>
                  <span className="mt-0.5 line-clamp-2 block text-[13px] text-muted">{t.description}</span>
                  <span className="mt-2 inline-flex items-center gap-1 text-[12px] font-semibold text-brand">
                    {isCurrent ? (
                      <>
                        <Check className="size-3.5" /> Current design
                      </>
                    ) : picking === t.slug ? (
                      "Applying…"
                    ) : (
                      "Use this design →"
                    )}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </Sheet>
      </div>
    </>
  );
}
