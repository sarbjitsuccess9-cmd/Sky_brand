import { engineGate } from "@/features/invoicing/pages/gate";
import { EditInvoicePage } from "@/features/invoicing/pages/EditInvoice";
export const metadata = { title: "Edit bill" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return engineGate(`/engine/invoices/${id}/edit`, (access) => <EditInvoicePage access={access} id={Number(id)} />);
}
