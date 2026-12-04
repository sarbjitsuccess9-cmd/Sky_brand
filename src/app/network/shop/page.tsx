import Link from "next/link";
import { requireRole } from "@/lib/session";
import { one } from "@/lib/db";
import { shopProducts } from "@/features/mlm/queries";
import { ShopClient } from "@/features/mlm/components/ShopClient";
import { PageTitle } from "@/features/mlm/components/ui";

export const metadata = { title: "Network shop" };

export default async function NetworkShop({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string }> }) {
  const s = await requireRole("network", "/network/shop");
  const sp = await searchParams;
  const kind = sp.tab === "repurchase" ? "repurchase" : "mlm";
  const [products, m] = await Promise.all([
    shopProducts(kind, sp.q ?? ""),
    one<{ name: string; mobile: string; address_line1: string | null; city: string | null; state: string | null; pincode: string | null }>(
      "SELECT name, mobile, address_line1, city, state, pincode FROM m_vendor_list WHERE id = ?",
      [s.uid],
    ),
  ]);
  return (
    <>
      <PageTitle eyebrow="Network shop" title={kind === "mlm" ? "Products that grow" : "Restock in bulk,"} accent={kind === "mlm" ? "your legs." : "keep selling."}>
        <form className="flex h-11 items-center rounded-full border border-white/15 bg-white/5 px-4">
          <input type="hidden" name="tab" value={kind} />
          <input name="q" defaultValue={sp.q ?? ""} placeholder="Search products" className="w-44 bg-transparent text-[14px] outline-none placeholder:text-white/40" />
        </form>
      </PageTitle>
      <div className="mb-5 flex gap-2">
        {[
          { k: "mlm", l: "MLM products", d: "Kits, combos, single products & services" },
          { k: "repurchase", l: "Repurchase (MOQ)", d: "Bulk B2B packs at trade price" },
        ].map((t) => (
          <Link key={t.k} href={`/network/shop?tab=${t.k}`} className={`rounded-2xl border px-4 py-3 transition ${kind === t.k ? "border-glow bg-glow/10" : "border-white/10 bg-white/5 hover:border-white/30"}`}>
            <p className="text-[14px] font-bold">{t.l}</p>
            <p className="text-[12px] text-white/55">{t.d}</p>
          </Link>
        ))}
      </div>
      <ShopClient
        kind={kind}
        products={products}
        me={{ name: m?.name ?? "", phone: m?.mobile ?? "", address: m?.address_line1 ?? "", city: m?.city ?? "", state: m?.state ?? "", pincode: m?.pincode ?? "" }}
      />
    </>
  );
}
