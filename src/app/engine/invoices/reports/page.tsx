import { engineInvoicing } from "@/features/invoicing/owner";
import { ReportsPage } from "@/features/invoicing/reports/ReportsPage";
import { UpgradePreview } from "@/features/invoicing/reports/ui/UpgradePreview";

export const metadata = { title: "Invoice reports" };

// GST summary (GSTR-1), GSTR-3B totals, sales register, collections, customer ledger — with CSV / Excel / print.
export default async function EngineInvoiceReports({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const a = await engineInvoicing("/engine/invoices/reports");
  if (!a.allowed) return <UpgradePreview what="Invoice reports" />;
  return <ReportsPage owner={a.owner} base="/engine/invoices" searchParams={await searchParams} />;
}
