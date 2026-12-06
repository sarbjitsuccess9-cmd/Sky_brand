import { adminInvoicing } from "@/features/invoicing/owner";
import { ReportsPage } from "@/features/invoicing/reports/ReportsPage";

export const metadata = { title: "Invoice reports" };

export default async function AdminInvoiceReports({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const a = await adminInvoicing("/admin/invoices/reports");
  return <ReportsPage owner={a.owner} base="/admin/invoices" searchParams={await searchParams} />;
}
