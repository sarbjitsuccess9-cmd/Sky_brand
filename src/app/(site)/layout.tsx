import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { MobileTabBar } from "@/components/layout/HeaderClient";
import { SessionProvider } from "@/components/layout/SessionIsland";
import { MaintenanceGate } from "@/features/appConfig/components/MaintenanceGate";
import { CartProvider } from "@/features/cart/CartProvider";
import { SmoothScroll } from "@/components/motion/Motion";
import { getAppConfig } from "@/features/appConfig/queries";
import { dynamicIfNoDb } from "@/lib/publicCache";
import { SeoHead, SiteJsonLd } from "@/features/seo/jsonld";
import { MaintenanceScreen } from "@/features/appConfig/components/MaintenanceScreen";

// Public website shell: header (US/YOU switch, search, categories), footer, phone tab bar.
// Admin → App settings can put the whole site in maintenance (staff still get through) and change the phone tab bar.
//
// This layout must NOT read cookies/headers: public pages are generated once and shared (ISR). Who is signed in (account menu, bell,
// staff bypass of maintenance) is filled in by the browser — see components/layout/SessionIsland.tsx and /api/me.
export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  await dynamicIfNoDb(); // build without a database → these pages render on request instead of failing the build
  const config = await getAppConfig();
  const shell = (
    <>
      <SeoHead />
      <SiteJsonLd />
      <SmoothScroll />
      <SiteHeader />
      <main className="min-h-[60vh]">{children}</main>
      <SiteFooter />
      <MobileTabBar items={config.tabbar} />
    </>
  );
  return (
    <CartProvider>
      <SessionProvider>
        {/* Flag read before first paint so a signed-in member never sees a flash of the "Sign in" link (see globals.css [data-guest]). */}
        <script dangerouslySetInnerHTML={{ __html: "try{/(?:^|;\\s*)sky_u=/.test(document.cookie)&&document.documentElement.setAttribute('data-u','')}catch(e){}" }} />
        {config.maintenance.site ? (
          <MaintenanceGate screen={<MaintenanceScreen m={config.maintenance} support={config.support} />}>{shell}</MaintenanceGate>
        ) : (
          shell
        )}
      </SessionProvider>
    </CartProvider>
  );
}
