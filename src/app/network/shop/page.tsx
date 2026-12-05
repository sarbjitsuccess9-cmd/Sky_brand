import Link from "next/link";
import { requireRole } from "@/lib/session";
import { one } from "@/lib/db";
import { shopProducts } from "@/features/mlm/queries";
import { ShopClient } from "@/features/mlm/components/ShopClient";
import { PageTitle } from "@/features/mlm/components/ui";

export const metadata = { title: "Network shop" };

export default async function NetworkShop({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const s = await requireRole("network", "/network/shop");
  const sp = await searchParams;
  const [products, m] = await Promise.all([
    shopProducts("mlm", sp.q ?? ""),
    one<{ name: string; mobile: string; address_line1: string | null; city: string | null; state: string | null; pincode: string | null }>(
      "SELECT name, mobile, address_line1, city, state, pincode FROM m_vendor_list WHERE id = ?",
      [s.uid],
    ),
  ]);
  return (
    <>
      <PageTitle eyebrow="Network shop" title="Products that grow" accent="your legs.">
        <form className="flex h-11 items-center rounded-full border border-white/15 bg-white/5 px-4">
          <input name="q" defaultValue={sp.q ?? ""} placeholder="Search products" className="w-44 bg-transparent text-[14px] outline-none placeholder:text-white/40" />
        </form>
      </PageTitle>
      <div className="mb-5 flex flex-wrap gap-2">
        {[
          { href: "/network/shop", l: "MLM products", d: "Kits, combos, singles", on: true },
          { href: "/network/services", l: "Services", d: "Work with our team", on: false },
          { href: "/network/franchise", l: "Franchise & inventory", d: "Open a store, stock up", on: false },
          { href: "/network/purchases", l: "My purchases", d: "Bought for myself", on: false },
          { href: "/network/coupons", l: "Team coupons", d: "Leaders reward their team", on: false },
        ].map((t) => (
          <Link key={t.href} href={t.href} className={`rounded-2xl border px-4 py-3 transition ${t.on ? "border-glow bg-glow/10" : "border-white/10 bg-white/5 hover:border-white/30"}`}>
            <p className="text-[14px] font-bold">{t.l}</p>
            <p className="text-[12px] text-white/55">{t.d}</p>
          </Link>
        ))}
      </div>
      <ShopClient
        kind="mlm"
        products={products}
        me={{ name: m?.name ?? "", phone: m?.mobile ?? "", address: m?.address_line1 ?? "", city: m?.city ?? "", state: m?.state ?? "", pincode: m?.pincode ?? "" }}
      />
    </>
  );
}
