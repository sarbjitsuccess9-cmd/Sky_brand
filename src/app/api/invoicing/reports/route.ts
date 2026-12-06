import type { NextRequest } from "next/server";
import { apiAuth, apiError, fileResponse, isRes, json } from "@/features/invoicing/reports/api";
import { reportCsv, reportXls, exportName } from "@/features/invoicing/reports/export";
import { buildReport } from "@/features/invoicing/reports/reportQueries";
import { isReportId } from "@/features/invoicing/reports/reportTypes";

export const dynamic = "force-dynamic";

/** GET /api/invoicing/reports?report=gstr1|gstr3b|liability|sales|collection|ledger&fy=2026|month=2026-11|quarter=1-4|from=&to=&customer=&format=json|csv|xls */
export async function GET(req: NextRequest) {
  const c = await apiAuth(req);
  if (isRes(c)) return c;
  const q = new URL(req.url).searchParams;
  const id = q.get("report") ?? "";
  if (!isReportId(id)) return apiError(400, "bad_report", "report must be gstr1, gstr3b, liability, sales, collection or ledger.");
  const date = (k: string) => (/^\d{4}-\d{2}-\d{2}$/.test(q.get(k) ?? "") ? q.get(k)! : undefined);
  const doc = await buildReport(c.scope, id, {
    from: date("from"), to: date("to"), fy: /^\d{4}$/.test(q.get("fy") ?? "") ? q.get("fy")! : undefined,
    month: /^\d{4}-\d{2}$/.test(q.get("month") ?? "") ? q.get("month")! : undefined, quarter: /^[1-4]$/.test(q.get("quarter") ?? "") ? q.get("quarter")! : undefined,
    customer: (q.get("customer") ?? "").slice(0, 190),
  });
  const format = q.get("format");
  if (format === "csv") return fileResponse(reportCsv(doc), exportName(`${id}-${doc.periodLabel}`, "csv"), "csv");
  if (format === "xls") return fileResponse(reportXls(doc), exportName(`${id}-${doc.periodLabel}`, "xls"), "xls");
  return json(doc);
}
