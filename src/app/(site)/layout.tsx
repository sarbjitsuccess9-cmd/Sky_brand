import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { MobileTabBar } from "@/components/layout/HeaderClient";
import { CartProvider } from "@/features/cart/CartProvider";
import { SmoothScroll } from "@/components/motion/Motion";

// Public website shell: header (US/YOU switch, search, categories), footer, phone tab bar.
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <CartProvider>
      <SmoothScroll />
      <SiteHeader />
      <main className="min-h-[60vh]">{children}</main>
      <SiteFooter />
      <MobileTabBar />
    </CartProvider>
  );
}
