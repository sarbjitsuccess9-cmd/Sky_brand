import { Building2, Landmark, Network } from "lucide-react";
import { can, requirePermission } from "@/features/admin/access";
import { LinkTabs, PageHeader, Pager, Panel, Table, td, th } from "@/features/admin/components/AdminUI";
import { ActionForm, ConfirmButton, SubmitButton } from "@/features/admin/components/ActionForm";
import { Badge, EmptyState } from "@/components/ui/Bits";
import { query } from "@/lib/db";
import { timeAgo } from "@/lib/format";
import { PICKABLE_STATES } from "@/features/invoicing/gst";
import { loadOrg, type OrgGraph } from "@/features/staffv2/hierarchy";
import { deleteGstin, saveCompany, saveGstin, saveOffice } from "@/features/staffv2/actions-offices";
import { fyLabel } from "@/features/staffv2/invoiceSeries";
import { area, Check, F, inp, sel } from "@/features/staffv2/components/ui";

export const metadata = { title: "Companies & offices" };
export const dynamic = "force-dynamic";
const TABS = [["companies", "Companies & GST"], ["offices", "Offices"], ["chart", "Org chart"], ["timeline", "History"]] as const;

type Company = { id: number; legal_name: string; trade_name: string | null; pan: string | null; cin: string | null; address: string | null; city: string | null; state: string | null; pincode: string | null; email: string | null; phone: string | null; is_active: number };
type Gstin = { id: number; company_id: number; gstin: string; state_code: string; state: string | null; trade_name: string | null; address: string | null; invoice_prefix: string | null; next_invoice_no: number; fy_start_month: number; is_primary: number; is_active: number };
type Office = { id: number; company_id: number; code: string; name: string; city: string | null; state: string | null; address: string | null; phone: string | null; gstin_id: number | null; is_hq: number; is_active: number; people: number };

export default async function OfficesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePermission("offices", "view");
  const sp = await searchParams;
  const tab = TABS.some((t) => t[0] === sp.tab) ? sp.tab! : "companies";
  const canEdit = await can("offices", "edit");
  const canDelete = await can("offices", "delete");
  const [companies, gstins, offices] = await Promise.all([
    query<Company>("SELECT * FROM sky_companies ORDER BY id").catch(() => []),
    query<Gstin>("SELECT * FROM sky_company_gstins ORDER BY company_id, is_primary DESC, id").catch(() => []),
    query<Office>("SELECT o.*, (SELECT COUNT(*) FROM sky_staff_org s WHERE s.office_id = o.id) AS people FROM sky_offices o ORDER BY o.is_hq DESC, o.name").catch(() => []),
  ]);
  return (
    <div>
      <PageHeader title="Companies & offices" description="The legal entities behind Sky, the GST registration for each state, and where each person sits." />
      <LinkTabs items={TABS.map(([k, l]) => ({ key: k, label: l, href: `/admin/offices?tab=${k}` }))} active={tab} />
      {tab === "companies" && <Companies companies={companies} gstins={gstins} canEdit={canEdit} canDelete={canDelete} />}
      {tab === "offices" && <Offices offices={offices} companies={companies} gstins={gstins} canEdit={canEdit} />}
      {tab === "chart" && <Chart offices={offices} />}
      {tab === "timeline" && <Timeline sp={sp} />}
    </div>
  );
}

function CompanyForm({ c }: { c?: Company }) {
  return (
    <ActionForm action={saveCompany} className="grid gap-3 sm:grid-cols-2" resetOnSuccess={!c}>
      {c && <input type="hidden" name="id" value={c.id} />}
      <F label="Legal name"><input name="legal_name" required defaultValue={c?.legal_name} className={inp} /></F><F label="Trade name"><input name="trade_name" defaultValue={c?.trade_name ?? ""} className={inp} /></F>
      <F label="PAN"><input name="pan" defaultValue={c?.pan ?? ""} maxLength={10} className={`${inp} uppercase`} /></F><F label="CIN"><input name="cin" defaultValue={c?.cin ?? ""} className={inp} /></F>
      <F label="Registered address" className="sm:col-span-2"><input name="address" defaultValue={c?.address ?? ""} className={inp} /></F>
      <F label="City"><input name="city" defaultValue={c?.city ?? ""} className={inp} /></F><F label="State"><input name="state" defaultValue={c?.state ?? ""} className={inp} /></F>
      <F label="Pincode"><input name="pincode" defaultValue={c?.pincode ?? ""} className={inp} /></F><F label="Phone"><input name="phone" defaultValue={c?.phone ?? ""} className={inp} /></F>
      <F label="Email" className="sm:col-span-2"><input name="email" type="email" defaultValue={c?.email ?? ""} className={inp} /></F>
      {c && <Check name="inactive" label="Not in use" defaultChecked={!c.is_active} />}
      <div className="sm:col-span-2"><SubmitButton size="sm">{c ? "Save company" : "Add company"}</SubmitButton></div>
    </ActionForm>
  );
}
function GstinForm({ companies, g, companyId }: { companies: Company[]; g?: Gstin; companyId?: number }) {
  return (
    <ActionForm action={saveGstin} className="grid gap-3 sm:grid-cols-3" resetOnSuccess={!g}>
      {g && <input type="hidden" name="id" value={g.id} />}
      <F label="Company"><select name="company_id" className={sel} defaultValue={g?.company_id ?? companyId}>{companies.map((c) => <option key={c.id} value={c.id}>{c.trade_name ?? c.legal_name}</option>)}</select></F>
      <F label="GSTIN" hint="The state is read from it"><input name="gstin" required defaultValue={g?.gstin} maxLength={15} className={`${inp} font-mono uppercase`} placeholder="27AAAAA0000A1Z5" /></F>
      <F label="Invoice prefix"><input name="invoice_prefix" defaultValue={g?.invoice_prefix ?? "SKY"} className={`${inp} uppercase`} /></F>
      <F label="Next invoice number"><input name="next_invoice_no" type="number" min={1} defaultValue={g?.next_invoice_no ?? 1} className={inp} /></F>
      <F label="Financial year starts"><select name="fy_start_month" className={sel} defaultValue={g?.fy_start_month ?? 4}><option value={4}>April</option><option value={1}>January</option><option value={7}>July</option><option value={10}>October</option></select></F>
      <F label="Trade name here"><input name="trade_name" defaultValue={g?.trade_name ?? ""} className={inp} /></F>
      <F label="Address for this GSTIN" className="sm:col-span-3"><input name="address" defaultValue={g?.address ?? ""} className={inp} /></F>
      <div className="flex flex-wrap items-center gap-4 sm:col-span-3"><Check name="is_primary" label="Primary for this company" defaultChecked={!!g?.is_primary} />{g && <Check name="inactive" label="Switched off" defaultChecked={!g.is_active} />}<SubmitButton size="sm">{g ? "Save GSTIN" : "Add GSTIN"}</SubmitButton></div>
    </ActionForm>
  );
}

function Companies({ companies, gstins, canEdit, canDelete }: { companies: Company[]; gstins: Gstin[]; canEdit: boolean; canDelete: boolean }) {
  const fy = (g: Gstin) => fyLabel(new Date(), g.fy_start_month || 4);
  return (
    <div className="space-y-4">
      {companies.map((c) => {
        const gs = gstins.filter((g) => g.company_id === c.id);
        return (
          <Panel key={c.id} title={c.trade_name ?? c.legal_name} action={<Badge tone={c.is_active ? "ok" : "muted"}>{c.is_active ? "active" : "off"}</Badge>} bodyClass="space-y-3">
            <p className="text-[13px] text-muted">{c.legal_name}{c.pan ? ` · PAN ${c.pan}` : ""}{c.cin ? ` · CIN ${c.cin}` : ""}{c.city ? ` · ${c.city}` : ""}</p>
            {gs.length === 0 ? <p className="text-[13px] text-warn">No GSTIN yet. Add one per state you invoice from.</p> : (
              <Table head={<><th className={th}>GSTIN</th><th className={th}>State</th><th className={th}>Series</th><th className={th}>Next</th><th className={th}></th></>}>
                {gs.map((g) => (
                  <tr key={g.id}><td className={`${td} font-mono text-[12px]`}>{g.gstin} {g.is_primary ? <Badge tone="brand">primary</Badge> : null}{!g.is_active && <Badge tone="muted">off</Badge>}</td><td className={td}>{g.state}</td>
                    <td className={`${td} font-mono text-[12px]`}>{g.invoice_prefix}/{fy(g)}/…</td><td className={`${td} font-mono text-[12px]`}>{String(g.next_invoice_no).padStart(6, "0")}</td>
                    <td className={td}>{canEdit && <details><summary className="cursor-pointer text-[12px] font-semibold text-brand marker:hidden">Edit</summary><div className="mt-2 w-[min(90vw,640px)] rounded-xl border border-line bg-white p-3"><GstinForm companies={[c]} g={g} />{canDelete && g.is_active ? <ActionForm action={deleteGstin} className="mt-2"><input type="hidden" name="id" value={g.id} /><ConfirmButton>Switch off</ConfirmButton></ActionForm> : null}</div></details>}</td></tr>
                ))}
              </Table>
            )}
            {canEdit && <details><summary className="cursor-pointer text-[13px] font-semibold text-brand marker:hidden">Add a GSTIN</summary><div className="mt-2"><GstinForm companies={[c]} companyId={c.id} /></div></details>}
            {canEdit && <details><summary className="cursor-pointer text-[13px] font-semibold text-muted marker:hidden">Edit company details</summary><div className="mt-2"><CompanyForm c={c} /></div></details>}
          </Panel>
        );
      })}
      {canEdit && <Panel title="Add a company" action={<Building2 className="size-4 text-faint" />}><CompanyForm /></Panel>}
      {companies.length === 0 && <EmptyState icon={<Landmark className="size-5" />} title="No companies yet" body="Add the legal entity first, then its GSTIN for each state." />}
    </div>
  );
}

function Offices({ offices, companies, gstins, canEdit }: { offices: Office[]; companies: Company[]; gstins: Gstin[]; canEdit: boolean }) {
  const form = (o?: Office) => (
    <ActionForm action={saveOffice} className="grid gap-3 sm:grid-cols-3" resetOnSuccess={!o}>
      {o && <input type="hidden" name="id" value={o.id} />}
      <F label="Name"><input name="name" required defaultValue={o?.name} className={inp} /></F><F label="Short code"><input name="code" required defaultValue={o?.code} className={`${inp} uppercase`} /></F>
      <F label="Company"><select name="company_id" className={sel} defaultValue={o?.company_id}>{companies.map((c) => <option key={c.id} value={c.id}>{c.trade_name ?? c.legal_name}</option>)}</select></F>
      <F label="City"><input name="city" defaultValue={o?.city ?? ""} className={inp} /></F><F label="State"><input name="state" defaultValue={o?.state ?? ""} className={inp} list="states" /></F>
      <F label="GSTIN it invoices from"><select name="gstin_id" className={sel} defaultValue={o?.gstin_id ?? ""}><option value="">None</option>{gstins.filter((g) => g.is_active).map((g) => <option key={g.id} value={g.id}>{g.state} · {g.gstin}</option>)}</select></F>
      <F label="Address" className="sm:col-span-2"><input name="address" defaultValue={o?.address ?? ""} className={inp} /></F><F label="Phone"><input name="phone" defaultValue={o?.phone ?? ""} className={inp} /></F>
      <div className="flex flex-wrap items-center gap-4 sm:col-span-3"><Check name="is_hq" label="Head office" defaultChecked={!!o?.is_hq} />{o && <Check name="inactive" label="Closed" defaultChecked={!o.is_active} />}<SubmitButton size="sm">{o ? "Save office" : "Add office"}</SubmitButton></div>
    </ActionForm>
  );
  return (
    <div className="space-y-4">
      <datalist id="states">{PICKABLE_STATES.map((s) => <option key={s.code} value={s.name} />)}</datalist>
      <Table head={<><th className={th}>Office</th><th className={th}>Company</th><th className={th}>GSTIN</th><th className={th}>People</th><th className={th}></th></>}>
        {offices.map((o) => {
          const g = gstins.find((x) => x.id === o.gstin_id);
          return <tr key={o.id}><td className={td}><b>{o.name}</b> <span className="text-muted">({o.code})</span> {o.is_hq ? <Badge tone="brand">HQ</Badge> : null}{!o.is_active && <Badge tone="muted">closed</Badge>}<span className="block text-[12px] text-muted">{[o.city, o.state].filter(Boolean).join(", ")}</span></td>
            <td className={td}>{companies.find((c) => c.id === o.company_id)?.trade_name ?? "—"}</td><td className={`${td} font-mono text-[12px]`}>{g?.gstin ?? "—"}</td><td className={td}>{o.people}</td>
            <td className={td}>{canEdit && <details><summary className="cursor-pointer text-[12px] font-semibold text-brand marker:hidden">Edit</summary><div className="mt-2 w-[min(90vw,640px)] rounded-xl border border-line bg-white p-3">{form(o)}</div></details>}</td></tr>;
        })}
        {offices.length === 0 && <tr><td className={`${td} text-muted`} colSpan={5}>No offices yet.</td></tr>}
      </Table>
      {canEdit && <Panel title="Add an office">{form()}</Panel>}
    </div>
  );
}

function Branch({ org, uid, kids, depth }: { org: OrgGraph; uid: number; kids: Map<number | null, number[]>; depth: number }) {
  const n = org.nodes.get(uid)!;
  const children = kids.get(uid) ?? [];
  return (
    <li>
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-white px-3 py-2 text-[13px]"><b>{n.name}</b><span className="text-muted">{n.positionName ?? "No position"}{n.typeName ? ` · ${n.typeName}` : ""}</span>{n.status !== "active" && <Badge tone="warn">{n.status}</Badge>}{children.length > 0 && <Badge tone="muted">{children.length} report{children.length > 1 ? "s" : ""}</Badge>}</div>
      {children.length > 0 && depth < 8 && <ul className="ml-3 mt-1.5 space-y-1.5 border-l border-line pl-3 sm:ml-6 sm:pl-5">{children.map((c) => <Branch key={c} org={org} uid={c} kids={kids} depth={depth + 1} />)}</ul>}
    </li>
  );
}
async function Chart({ offices }: { offices: Office[] }) {
  const org = await loadOrg();
  const live = [...org.nodes.values()].filter((n) => n.active);
  const kids = new Map<number | null, number[]>();
  for (const n of live) { const s = org.superior(n.uid); const key = s && org.nodes.get(s)?.active ? s : null; kids.set(key, [...(kids.get(key) ?? []), n.uid]); }
  const roots = kids.get(null) ?? [];
  return (
    <div className="space-y-3">
      <p className="flex items-center gap-2 text-[13px] text-muted"><Network className="size-4" /> {live.length} active people across {offices.filter((o) => o.is_active).length} office(s). Each person is shown under their superior.</p>
      {roots.length === 0 ? <EmptyState title="No one is placed yet" body="Place staff on the Positions page." /> : <ul className="space-y-1.5">{roots.map((r) => <Branch key={r} org={org} uid={r} kids={kids} depth={0} />)}</ul>}
    </div>
  );
}

async function Timeline({ sp }: { sp: Record<string, string | undefined> }) {
  const page = Math.max(1, Number(sp.page) || 1);
  const size = 30;
  const w: string[] = ["1=1"];
  const p: unknown[] = [];
  if (sp.q) { w.push("(a.detail LIKE ? OR a.action LIKE ? OR a.staff_name LIKE ? OR a.target_id = ?)"); p.push(`%${sp.q}%`, `%${sp.q}%`, `%${sp.q}%`, sp.q); }
  if (sp.module) { w.push("a.module = ?"); p.push(sp.module); }
  if (sp.who) { w.push("a.staff_id = ?"); p.push(Number(sp.who) || 0); }
  if (/^\d{4}-\d{2}-\d{2}$/.test(sp.from ?? "")) { w.push("a.created_at >= ?"); p.push(sp.from); }
  if (/^\d{4}-\d{2}-\d{2}$/.test(sp.to ?? "")) { w.push("a.created_at < DATE_ADD(?, INTERVAL 1 DAY)"); p.push(sp.to); }
  const where = w.join(" AND ");
  const [{ n }] = await query<{ n: number }>(`SELECT COUNT(*) AS n FROM sky_audit_log a WHERE ${where}`, p);
  const rows = await query<{ id: number; staff_name: string | null; action: string; module: string | null; target_type: string | null; target_id: string | null; detail: string | null; created_at: string }>(`SELECT id, staff_name, action, module, target_type, target_id, detail, created_at FROM sky_audit_log a WHERE ${where} ORDER BY a.id DESC LIMIT ? OFFSET ?`, [...p, size, (page - 1) * size]);
  const mods = await query<{ module: string }>("SELECT DISTINCT module FROM sky_audit_log WHERE module IS NOT NULL ORDER BY module").catch(() => []);
  return (
    <div className="space-y-3">
      <form className="flex flex-wrap items-end gap-2 text-[13px]"><input type="hidden" name="tab" value="timeline" />
        <F label="Search"><input name="q" defaultValue={sp.q} placeholder="Name, action, number…" className={`${inp} w-52`} /></F>
        <F label="Area"><select name="module" defaultValue={sp.module ?? ""} className={`${sel} w-40`}><option value="">Everything</option>{mods.map((m) => <option key={m.module} value={m.module}>{m.module}</option>)}</select></F>
        <F label="From"><input type="date" name="from" defaultValue={sp.from} className={inp} /></F><F label="To"><input type="date" name="to" defaultValue={sp.to} className={inp} /></F>
        <button className="h-9 rounded-full bg-ink px-4 text-[12px] font-semibold text-white">Search</button></form>
      <ol className="space-y-1.5">
        {rows.map((r) => <li key={r.id} className="rounded-xl border border-line bg-white px-3 py-2 text-[13px]"><span className="flex flex-wrap items-center gap-2"><Badge tone="muted">{r.module ?? "system"}</Badge><b>{r.action}</b><span className="text-muted">by {r.staff_name ?? "system"}</span><span className="ml-auto text-[12px] text-muted">{timeAgo(r.created_at)}</span></span>{(r.detail || r.target_id) && <span className="mt-0.5 block text-muted">{r.target_type ? `${r.target_type} ${r.target_id ?? ""} · ` : ""}{r.detail}</span>}</li>)}
        {rows.length === 0 && <li className="py-6 text-center text-sm text-muted">Nothing matches.</li>}
      </ol>
      <Pager page={page} total={Number(n)} pageSize={size} basePath="/admin/offices" params={{ tab: "timeline", q: sp.q, module: sp.module, from: sp.from, to: sp.to }} />
      <p className="text-[12px] text-muted">Entries are never deleted. The Security tab on Staff HR verifies they have not been changed.</p>
    </div>
  );
}
