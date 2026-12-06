import { engineInvoicing } from "@/features/invoicing/owner";
import { listRecurring } from "@/features/invoicing/reports/recurring";
import { RecurringManager } from "@/features/invoicing/reports/ui/RecurringManager";
import { UpgradePreview } from "@/features/invoicing/reports/ui/UpgradePreview";

export const metadata = { title: "Recurring bills" };

export default async function EngineRecurring() {
  const a = await engineInvoicing("/engine/invoices/reports/recurring");
  if (!a.allowed) return <UpgradePreview what="Recurring bills" />;
  return <RecurringManager rows={await listRecurring(a.owner)} role="entrepreneur" />;
}
