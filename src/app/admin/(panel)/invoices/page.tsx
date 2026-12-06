import { Suspense } from "react";
import { BillsData } from "@/features/invoicing/reports/BillsData";
import { DashboardSkeleton } from "@/features/invoicing/reports/ui/BillsDashboard";
import { adminInvoicing } from "@/features/invoicing/owner";

export const metadata = { title: "Bills" };

// Company bills (owner = admin/0) with the same dashboard. Staff can flip "All owners" to read every owner's bills.
export default async function AdminBillsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const a = await adminInvoicing("/admin/invoices");
  const sp = await searchParams;
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <BillsData owner={a.owner} isStaff searchParams={sp} />
    </Suspense>
  );
}
