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
import { WebMcp } from "@/features/agents/WebMcp";
import { IntentProvider } from "@/features/intent/IntentProvider";
import { INTENT_BOOT_SCRIPT } from "@/features/intent/boot";
import { orderCss } from "@/features/intent/config";
import { MaintenanceScreen } from "@/features/appConfig/components/MaintenanceScreen";
import { OccasionProvider } from "@/features/occasions/components/OccasionProvider";
import { OccasionBand, OccasionSplash } from "@/features/occasions/components/OccasionBand";
import { getSlice as getOccasionSlice } from "@/features/occasions/queries";

// Public website shell: header (US/YOU switch, search, categories), footer, phone tab bar.
// Admin → App settings can put the whole site in maintenance (staff still get through) and change the phone tab bar.
//
// This layout must NOT read cookies/headers: public pages are generated once and shared (ISR). Who is signed in (account menu, bell,
// staff bypass of maintenance) is filled in by the browser — see components/layout/SessionIsland.tsx and /api/me.
export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  await dynamicIfNoDb(); // build without a database → these pages render on request instead of failing the build
  const [config, occasions] = await Promise.all([getAppConfig(), getOccasionSlice()]); // Round 8 · O: the browser decides what is "today" (IST) from this small slice, so pages stay cached
  const shell = (
    <>
      <SeoHead />
      <SiteJsonLd />
      <SmoothScroll />
      <WebMcp />
      <SiteHeader />
      <OccasionBand />
      <main className="min-h-[60vh]">{children}</main>
      <SiteFooter />
      <MobileTabBar items={config.tabbar} />
      <OccasionSplash />
    </>
  );
  return (
    <CartProvider>
      <SessionProvider>
      <IntentProvider>
      <OccasionProvider slice={occasions}>
        {/* Flag read before first paint so a signed-in member never sees a flash of the "Sign in" link (see globals.css [data-guest]). */}
        <script dangerouslySetInnerHTML={{ __html: "try{/(?:^|;\\s*)sky_u=/.test(document.cookie)&&document.documentElement.setAttribute('data-u','')}catch(e){}" }} />
        {/* Intent (Round 8 · I): resolved from this browser's own storage before first paint; the CSS below is identical for everybody. */}
        <script dangerouslySetInnerHTML={{ __html: INTENT_BOOT_SCRIPT }} />
        <style dangerouslySetInnerHTML={{ __html: orderCss() }} />
        {config.maintenance.site ? (
          <MaintenanceGate screen={<MaintenanceScreen m={config.maintenance} support={config.support} />}>{shell}</MaintenanceGate>
        ) : (
          shell
        )}
      </OccasionProvider>
      </IntentProvider>
      </SessionProvider>
    </CartProvider>
  );
}
