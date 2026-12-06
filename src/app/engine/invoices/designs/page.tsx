import { engineGate } from "@/features/invoicing/pages/gate";
import { DesignsPage } from "@/features/invoicing/pages/Lists";
export const metadata = { title: "Bill designs" };

export default async function Page() {
  return engineGate("/engine/invoices/designs", (access) => <DesignsPage access={access} />);
}
