import type { Metadata } from "next";
import { WishlistView } from "@/features/shop/components/WishlistView";

export const metadata: Metadata = { title: "Wishlist" };

export default function WishlistPage() {
  return (
    <div>
      <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em] sm:text-4xl">
        Saved for <span className="font-serif font-normal italic text-brand">later.</span>
      </h1>
      <p className="mt-1 text-[15px] text-muted">Prices update live — we&apos;ll show you when something drops.</p>
      <div className="mt-6">
        <WishlistView />
      </div>
    </div>
  );
}
