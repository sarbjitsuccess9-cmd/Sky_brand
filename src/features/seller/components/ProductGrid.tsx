import Link from "next/link";
import { Eye, TrendingUp } from "lucide-react";
import { formatINR, toNumber } from "@/lib/format";
import { Badge, Thumb } from "../ui/kit";

export type GridProduct = {
  id: number;
  name: string;
  image_path: string | null;
  price: string;
  stock: string;
  status: number;
  total_views: number;
  units: number;
  revenue: number;
};

export function ProductGrid({ products, threshold }: { products: GridProduct[]; threshold: number }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-4">
      {products.map((p) => {
        const stock = Math.round(toNumber(p.stock));
        return (
          <li key={p.id}>
            <Link href={`/seller/products/${p.id}`} className="ph-card group block overflow-hidden transition-transform duration-300 hover:-translate-y-1">
              <div className="relative aspect-[4/3] overflow-hidden" style={{ background: "var(--phoenix-gray-100)" }}>
                <div className="size-full transition-transform duration-500 group-hover:scale-105">
                  <Thumb src={p.image_path} fill rounded="rounded-none" alt={p.name} />
                </div>
                <div className="absolute left-2 top-2 flex gap-1">
                  {Number(p.status) === 0 && <Badge tone="secondary" className="ph-badge-solid">Hidden</Badge>}
                  {stock <= 0 ? <Badge tone="danger" className="ph-badge-solid">Out of stock</Badge> : stock < threshold ? <Badge tone="warning" className="ph-badge-solid">{stock} left</Badge> : null}
                </div>
              </div>
              <div className="p-3">
                <p className="ph-strong line-clamp-1 text-[13.5px] font-bold">{p.name}</p>
                <p className="ph-primary mt-0.5 text-[15px] font-extrabold tabular-nums">{formatINR(p.price)}</p>
                <div className="ph-muted mt-2 flex items-center justify-between text-[11.5px]">
                  <span className="inline-flex items-center gap-1">
                    <TrendingUp className="size-3.5" /> {Number(p.units)} sold · {formatINR(p.revenue)}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Eye className="size-3.5" /> {Number(p.total_views).toLocaleString("en-IN")}
                  </span>
                </div>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
