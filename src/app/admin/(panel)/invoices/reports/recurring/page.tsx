import { adminInvoicing } from "@/features/invoicing/owner";
import { listRecurring } from "@/features/invoicing/reports/recurring";
import { RecurringManager } from "@/features/invoicing/reports/ui/RecurringManager";

export const metadata = { title: "Recurring bills" };

export default async function AdminRecurring() {
  const a = await adminInvoicing("/admin/invoices/reports/recurring");
  return <RecurringManager rows={await listRecurring(a.owner)} role="admin" />;
}
