import Link from "next/link";
import { Download } from "lucide-react";
import { can, requirePermission } from "@/features/admin/access";
import { ActionForm, AutoSubmitSelect, SubmitButton } from "@/features/admin/components/ActionForm";
import { PageHeader, Pager, Table, filterInput, td, th } from "@/features/admin/components/AdminUI";
import { Pill, when } from "@/features/pros/components/ui";
import { setSellerActiveAction } from "@/features/chains/actions";
import { ChainBar } from "@/features/chains/ChainBar";
import { listVendors } from "@/features/chains/queries";

export const metadata = { title: "B2B sellers" };

export default async function AdminB2BPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePermission("sellers", "view");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const [{ rows, total }, canEdit, canExport] = await Promise.all([listVendors({ q: sp.q, status: sp.status, page, pageSize: 25 }), can("sellers", "edit"), can("sellers", "export")]);
  const qs = new URLSearchParams(Object.entries({ q: sp.q, status: sp.status }).filter(([, v]) => v) as [string, string][]).toString();
  return (
    <div>
      <PageHeader title="B2B sellers" description="Wholesale and bulk sellers on Sky. Pause a seller to hide their products and sign-in; their papers and CA requests live in Seller desk."
        actions={<>{canExport && <Link href={`/admin/b2b/export?${qs}`} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-white px-4 text-[13px] font-semibold hover:border-ink"><Download className="size-3.5" /> Export CSV</Link>}<Link href="/admin/seller-desk" className="text-[13px] font-semibold text-brand">Seller desk</Link></>} />
      <ChainBar current="b2b" />
      <form className="mb-3 flex flex-wrap items-center gap-2">
        <input name="q" defaultValue={sp.q} placeholder="Shop, owner, code, e-mail, mobile" className={`${filterInput} w-full sm:w-80`} />
        <AutoSubmitSelect name="status" defaultValue={sp.status ?? ""} aria-label="Status"><option value="">Any status</option><option value="active">Active</option><option value="paused">Paused</option></AutoSubmitSelect>
        <button className="h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-white">Search</button>
      </form>
      <Table head={<><th className={th}>Shop</th><th className={th}>Contact</th><th className={th}>Plan</th><th className={th}>Products</th><th className={th}>Status</th><th className={th}>Joined</th><th className={th}></th></>}>
        {rows.length === 0 && <tr><td className={`${td} py-8 text-center text-muted`} colSpan={7}>No B2B sellers match.</td></tr>}
        {rows.map((v) => (
          <tr key={v.id}>
            <td className={td}><span className="font-semibold">{v.shop_name}</span><span className="block text-[12px] text-faint">{v.code ?? `#${v.id}`}{v.shop_owner ? ` · ${v.shop_owner}` : ""}</span></td>
            <td className={td}>{v.email && v.email !== "0" ? v.email : "—"}<span className="block text-[12px] text-faint">{v.contact}</span></td>
            <td className={td}>{v.plans || "—"}</td>
            <td className={`${td} tabular-nums`}>{v.products}</td>
            <td className={td}><Pill tone={v.status ? "ok" : "sale"}>{v.status ? "active" : "paused"}</Pill></td>
            <td className={`${td} whitespace-nowrap text-muted`}>{v.date_created ? when(v.date_created) : "—"}</td>
            <td className={td}>{canEdit && <ActionForm action={setSellerActiveAction}><input type="hidden" name="kind" value="vendor" /><input type="hidden" name="id" value={v.id} /><SubmitButton name="active" value={v.status ? "0" : "1"} variant={v.status ? "danger" : "ok"} size="xs">{v.status ? "Pause" : "Activate"}</SubmitButton></ActionForm>}</td>
          </tr>
        ))}
      </Table>
      <Pager page={page} total={total} pageSize={25} basePath="/admin/b2b" params={{ q: sp.q, status: sp.status }} />
    </div>
  );
}
