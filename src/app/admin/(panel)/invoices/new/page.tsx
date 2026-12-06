import { adminGate } from "@/features/invoicing/pages/gate";
import { NewInvoicePage } from "@/features/invoicing/pages/NewInvoice";
export const metadata = { title: "New bill" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  return adminGate("/admin/invoices/new", (access) => <NewInvoicePage access={access} sp={sp} />);
}
