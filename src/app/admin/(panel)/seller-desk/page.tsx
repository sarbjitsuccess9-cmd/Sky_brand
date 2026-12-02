import { ExternalLink } from "lucide-react";
import { listCaRequests, listSellerDocuments } from "@/features/admin/sellerDesk/queries";
import { reviewSellerDocument, updateCaRequest } from "@/features/admin/sellerDesk/actions";
import { ActionForm, SubmitButton } from "@/features/admin/components/ActionForm";
import { PageHeader, Panel, Table, td, th } from "@/features/admin/components/AdminUI";
import { Badge } from "@/components/ui/Bits";
import { formatDate } from "@/lib/format";
import { resolveImage } from "@/lib/media";

export const metadata = { title: "Seller desk" };

const nice = (s: string) => s.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
const CA_TONE: Record<string, "warn" | "brand" | "ok" | "muted"> = { requested: "warn", assigned: "brand", in_progress: "brand", done: "ok", cancelled: "muted" };
const DOC_TONE: Record<string, "warn" | "ok" | "sale" | "muted"> = { uploaded: "warn", verified: "ok", rejected: "sale", expired: "muted" };
const input = "h-8 rounded-lg border border-line bg-white px-2 text-[12px] outline-none focus:border-brand";

export default async function SellerDeskPage() {
  const [ca, docs] = await Promise.all([listCaRequests(), listSellerDocuments()]);
  const openCa = ca.filter((r) => !["done", "cancelled"].includes(r.status)).length;
  const toVerify = docs.filter((d) => d.status === "uploaded").length;
  return (
    <div className="space-y-6">
      <PageHeader
        title="Seller desk"
        description={`Requests from the Seller Hub (B2B and retail sellers): ${openCa} open CA requests · ${toVerify} documents to verify. Every update notifies the seller.`}
      />

      <Panel title="Hire a CA — requests">
        <Table
          head={
            <>
              <th className={th}>Seller</th>
              <th className={th}>Service</th>
              <th className={th}>Contact</th>
              <th className={th}>Status</th>
              <th className={`${th} text-right`}>Update</th>
            </>
          }
        >
          {ca.length === 0 && (
            <tr>
              <td colSpan={5} className={`${td} py-8 text-center text-muted`}>No CA requests yet.</td>
            </tr>
          )}
          {ca.map((r) => (
            <tr key={r.id}>
              <td className={td}>
                <p className="font-semibold">{r.seller_name || r.business_name || `${r.seller_role} #${r.seller_id}`}</p>
                <p className="text-[12px] capitalize text-muted">{r.seller_role === "vendor" ? "B2B seller" : "Retail seller"} · {formatDate(r.created_at)}</p>
              </td>
              <td className={td}>
                <p className="font-medium">{nice(r.service)}</p>
                {r.notes && <p className="max-w-xs truncate text-[12px] text-muted" title={r.notes}>{r.notes}</p>}
              </td>
              <td className={td}>
                {r.contact_phone ? <a href={`tel:${r.contact_phone}`} className="font-semibold text-brand">{r.contact_phone}</a> : "—"}
                {r.preferred_time && <p className="text-[12px] text-muted">{r.preferred_time}</p>}
              </td>
              <td className={td}>
                <Badge tone={CA_TONE[r.status] ?? "muted"}>{nice(r.status)}</Badge>
                {r.assigned_to && <p className="mt-1 text-[12px] text-muted">{r.assigned_to}</p>}
              </td>
              <td className={`${td} text-right`}>
                <ActionForm action={updateCaRequest} className="flex justify-end gap-1.5">
                  <input type="hidden" name="id" value={r.id} />
                  <input name="assigned_to" defaultValue={r.assigned_to ?? ""} placeholder="CA name" className={`${input} w-28`} />
                  <select name="status" defaultValue={r.status} className={input}>
                    {["requested", "assigned", "in_progress", "done", "cancelled"].map((s) => (
                      <option key={s} value={s}>{nice(s)}</option>
                    ))}
                  </select>
                  <SubmitButton size="xs" variant="dark">Save</SubmitButton>
                </ActionForm>
              </td>
            </tr>
          ))}
        </Table>
      </Panel>

      <Panel title="Compliance documents">
        <Table
          head={
            <>
              <th className={th}>Seller</th>
              <th className={th}>Document</th>
              <th className={th}>Expires</th>
              <th className={th}>Status</th>
              <th className={`${th} text-right`}>Review</th>
            </>
          }
        >
          {docs.length === 0 && (
            <tr>
              <td colSpan={5} className={`${td} py-8 text-center text-muted`}>No documents uploaded yet.</td>
            </tr>
          )}
          {docs.map((d) => (
            <tr key={d.id}>
              <td className={td}>
                <p className="font-semibold">{d.seller_name || `${d.seller_role} #${d.seller_id}`}</p>
                <p className="text-[12px] text-muted">{formatDate(d.created_at)}</p>
              </td>
              <td className={td}>
                <p className="font-medium">{d.doc_type.replace(/_/g, " ").toUpperCase()}</p>
                <p className="font-mono text-[12px] text-muted">{d.doc_number ?? "—"}</p>
                {d.file_path && (
                  <a href={resolveImage(d.file_path)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[12px] font-semibold text-brand">
                    Open file <ExternalLink className="size-3" />
                  </a>
                )}
              </td>
              <td className={td}>{d.expires_on ? formatDate(d.expires_on) : "—"}</td>
              <td className={td}>
                <Badge tone={DOC_TONE[d.status] ?? "muted"}>{nice(d.status)}</Badge>
                {d.notes && <p className="mt-1 max-w-[200px] text-[12px] text-muted">{d.notes}</p>}
              </td>
              <td className={`${td} text-right`}>
                <ActionForm action={reviewSellerDocument} className="flex justify-end gap-1.5">
                  <input type="hidden" name="id" value={d.id} />
                  <input name="notes" placeholder="Note (needed to reject)" className={`${input} w-40`} />
                  <SubmitButton size="xs" variant="ok" name="status" value="verified">Verify</SubmitButton>
                  <SubmitButton size="xs" variant="danger" name="status" value="rejected">Reject</SubmitButton>
                </ActionForm>
              </td>
            </tr>
          ))}
        </Table>
      </Panel>
    </div>
  );
}
