import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { homeFor } from "@/features/auth/userTypes";
import { AccountNav } from "@/features/shop/components/AccountNav";

// Shopper area. Other account types have their own home (Engine, Seller Hub, network, franchise, admin).
export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const s = await getSession();
  if (s && s.role !== "customer") redirect(homeFor(s.role));
  return (
    <div className="wrap pb-20 pt-6 sm:pt-10">
      <AccountNav />
      <div className="mt-6">{children}</div>
    </div>
  );
}
