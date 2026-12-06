import { adminGate } from "@/features/invoicing/pages/gate";
import { ProductsPage } from "@/features/invoicing/pages/Lists";
export const metadata = { title: "Bill products" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  return adminGate("/admin/invoices/products", (access) => <ProductsPage access={access} sp={sp} />);
}
