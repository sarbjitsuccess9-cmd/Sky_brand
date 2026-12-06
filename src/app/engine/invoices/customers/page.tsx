import { engineGate } from "@/features/invoicing/pages/gate";
import { CustomersPage } from "@/features/invoicing/pages/Lists";
export const metadata = { title: "Bill customers" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  return engineGate("/engine/invoices/customers", (access) => <CustomersPage access={access} sp={sp} />);
}
