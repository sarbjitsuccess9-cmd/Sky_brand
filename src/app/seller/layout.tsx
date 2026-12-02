import type { Metadata } from "next";
import { Nunito_Sans } from "next/font/google";
import { getSeller } from "@/features/seller/identity";
import { listNotifications } from "@/features/seller/notifications";
import { shellCounts, unreadNotifications } from "@/features/seller/queries";
import { SellerShell } from "@/features/seller/shell/SellerShell";
// TODO(F5b): enable once src/features/seller/ads/components/RunningAds.tsx exists.
// import { RunningAds } from "@/features/seller/ads/components/RunningAds";
import "./seller.css";

const nunito = Nunito_Sans({ subsets: ["latin"], variable: "--font-nunito", display: "swap" });

export const metadata: Metadata = { title: { default: "Seller Hub", template: "%s · Seller Hub" }, robots: { index: false } };

// Applies the saved theme before first paint (no light flash for dark-mode sellers).
const THEME_SCRIPT = `try{var r=document.currentScript.parentElement;if(localStorage.getItem("sky-seller-theme")==="dark")r.classList.add("dark")}catch(e){}`;

export default async function SellerLayout({ children }: { children: React.ReactNode }) {
  const seller = await getSeller();
  const [notifications, unread, counts] = await Promise.all([listNotifications(seller), unreadNotifications(seller), shellCounts(seller)]);
  const badges = {
    "/seller/orders": counts.pendingOrders,
    "/seller/inventory": counts.lowStock,
    "/seller/returns": counts.openReturns,
    "/seller/reviews": counts.unreplied,
  };
  return (
    <div id="seller-root" className={`seller-root ${nunito.variable}`} suppressHydrationWarning>
      <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      <SellerShell
        seller={{ name: seller.name, shop: seller.shop, email: seller.email, avatar: seller.avatar, role: seller.role }}
        notifications={notifications}
        unread={unread}
        badges={badges}
        aside={null}
      >
        {children}
      </SellerShell>
    </div>
  );
}
