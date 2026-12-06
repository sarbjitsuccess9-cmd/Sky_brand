import Link from "next/link";
import { cn } from "@/lib/utils";

export type InvTab = "bills" | "new" | "products" | "customers" | "designs" | "settings" | "catalog";

/** Sub-navigation shared by every invoicing screen (Engine and Admin). */
export function InvoicingTabs({ base, active, admin = false }: { base: string; active: InvTab; admin?: boolean }) {
  const items: { id: InvTab; label: string; href: string }[] = [
    { id: "bills", label: "All bills", href: base },
    { id: "new", label: "New bill", href: `${base}/new` },
    { id: "products", label: "Products", href: `${base}/products` },
    { id: "customers", label: "Customers", href: `${base}/customers` },
    { id: "designs", label: "Designs", href: `${base}/designs` },
    ...(admin ? [{ id: "catalog" as const, label: "Catalogue", href: `${base}/catalog` }] : []),
    { id: "settings", label: "Settings", href: `${base}/settings` },
  ];
  return (
    <nav className="no-scrollbar -mx-1 mb-5 flex gap-1 overflow-x-auto px-1" aria-label="Bill generator">
      {items.map((t) => (
        <Link key={t.id} href={t.href} className={cn("whitespace-nowrap rounded-full px-3.5 py-2 text-[13px] font-semibold transition", active === t.id ? "bg-ink text-white" : "bg-mist text-muted hover:text-ink")}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
