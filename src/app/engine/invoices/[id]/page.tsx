import { engineGate } from "@/features/invoicing/pages/gate";
import { InvoiceDetailPage } from "@/features/invoicing/pages/InvoiceDetail";
export const metadata = { title: "Bill" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return engineGate(`/engine/invoices/${id}`, (access) => <InvoiceDetailPage access={access} id={Number(id)} />);
}
