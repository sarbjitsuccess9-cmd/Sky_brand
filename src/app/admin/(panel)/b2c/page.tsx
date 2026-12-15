import Link from "next/link";
import { Download } from "lucide-react";
import { can, requirePermission } from "@/features/admin/access";
import { ActionForm, AutoSubmitSelect, SubmitButton } from "@/features/admin/components/ActionForm";
import { LinkTabs, PageHeader, Pager, Table, filterInput, td, th } from "@/features/admin/components/AdminUI";
import { Pill, when } from "@/features/pros/components/ui";
import { setSellerActiveAction } from "@/features/chains/actions";
import { ChainBar } from "@/features/chains/ChainBar";
import { listEntrepreneurs, listRetailers } from "@/features/chains/queries";

export const metadata = { title: "Retail sellers and entrepreneurs" };
const BTYPES = ["manufacturer", "wholesaler", "distributor", "retailer", "importer", "exporter", "other"];
const PLANS = ["spark", "ignite", "summit", "empire"];

export default async function AdminB2CPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePermission("sellers", "view");
  const sp = await searchParams;
  const tab = sp.tab === "entrepreneurs" ? "entrepreneurs" : "retail";
  const page = Math.max(1, Number(sp.page) || 1);
  const [canEdit, canExport] = await Promise.all([can("sellers", "edit"), can("sellers", "export")]);
  const f = { q: sp.q, status: sp.status, kind: sp.kind, page, pageSize: 25 };
  const qs = new URLSearchParams(Object.entries({ tab, q: sp.q, status: sp.status, kind: sp.kind }).filter(([, v]) => v) as [string, string][]).toString();
  const retail = tab === "retail" ? await listRetailers(f) : null;
  const ent = tab === "entrepreneurs" ? await listEntrepreneurs(f) : null;
  const total = (retail ?? ent)!.total;
  return (
    <div>
      <PageHeader title="Retail sellers and entrepreneurs" description="The consumer-facing chain: retail sellers on the Seller Hub and entrepreneurs running a Sky storefront."
        actions={canExport ? <Link href={`/admin/b2c/export?${qs}`} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-white px-4 text-[13px] font-semibold hover:border-ink"><Download className="size-3.5" /> Export CSV</Link> : undefined} />
      <ChainBar current="b2c" />
      <LinkTabs active={tab} items={[{ key: "retail", label: "Retail sellers", href: "/admin/b2c" }, { key: "entrepreneurs", label: "Entrepreneurs", href: "/admin/b2c?tab=entrepreneurs" }]} />
      <form className="my-3 flex flex-wrap items-center gap-2">
        <input type="hidden" name="tab" value={tab} />
        <input name="q" defaultValue={sp.q} placeholder="Name, business, e-mail, mobile, city" className={`${filterInput} w-full sm:w-80`} />
        <AutoSubmitSelect name="status" defaultValue={sp.status ?? ""} aria-label="Status"><option value="">Any status</option><option value="active">Active</option><option value="paused">Paused</option>{tab === "retail" && <option value="unverified">Not verified</option>}</AutoSubmitSelect>
        <AutoSubmitSelect name="kind" defaultValue={sp.kind ?? ""} aria-label={tab === "retail" ? "Business type" : "Plan"}><option value="">{tab === "retail" ? "Any business type" : "Any plan"}</option>{(tab === "retail" ? BTYPES : PLANS).map((k) => <option key={k} value={k}>{k}</option>)}</AutoSubmitSelect>
        <button className="h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-white">Search</button>
      </form>
      {retail && (
        <Table head={<><th className={th}>Business</th><th className={th}>Contact</th><th className={th}>Type</th><th className={th}>Plan</th><th className={th}>Products</th><th className={th}>Status</th><th className={th}>Joined</th><th className={th}></th></>}>
          {retail.rows.length === 0 && <tr><td className={`${td} py-8 text-center text-muted`} colSpan={8}>No retail sellers match.</td></tr>}
          {retail.rows.map((r) => (
            <tr key={r.id}>
              <td className={td}><span className="font-semibold">{r.company_name || r.name}</span><span className="block text-[12px] text-faint">#{r.id} · {r.name}</span></td>
              <td className={td}>{r.email}<span className="block text-[12px] text-faint">{r.mobile}</span></td>
              <td className={`${td} capitalize`}>{r.business_type ?? "—"}</td><td className={`${td} capitalize`}>{r.subscription_type ?? "—"}</td>
              <td className={`${td} tabular-nums`}>{r.products}</td>
              <td className={td}><Pill tone={r.is_active ? "ok" : "sale"}>{r.is_active ? "active" : "paused"}</Pill> {!r.is_verified && <Pill tone="warn">not verified</Pill>}</td>
              <td className={`${td} whitespace-nowrap text-muted`}>{r.registration_date ? when(r.registration_date) : "—"}</td>
              <td className={td}>{canEdit && (
                <div className="flex gap-1.5">
                  <ActionForm action={setSellerActiveAction}><input type="hidden" name="kind" value="retailer" /><input type="hidden" name="id" value={r.id} /><SubmitButton name="verify" value={r.is_verified ? "0" : "1"} variant="outline" size="xs">{r.is_verified ? "Unverify" : "Verify"}</SubmitButton></ActionForm>
                  <ActionForm action={setSellerActiveAction}><input type="hidden" name="kind" value="retailer" /><input type="hidden" name="id" value={r.id} /><SubmitButton name="active" value={r.is_active ? "0" : "1"} variant={r.is_active ? "danger" : "ok"} size="xs">{r.is_active ? "Pause" : "Activate"}</SubmitButton></ActionForm>
                </div>)}</td>
            </tr>
          ))}
        </Table>
      )}
      {ent && (
        <Table head={<><th className={th}>Business</th><th className={th}>Contact</th><th className={th}>Type</th><th className={th}>Plan</th><th className={th}>Products</th><th className={th}>Status</th><th className={th}>Joined</th></>}>
          {ent.rows.length === 0 && <tr><td className={`${td} py-8 text-center text-muted`} colSpan={7}>No entrepreneurs match.</td></tr>}
          {ent.rows.map((r) => (
            <tr key={r.id}>
              <td className={td}><Link href={`/admin/entrepreneurs/${r.id}`} className="font-semibold hover:text-brand">{r.business_name || r.name}</Link><span className="block text-[12px] text-faint">#{r.id} · {r.name}</span></td>
              <td className={td}>{r.email}<span className="block text-[12px] text-faint">{r.mobile}</span></td>
              <td className={`${td} capitalize`}>{r.business_type ?? "—"}</td><td className={`${td} capitalize`}>{r.sky_plan ?? "—"}</td>
              <td className={`${td} tabular-nums`}>{r.products}</td>
              <td className={td}><Pill tone={r.is_active ? "ok" : "sale"}>{r.is_active ? "active" : "paused"}</Pill> {!r.is_verified && <Pill tone="warn">not verified</Pill>}</td>
              <td className={`${td} whitespace-nowrap text-muted`}>{r.registration_date ? when(r.registration_date) : "—"}</td>
            </tr>
          ))}
        </Table>
      )}
      <Pager page={page} total={total} pageSize={25} basePath="/admin/b2c" params={{ tab, q: sp.q, status: sp.status, kind: sp.kind }} />
    </div>
  );
}
