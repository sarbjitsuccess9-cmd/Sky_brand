import { Suspense } from "react";
import { BillsData } from "@/features/invoicing/reports/BillsData";
import { DashboardSkeleton } from "@/features/invoicing/reports/ui/BillsDashboard";
import { UpgradePreview } from "@/features/invoicing/reports/ui/UpgradePreview";
import { engineInvoicing } from "@/features/invoicing/owner";

export const metadata = { title: "All bills" };

// ALL BILLS — dashboard, charts, filters, table, ageing, trash. Docs: docs/modules/invoicing-reports.md
export default async function AllBillsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const a = await engineInvoicing("/engine/invoices");
  if (!a.allowed) return <UpgradePreview />;
  const sp = await searchParams;
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <BillsData owner={a.owner} isStaff={false} searchParams={sp} />
    </Suspense>
  );
}
