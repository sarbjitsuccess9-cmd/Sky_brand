import { Tag } from "lucide-react";
import { getEngine } from "@/features/engine/shared/context";
import { PageHeader } from "@/features/engine/shared/ui";
import { listMyProducts } from "@/features/engine/products/queries";
import { PricingTable } from "@/features/engine/products/PricingTable";
import { EmptyState } from "@/components/ui/Bits";
import { ButtonLink } from "@/components/ui/Button";

export const metadata = { title: "Pricing" };

export default async function PricingPage() {
  const { me } = await getEngine();
  const products = await listMyProducts(me.id);
  return (
    <>
      <PageHeader
        eyebrow="Build · Pricing"
        title="Price for profit"
        description="Enter what each product really costs you (making + packaging + shipping + fees). We show the margin you keep as you type."
      />
      {products.length ? (
        <PricingTable
          initial={products.map((p) => ({
            id: p.id,
            name: p.name,
            image: p.image_path,
            price: p.price,
            mrp: p.reg_price,
            cost: p.cost_price === null ? "" : String(p.cost_price),
            sold: Number(p.sold),
          }))}
        />
      ) : (
        <EmptyState icon={<Tag className="size-5" />} title="No products to price yet" body="Add a product first, then come back to tune margins in bulk." action={<ButtonLink href="/engine/products/new">Add product</ButtonLink>} />
      )}
    </>
  );
}
