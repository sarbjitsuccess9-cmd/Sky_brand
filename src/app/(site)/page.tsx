import { listProducts } from "@/features/catalog/queries";
import { ProductCard } from "@/features/catalog/components/ProductCard";

// Placeholder — replaced by the full home page.
export default async function HomePage() {
  const products = await listProducts({ flag: "trending", limit: 8 });
  return (
    <div className="wrap py-10">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {products.map((p) => (
          <ProductCard key={p.id} p={p} />
        ))}
      </div>
    </div>
  );
}
