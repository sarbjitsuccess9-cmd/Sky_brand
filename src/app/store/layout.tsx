import { CartProvider } from "@/features/cart/CartProvider";
import "@/features/storefront/storefront.css";

// Entrepreneur storefronts: no Sky site chrome — each store renders its own header/footer per template.
export default function StoreLayout({ children }: { children: React.ReactNode }) {
  return <CartProvider>{children}</CartProvider>;
}
