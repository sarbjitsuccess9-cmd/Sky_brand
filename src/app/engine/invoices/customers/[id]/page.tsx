import { engineGate } from "@/features/invoicing/pages/gate";
import { CustomerDetailPage } from "@/features/invoicing/pages/CustomerDetail";

export const metadata = { title: "Customer" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return engineGate(`/engine/invoices/customers/${id}`, (access) => <CustomerDetailPage access={access} id={Number(id)} />);
}
