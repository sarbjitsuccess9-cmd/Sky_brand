import Link from "next/link";
import { AlertTriangle, Boxes, IndianRupee, PackageX } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatINR, toNumber } from "@/lib/format";
import { getSeller } from "@/features/seller/identity";
import { inventorySummary } from "@/features/seller/queries";
import { listProducts } from "@/features/seller/products/queries";
import { StockAdjust } from "@/features/seller/inventory/components/StockAdjust";
import { Badge, Card, EmptyState, LinkBtn, Meter, PageHeader, Stat, Table, Thumb } from "@/features/seller/ui/kit";

export const metadata = { title: "Inventory" };

export default async function SellerInventory({ searchParams }: { searchParams: Promise<{ filter?: string }> }) {
  const { filter = "all" } = await searchParams;
  const seller = await getSeller();
  const inv = await inventorySummary(seller);
  const rows = await listProducts(seller, { filter: filter === "low" ? "low" : filter === "out" ? "out" : undefined, threshold: inv.threshold });
  rows.sort((a, b) => toNumber(a.stock) - toNumber(b.stock));
  const max = Math.max(1, ...rows.map((r) => toNumber(r.stock)));

  return (
    <>
      <PageHeader
        eyebrow="Stock"
        title="Inventory"
        subtitle={`Low-stock alert at ${inv.threshold} units — change it in Settings.`}
        actions={<LinkBtn href="/seller/settings" variant="phoenix">Alert settings</LinkBtn>}
      />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Units in stock" value={inv.units.toLocaleString("en-IN")} icon={<Boxes className="size-5" />} />
        <Stat label="Stock value" value={formatINR(inv.value)} hint="at cost (or price)" icon={<IndianRupee className="size-5" />} tone="success" />
        <Stat label="Running low" value={inv.low} icon={<AlertTriangle className="size-5" />} tone="warning" />
        <Stat label="Out of stock" value={inv.out} icon={<PackageX className="size-5" />} tone="danger" />
      </div>
      <Card>
        <nav className="mb-3 flex gap-1.5">
          {[["all", "All"], ["low", "Low stock"], ["out", "Out of stock"]].map(([k, l]) => (
            <Link key={k} href={`/seller/inventory?filter=${k}`} className={cn("ph-btn ph-btn-sm", filter === k ? "ph-btn-primary" : "ph-btn-phoenix")}>{l}</Link>
          ))}
        </nav>
        {rows.length === 0 ? (
          <EmptyState icon={<Boxes className="size-6" />} title="Nothing to restock" body="Every product is above your alert level." />
        ) : (
          <Table>
            <thead>
              <tr><th>Product</th><th className="hidden md:table-cell">Level</th><th className="hidden lg:table-cell">Sold</th><th>Units</th></tr>
            </thead>
            <tbody>
              {rows.map((p) => {
                const st = Math.round(toNumber(p.stock));
                return (
                  <tr key={p.id}>
                    <td>
                      <Link href={`/seller/products/${p.id}`} className="flex items-center gap-3">
                        <Thumb src={p.image_path} size={40} />
                        <span className="min-w-0">
                          <span className="ph-strong block max-w-[16rem] truncate font-bold">{p.name}</span>
                          <span className="ph-muted text-[12px]">{p.sku}</span>
                        </span>
                      </Link>
                    </td>
                    <td className="hidden w-48 md:table-cell">
                      <div className="flex items-center gap-2">
                        <Meter value={st} max={max} tone={st <= 0 ? "danger" : st < inv.threshold ? "warning" : "success"} />
                        {st <= 0 ? <Badge tone="danger">Out</Badge> : st < inv.threshold ? <Badge tone="warning">Low</Badge> : null}
                      </div>
                    </td>
                    <td className="hidden tabular-nums lg:table-cell">{Number(p.sold)}</td>
                    <td><StockAdjust id={p.id} stock={st} /></td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
