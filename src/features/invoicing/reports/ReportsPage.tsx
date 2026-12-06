import "server-only";
import type { Owner } from "../types";
import { buildReport, ledgerCustomers } from "./reportQueries";
import { isReportId, type ReportId } from "./reportTypes";
import { ReportsView } from "./ui/ReportsView";

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/** Server half of /…/invoices/reports — reads the period from the URL, builds the report, renders it. */
export async function ReportsPage({ owner, base, searchParams }: { owner: Owner; base: string; searchParams: SP }) {
  const r = one(searchParams.r);
  const id: ReportId = isReportId(r) ? r : "gstr1";
  const date = (k: string) => (/^\d{4}-\d{2}-\d{2}$/.test(one(searchParams[k])) ? one(searchParams[k]) : "");
  const month = /^\d{4}-\d{2}$/.test(one(searchParams.month)) ? one(searchParams.month) : "";
  const fy = /^\d{4}$/.test(one(searchParams.fy)) ? one(searchParams.fy) : "";
  const quarter = /^[1-4]$/.test(one(searchParams.quarter)) ? one(searchParams.quarter) : "";
  const customer = one(searchParams.customer).slice(0, 190);
  const params = { from: date("from") || undefined, to: date("to") || undefined, month: month || undefined, fy: fy || undefined, quarter: quarter || undefined, customer };
  const scope = { kind: "owner", owner } as const;
  const [doc, customers] = await Promise.all([buildReport(scope, id, params), id === "ledger" ? ledgerCustomers(scope) : Promise.resolve([])]);
  const q = new URLSearchParams({ report: id });
  for (const [k, v] of Object.entries({ fy, quarter, month, from: date("from"), to: date("to"), customer })) if (v) q.set(k, v);
  return <ReportsView doc={doc} apiQuery={q.toString()} customers={customers} customer={customer} base={base} />;
}
