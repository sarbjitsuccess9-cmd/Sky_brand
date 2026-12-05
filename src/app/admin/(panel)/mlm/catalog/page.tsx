import Link from "next/link";
import { ActionForm, SubmitButton } from "@/features/admin/components/ActionForm";
import { PageHeader, Panel } from "@/features/admin/components/AdminUI";
import { Badge } from "@/components/ui/Bits";
import { formatDate, formatINR } from "@/lib/format";
import { adminRequests, listFranchiseModels, listInventoryPacks, listServices } from "@/features/mlm/catalogQueries";
import { saveCatalogItemAction, updateRequestAction } from "@/features/mlm/adminActions";

export const metadata = { title: "MLM catalog" };
const input = "h-8 rounded-lg border border-line bg-white px-2 text-[12px] outline-none focus:border-brand";
const lbl = "text-[11px] font-semibold text-muted";

function Row({ table, id, name, tagline, price, extra, extra2, extraLabel, extra2Label, active, priceLabel }: { table: string; id: number; name: string; tagline: string; price: number | null; extra: string; extra2: string; extraLabel: string; extra2Label: string; active: boolean; priceLabel: string }) {
  return (
    <ActionForm action={saveCatalogItemAction} className="flex flex-wrap items-end gap-1.5 rounded-xl border border-line p-3">
      <input type="hidden" name="table" value={table} />
      <input type="hidden" name="id" value={id} />
      <label className={lbl}>Name<input name="name" defaultValue={name} required className={`${input} block w-44`} /></label>
      <label className={lbl}>{table === "packs" ? "Description" : "Tagline"}<input name="tagline" defaultValue={tagline} className={`${input} block w-52`} /></label>
      <label className={lbl}>{priceLabel}<input name="price" type="number" step="0.01" defaultValue={price ?? ""} className={`${input} block w-28`} /></label>
      {extraLabel && <label className={lbl}>{extraLabel}<input name="extra" defaultValue={extra} className={`${input} block w-28`} /></label>}
      {extra2Label && <label className={lbl}>{extra2Label}<input name="extra2" defaultValue={extra2} className={`${input} block w-32`} /></label>}
      <label className={lbl}>Image path<input name="image" placeholder="/media/…" className={`${input} block w-36`} /></label>
      <label className="flex items-center gap-1.5 pb-1.5 text-[12px]"><input type="checkbox" name="is_active" defaultChecked={id === 0 ? true : active} className="size-4 accent-brand" /> Live</label>
      <SubmitButton size="xs" variant="dark">{id ? "Save" : "Add"}</SubmitButton>
    </ActionForm>
  );
}

export default async function MlmCatalogAdmin() {
  const [services, models, packs, req] = await Promise.all([listServices(true), listFranchiseModels(true), listInventoryPacks(true), adminRequests()]);
  return (
    <div className="space-y-6">
      <PageHeader title="MLM catalog & requests" description="Services, franchise models and inventory packs members see in /network, and the requests they place." actions={<Link href="/admin/mlm" className="text-[13px] font-semibold text-brand">← MLM network</Link>} />

      <Panel title="Service requests">
        <div className="space-y-2">
          {req.services.length === 0 && <p className="py-5 text-center text-[13px] text-muted">No requests yet.</p>}
          {req.services.map((r) => (
            <ActionForm key={String(r.id)} action={updateRequestAction} className="flex flex-wrap items-end gap-1.5 rounded-xl border border-line p-3 text-[12px]">
              <input type="hidden" name="kind" value="service" /><input type="hidden" name="id" value={String(r.id)} />
              <div className="min-w-48 flex-1"><p className="font-semibold">{String(r.title)} · {String(r.member)} <span className="font-mono text-[11px] text-muted">{String(r.user_id)}</span></p><p className="text-muted">{String(r.phone)} · {formatINR(Number(r.amount))} · {String(r.payment_status)} · {formatDate(String(r.created_at))}{r.note ? ` · “${String(r.note)}”` : ""}</p></div>
              <select name="status" defaultValue={String(r.status)} className={input}>{["requested", "quoted", "in_progress", "done", "cancelled"].map((x) => <option key={x}>{x}</option>)}</select>
              <input name="note" placeholder="Note for member" className={`${input} w-40`} />
              <label className="flex items-center gap-1"><input type="checkbox" name="paid" value="1" className="size-4 accent-brand" /> paid</label>
              <SubmitButton size="xs" variant="dark">Update</SubmitButton>
            </ActionForm>
          ))}
        </div>
      </Panel>

      <Panel title="Franchise & inventory orders">
        <div className="space-y-2">
          {req.franchise.length === 0 && <p className="py-5 text-center text-[13px] text-muted">No orders yet.</p>}
          {req.franchise.map((r) => (
            <ActionForm key={String(r.id)} action={updateRequestAction} className="flex flex-wrap items-end gap-1.5 rounded-xl border border-line p-3 text-[12px]">
              <input type="hidden" name="kind" value="franchise" /><input type="hidden" name="id" value={String(r.id)} />
              <div className="min-w-48 flex-1"><p className="font-semibold">{String(r.title)} ×{String(r.qty)} · {String(r.member)} <span className="font-mono text-[11px] text-muted">{String(r.user_id)}</span></p><p className="text-muted">{String(r.phone)} · {String(r.city)}, {String(r.state)} · {formatINR(Number(r.amount))} · <Badge tone={r.payment_status === "paid" ? "ok" : "warn"}>{String(r.payment_status)}</Badge></p></div>
              <select name="status" defaultValue={String(r.status)} className={input}>{["requested", "approved", "shipped", "active", "cancelled"].map((x) => <option key={x}>{x}</option>)}</select>
              <input name="note" placeholder="Note for member" className={`${input} w-40`} />
              <label className="flex items-center gap-1"><input type="checkbox" name="paid" value="1" className="size-4 accent-brand" /> paid</label>
              <SubmitButton size="xs" variant="dark">Update</SubmitButton>
            </ActionForm>
          ))}
        </div>
      </Panel>

      <Panel title="Services">
        <div className="space-y-2">
          {services.map((x) => <Row key={x.id} table="services" id={x.id} name={x.name} tagline={x.tagline ?? ""} price={x.price} extra={x.unit ?? ""} extra2={x.category} extraLabel="Unit" extra2Label="Category" active={Boolean(x.is_active)} priceLabel="Price ₹ (empty = quote)" />)}
          <Row table="services" id={0} name="" tagline="" price={null} extra="" extra2="" extraLabel="Unit" extra2Label="Category" active priceLabel="Price ₹ (empty = quote)" />
        </div>
      </Panel>
      <Panel title="Franchise models">
        <div className="space-y-2">
          {models.map((x) => <Row key={x.id} table="models" id={x.id} name={x.name} tagline={x.tagline ?? ""} price={x.investment} extra={x.margin ?? ""} extra2={x.territory ?? ""} extraLabel="Margin" extra2Label="Territory" active={Boolean(x.is_active)} priceLabel="Investment ₹" />)}
          <Row table="models" id={0} name="" tagline="" price={null} extra="" extra2="" extraLabel="Margin" extra2Label="Territory" active priceLabel="Investment ₹" />
        </div>
      </Panel>
      <Panel title="Inventory packs">
        <div className="space-y-2">
          {packs.map((x) => <Row key={x.id} table="packs" id={x.id} name={x.name} tagline={x.description ?? ""} price={x.price} extra="" extra2="" extraLabel="" extra2Label="" active={Boolean(x.is_active)} priceLabel="Price ₹" />)}
          <Row table="packs" id={0} name="" tagline="" price={null} extra="" extra2="" extraLabel="" extra2Label="" active priceLabel="Price ₹" />
        </div>
      </Panel>
    </div>
  );
}
