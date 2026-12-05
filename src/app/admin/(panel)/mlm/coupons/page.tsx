import Link from "next/link";
import { ActionForm, SubmitButton } from "@/features/admin/components/ActionForm";
import { PageHeader, Panel, Table, td, th } from "@/features/admin/components/AdminUI";
import { Badge } from "@/components/ui/Bits";
import { formatDate } from "@/lib/format";
import { allCoupons } from "@/features/mlm/coupons";
import { createCouponAction, toggleCouponAction } from "@/features/mlm/adminActions";

export const metadata = { title: "MLM coupons" };
const input = "h-9 rounded-lg border border-line bg-white px-2 text-[13px] outline-none focus:border-brand";
const lbl = "text-[11px] font-semibold text-muted";

export default async function MlmCouponsAdmin() {
  const coupons = await allCoupons();
  return (
    <div className="space-y-6">
      <PageHeader title="MLM coupons" description="Admin coupons work for every member at checkout (products, services, franchise). Leaders create their own team-only coupons inside the limits in Plan rules." actions={<Link href="/admin/mlm" className="text-[13px] font-semibold text-brand">← MLM network</Link>} />
      <Panel title="New coupon">
        <ActionForm action={createCouponAction} resetOnSuccess className="flex flex-wrap items-end gap-2">
          <label className={lbl}>Code<input name="code" required placeholder="DIWALI10" className={`${input} block w-32 uppercase`} /></label>
          <label className={lbl}>Type<select name="type" className={`${input} block`}><option value="percent">% off</option><option value="flat">₹ off</option></select></label>
          <label className={lbl}>Value<input name="value" type="number" step="0.01" min={0} required className={`${input} block w-24`} /></label>
          <label className={lbl}>Max discount ₹<input name="max_discount" type="number" className={`${input} block w-24`} /></label>
          <label className={lbl}>Min order ₹<input name="min_order" type="number" defaultValue={0} className={`${input} block w-24`} /></label>
          <label className={lbl}>Valid until<input name="valid_to" type="date" className={`${input} block`} /></label>
          <label className={lbl}>Total uses<input name="usage_limit" type="number" className={`${input} block w-24`} /></label>
          <label className={lbl}>Per member<input name="per_member_limit" type="number" defaultValue={1} className={`${input} block w-20`} /></label>
          <fieldset className={lbl}>Applies to<div className="flex h-9 items-center gap-3 text-[13px] font-normal text-ink">{(["products", "services", "franchise"] as const).map((a) => <label key={a} className="flex items-center gap-1 capitalize"><input type="checkbox" name="applies" value={a} defaultChecked className="size-4 accent-brand" />{a}</label>)}</div></fieldset>
          <SubmitButton size="sm" variant="dark">Create</SubmitButton>
        </ActionForm>
      </Panel>
      <Panel title="All coupons">
        <Table head={<><th className={th}>Code</th><th className={th}>Discount</th><th className={th}>Rules</th><th className={th}>Used</th><th className={th}>Issued by</th><th className={`${th} text-right`}>State</th></>}>
          {coupons.map((c) => (
            <tr key={c.id}>
              <td className={`${td} font-mono font-bold`}>{c.code}</td>
              <td className={td}>{c.type === "percent" ? `${c.value}%` : `₹${c.value}`}{c.max_discount ? ` (max ₹${c.max_discount})` : ""}</td>
              <td className={`${td} text-[12px] text-muted`}>{c.applies_to} · min ₹{c.min_order} · {c.per_member_limit}/member{c.valid_to ? ` · until ${formatDate(c.valid_to)}` : ""}</td>
              <td className={td}>{c.used_count}/{c.usage_limit ?? "∞"}</td>
              <td className={td}>{c.issued_by === "leader" ? <Badge tone="brand">Leader {c.issuer_code}</Badge> : <Badge tone="dark">Admin</Badge>}</td>
              <td className={`${td} text-right`}><ActionForm action={toggleCouponAction} className="inline-flex"><input type="hidden" name="id" value={c.id} /><SubmitButton size="xs" variant={c.is_active ? "ok" : "ghost"}>{c.is_active ? "Active — turn off" : "Off — turn on"}</SubmitButton></ActionForm></td>
            </tr>
          ))}
        </Table>
      </Panel>
    </div>
  );
}
