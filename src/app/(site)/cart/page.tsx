import type { Metadata } from "next";
import { listProducts } from "@/features/catalog/queries";
import { ProductCard } from "@/features/catalog/components/ProductCard";
import { CartView } from "@/features/shop/components/CartView";
import { Carousel } from "@/components/ui/Interactive";

export const metadata: Metadata = { title: "Your cart", robots: { index: false, follow: true } };

export default async function CartPage() {
  const picks = await listProducts({ flag: "trending", sort: "rating", limit: 12 });
  return (
    <div className="pb-28 lg:pb-0">
      <section className="wrap pt-6 sm:pt-10">
        <p className="eyebrow text-brand">Step 1 of 3 · Cart</p>
        <h1 className="mt-1 font-display text-3xl font-extrabold tracking-[-0.03em] sm:text-5xl">
          Your cart, <span className="font-serif font-normal italic text-brand">almost yours.</span>
        </h1>
        <div className="mt-6 sm:mt-8">
          <CartView />
        </div>
      </section>
      <section className="wrap py-14">
        <h2 className="mb-4 font-display text-2xl font-bold tracking-tight">Shoppers also added</h2>
        <Carousel slideClass="basis-[46%] sm:basis-1/3 lg:basis-1/5 xl:basis-1/6" gap="gap-3 sm:gap-4">
          {picks.map((p) => (
            <ProductCard key={p.id} p={p} />
          ))}
        </Carousel>
      </section>
    </div>
  );
}
