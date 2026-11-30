import { CartProvider } from "@/features/cart/CartProvider";

// Entrepreneur storefronts: no Sky site chrome — each store renders its own header/footer per template.
export default function StoreLayout({ children }: { children: React.ReactNode }) {
  return <CartProvider>{children}</CartProvider>;
}
