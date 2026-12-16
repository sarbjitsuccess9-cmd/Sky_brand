import { NextResponse } from "next/server";
import { booksContext } from "@/features/books/owner";
import { buildReport } from "@/features/books/reports";
import { sectionsToCsv, sectionsToXls } from "@/features/invoicing/reports/export";
import { isReportId } from "@/features/books/types";
import { ensureBooks } from "@/features/books/core";

export const dynamic = "force-dynamic";

/** CSV / Excel of any books report. Owner comes from the session; staff need the finance export permission. */
export async function GET(req: Request) {
  const a = await booksContext("export");
  if (!a || !a.perms.export) return new NextResponse("Not allowed", { status: 403 });
  const u = new URL(req.url);
  const r = u.searchParams.get("r") ?? "";
  if (!isReportId(r)) return new NextResponse("Unknown report", { status: 400 });
  await ensureBooks(a.owner);
  const g = (k: string) => u.searchParams.get(k) || undefined;
  const doc = await buildReport(a.owner, r, { fy: Number(g("fy")) || undefined, from: g("from"), to: g("to"), asOf: g("asOf"), account: Number(g("account")) || undefined, compare: g("compare") === "1" });
  const xls = u.searchParams.get("format") === "xls";
  const notes = [...doc.notes, "Estimate for planning only - verify with a CA before filing or paying tax."];
  const sub = `${doc.entity ? `${doc.entity} · ` : ""}${doc.periodLabel}`;
  const body = xls ? sectionsToXls(doc.title, sub, doc.sections, notes) : sectionsToCsv(doc.title, sub, doc.sections, notes);
  const name = `${doc.title}-${doc.periodLabel}`.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80) || "books";
  return new NextResponse(body, { headers: { "Content-Type": xls ? "application/vnd.ms-excel; charset=utf-8" : "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}.${xls ? "xls" : "csv"}"`, "Cache-Control": "private, no-store" } });
}
