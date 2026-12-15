import type { Metadata } from "next";
import { Nunito_Sans } from "next/font/google";
import { cookies } from "next/headers";
import { getSeller } from "@/features/seller/identity";
import { listNotifications } from "@/features/seller/notifications";
import { shellCounts, unreadNotifications } from "@/features/seller/queries";
import { SellerShell } from "@/features/seller/shell/SellerShell";
import { RunningAds } from "@/features/seller/ads/components/RunningAds";
import { PlanExpiryBanner } from "@/features/coupons/components/PlanExpiryBanner"; // PX (renders nothing for sellers: no timed plan)
import "./seller.css";

// Seller Hub font (Phoenix uses Nunito Sans).
const nunito = Nunito_Sans({ subsets: ["latin"], variable: "--font-nunito", display: "swap" });

export const metadata: Metadata = { title: { default: "Seller Hub", template: "%s · Seller Hub" }, robots: { index: false } };


export default async function SellerLayout({ children }: { children: React.ReactNode }) {
  const seller = await getSeller();
  // Theme saved by the dark/light switch (SellerShell) — applied on the server, so dark-mode sellers never see a light flash.
  const dark = (await cookies()).get("sky-seller-theme")?.value === "dark";
  const [notifications, unread, counts] = await Promise.all([listNotifications(seller), unreadNotifications(seller), shellCounts(seller)]);
  const badges = {
    "/seller/orders": counts.pendingOrders,
    "/seller/inventory": counts.lowStock,
    "/seller/returns": counts.openReturns,
    "/seller/reviews": counts.unreplied,
  };
  return (
    <div id="seller-root" className={`seller-root ${nunito.variable}${dark ? " dark" : ""}`} suppressHydrationWarning>
      <SellerShell
        seller={{ name: seller.name, shop: seller.shop, email: seller.email, avatar: seller.avatar, role: seller.role }}
        notifications={notifications}
        unread={unread}
        badges={badges}
        aside={<RunningAds />}
      >
        <PlanExpiryBanner role={seller.role} id={seller.id} />
        {children}
      </SellerShell>
    </div>
  );
}
