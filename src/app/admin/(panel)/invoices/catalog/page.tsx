import { adminGate } from "@/features/invoicing/pages/gate";
import { CatalogPage } from "@/features/invoicing/pages/Lists";
export const metadata = { title: "Default catalogue" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  return adminGate("/admin/invoices/catalog", (access) => <CatalogPage access={access} sp={sp} />);
}
