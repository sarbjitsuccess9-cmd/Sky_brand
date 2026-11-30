import { getEngine, myCategories } from "@/features/engine/shared/context";
import { PageHeader } from "@/features/engine/shared/ui";
import { ProductForm } from "@/features/engine/products/ProductForm";
import { TAX_RATES } from "@/features/engine/products/queries";
import { ButtonLink } from "@/components/ui/Button";

export const metadata = { title: "New product" };

export default async function NewProductPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { me } = await getEngine();
  const categories = await myCategories(me.id);
  return (
    <>
      <PageHeader eyebrow="Build · Products" title="Add a product" description="A clear photo, an honest name and a fair price. You can refine everything later." actions={<ButtonLink href="/engine/products" variant="outline">Cancel</ButtonLink>} />
      <ProductForm categories={categories} taxRates={TAX_RATES} initial={{ name: sp.name ?? "", description: sp.desc ?? "", status: sp.draft ? 0 : 1 }} />
    </>
  );
}
