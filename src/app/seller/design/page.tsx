import { Palette } from "lucide-react";
import { getSeller } from "@/features/seller/identity";
import { Card, EmptyState, PageHeader } from "@/features/seller/ui/kit";
import { myProductOptions } from "@/features/seller/ads/products";
import { listDesigns } from "@/features/seller/design/queries";
import { DesignStudio } from "@/features/seller/design/components/DesignStudio";
import { DesignLibrary } from "@/features/seller/design/components/DesignLibrary";

export const metadata = { title: "Design studio · Seller Hub" };

export default async function DesignPage() {
  const seller = await getSeller();
  const [products, designs] = await Promise.all([myProductOptions(seller, 60), listDesigns(seller)]);
  // Only same-origin images can be drawn and exported from the canvas.
  const local = products.filter((p) => p.image.startsWith("/")).map((p) => ({ id: p.id, name: p.name, image: p.image }));

  return (
    <>
      <PageHeader
        eyebrow="Design studio"
        title="Make product art that stops the scroll"
        subtitle="Put your brand on a t-shirt, mug, box or bottle — or dress up a product photo with text and badges. Save it straight to your listing."
      />
      <DesignStudio products={local} shop={seller.shop} />
      <Card className="mt-6" title="Your designs" subtitle={`${designs.length} saved`}>
        {designs.length ? (
          <DesignLibrary designs={designs} />
        ) : (
          <EmptyState icon={<Palette className="size-6" />} title="Nothing saved yet" body="Designs you save appear here, ready to download or reuse." />
        )}
      </Card>
    </>
  );
}
