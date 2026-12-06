import { adminGate } from "@/features/invoicing/pages/gate";
import { DesignsPage } from "@/features/invoicing/pages/Lists";
export const metadata = { title: "Bill designs" };

export default async function Page() {
  return adminGate("/admin/invoices/designs", (access) => <DesignsPage access={access} />);
}
