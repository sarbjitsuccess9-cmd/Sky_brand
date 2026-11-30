import Link from "next/link";
import { listMarketplaceCategories } from "@/features/admin/queries";
import { PageHeader } from "@/features/admin/components/AdminUI";
import { AddPanel, CategoryDelete, CategoryForm } from "@/features/admin/components/ContentForms";
import { Badge } from "@/components/ui/Bits";
import { idSlug } from "@/lib/format";

export const metadata = { title: "Categories" };

export default async function CategoriesPage() {
  const cats = await listMarketplaceCategories();
  return (
    <div>
      <PageHeader title="Marketplace categories" description={`${cats.length} categories shown in the mega menu, shop filters and home rails. Entrepreneurs' private categories live in their Engine.`} />
      <AddPanel title="Add a category">
        <CategoryForm />
      </AddPanel>
      <div className="grid gap-3 lg:grid-cols-2 2xl:grid-cols-3">
        {cats.map((c) => (
          <article key={c.id} className={`rounded-2xl border bg-white p-4 ${c.status ? "border-line" : "border-dashed border-line opacity-75"}`}>
            <div className="mb-3 flex items-center justify-between gap-2">
              <Link href={`/shop/category/${idSlug(c.id, c.name)}`} target="_blank" className="truncate text-[13px] font-semibold hover:text-brand">
                {c.name}
              </Link>
              <div className="flex shrink-0 items-center gap-1">
                <Badge tone="muted">{c.products} products</Badge>
                {!c.status && <Badge tone="warn">Hidden</Badge>}
                <CategoryDelete id={c.id} />
              </div>
            </div>
            <CategoryForm c={c} />
          </article>
        ))}
      </div>
    </div>
  );
}
