import { adminGate } from "@/features/invoicing/pages/gate";
import { InvoiceDetailPage } from "@/features/invoicing/pages/InvoiceDetail";
export const metadata = { title: "Bill" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return adminGate(`/admin/invoices/${id}`, (access) => <InvoiceDetailPage access={access} id={Number(id)} />);
}
