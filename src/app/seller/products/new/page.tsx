import { getSeller } from "@/features/seller/identity";
import { marketplaceCategories, TAX_RATES } from "@/features/seller/products/queries";
import { ProductForm } from "@/features/seller/products/components/ProductForm";
import { LinkBtn, PageHeader } from "@/features/seller/ui/kit";

export const metadata = { title: "Add a product" };

export default async function NewSellerProduct() {
  const seller = await getSeller();
  const categories = await marketplaceCategories();
  return (
    <>
      <PageHeader
        eyebrow="Catalogue"
        title="Add a product"
        subtitle="Photos, a clear name, a fair price — that's 80% of a sale. You can set regions and courier charges right after."
        actions={<LinkBtn href="/seller/products" variant="phoenix">Back to products</LinkBtn>}
      />
      <ProductForm categories={categories} taxRates={TAX_RATES} sellerRole={seller.role} />
    </>
  );
}
