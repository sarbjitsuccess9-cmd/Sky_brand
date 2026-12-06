import "server-only";
import type { Owner } from "../types";
import { parseFilters } from "./filters";
import { dashboardCharts, dashboardKpis, invoiceYears, listBills, listPresets, outstandingAgeing, trashCount, type Charts, type Kpis } from "./queries";
import type { Scope } from "./sql";
import { BillsDashboard } from "./ui/BillsDashboard";

const ZERO_KPIS: Kpis = { count: 0, drafts: 0, revenue: 0, gst: 0, taxable: 0, paid: 0, pending: 0, pendingCount: 0, overdue: 0, overdueCount: 0, returned: 0, returnedCount: 0 };
const ZERO_CHARTS: Charts = { monthly: [], weekly: [], methods: [], types: [], gstRates: [], topProducts: [], topCustomers: [] };

/** Server half of "All bills": reads everything for the owner (or all owners for staff) and hands it to the client dashboard. */
export async function BillsData({ owner, isStaff, searchParams }: { owner: Owner; isStaff: boolean; searchParams: Record<string, string | string[] | undefined> }) {
  const f = parseFilters(searchParams);
  const scopeAll = isStaff && f.all;
  const scope: Scope = scopeAll ? { kind: "all" } : { kind: "owner", owner };
  const [list, kpis, charts, ageing, trash, presets, years] = await Promise.all([
    listBills(scope, f),
    f.trash ? ZERO_KPIS : dashboardKpis(scope, f),
    f.trash ? ZERO_CHARTS : dashboardCharts(scope, f),
    outstandingAgeing(scope),
    trashCount(scope),
    listPresets(owner),
    invoiceYears(scope),
  ]);
  return (
    <BillsDashboard
      filters={f} rows={list.rows} total={list.total} pages={list.pages} kpis={kpis} charts={charts} ageing={ageing} trashCount={trash} presets={presets} years={years}
      ctx={{ role: owner.role, base: owner.role === "admin" ? "/admin/invoices" : "/engine/invoices", scopeAll, isStaff }}
    />
  );
}
