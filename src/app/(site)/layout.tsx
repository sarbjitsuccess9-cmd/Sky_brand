import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { MobileTabBar } from "@/components/layout/HeaderClient";
import { CartProvider } from "@/features/cart/CartProvider";
import { SmoothScroll } from "@/components/motion/Motion";
import { getSession } from "@/lib/session";
import { getAppConfig } from "@/features/appConfig/queries";
import { SeoHead, SiteJsonLd } from "@/features/seo/jsonld";
import { MaintenanceScreen } from "@/features/appConfig/components/MaintenanceScreen";

// Public website shell: header (US/YOU switch, search, categories), footer, phone tab bar.
// Admin → App settings can put the whole site in maintenance (staff still get through) and change the phone tab bar.
export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [config, session] = await Promise.all([getAppConfig(), getSession()]);
  const staff = session?.role === "admin";
  if (config.maintenance.site && !staff) return <MaintenanceScreen m={config.maintenance} support={config.support} />;
  return (
    <CartProvider>
      <SeoHead />
      <SiteJsonLd />
      <SmoothScroll />
      {config.maintenance.site && staff && (
        <div className="bg-sale px-4 py-1.5 text-center text-[12px] font-semibold text-white">Maintenance mode is ON — visitors see the maintenance screen. Turn it off in Admin → App settings.</div>
      )}
      <SiteHeader />
      <main className="min-h-[60vh]">{children}</main>
      <SiteFooter />
      <MobileTabBar items={config.tabbar} />
    </CartProvider>
  );
}
