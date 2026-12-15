import Link from "next/link";
import { notFound } from "next/navigation";
import { can, requirePermission } from "@/features/admin/access";
import { ActionForm, SubmitButton } from "@/features/admin/components/ActionForm";
import { PageHeader, Panel, filterInput } from "@/features/admin/components/AdminUI";
import { Pill, inr, when } from "@/features/pros/components/ui";
import { setFranchiseStatusAction, saveFranchiseTermsAction } from "@/features/chains/actions";
import { getFranchise } from "@/features/chains/queries";

export const metadata = { title: "Franchise partner" };
const TONE: Record<string, "ok" | "warn" | "sale" | "muted"> = { approved: "ok", pending: "warn", suspended: "sale", rejected: "muted" };
const lab = "block text-[12px] font-semibold text-muted";
const mask = (l: string | null) => (l ? `••••${l}` : "—");

export default async function AdminFranchiseDetail({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("network", "view");
  const id = Number((await params).id);
  const f = await getFranchise(id);
  if (!f) notFound();
  const canEdit = await can("network", "edit");
  const docs = [["Agreement", f.franchise_agreement_document], ["GST certificate", f.gst_certificate], ["PAN", f.pan_image], ["Aadhaar", f.aadhaar_image], ["Business licence", f.business_license_image], ["Shop licence", f.shop_license_image], ["FSSAI", f.fssai_license_image]] as const;
  const row = (k: string, v: string | number | null | undefined) => <div key={k}><dt className="text-[12px] text-faint">{k}</dt><dd className="font-medium">{v === null || v === undefined || v === "" ? "—" : v}</dd></div>;
  return (
    <div>
      <PageHeader eyebrow={f.franchisee_code ?? `#${f.id}`} title={f.franchise_name || f.name} description={`${f.name} · ${f.email ?? ""} · ${f.mobile ?? ""}`}
        actions={<><Pill tone={TONE[f.approval_status] ?? "muted"}>{f.approval_status}</Pill><Link href="/admin/franchise" className="text-[13px] font-semibold text-brand">← All franchises</Link></>} />
      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <div className="space-y-4">
          <Panel title="Outlet and agreement">
            <dl className="grid gap-x-6 gap-y-2 text-[13.5px] sm:grid-cols-2">
              {row("Type", (f.franchise_type ?? "").replace(/_/g, " "))}{row("Category", f.franchise_category)}
              {row("Outlet", [f.outlet_type, f.outlet_ownership].filter(Boolean).join(" · "))}{row("Area", f.outlet_area_sqft ? `${f.outlet_area_sqft} sq ft` : null)}
              {row("Address", [f.outlet_address, f.outlet_city, f.outlet_state].filter(Boolean).join(", "))}{row("Manager", f.manager_name)}
              {row("Staff", f.staff_count)}{row("Monthly rent", f.monthly_rent ? inr(f.monthly_rent) : null)}
              {row("Agreement no.", f.franchise_agreement_number)}{row("Signed", f.franchise_agreement_date ? when(f.franchise_agreement_date) : null)}
              {row("Valid from", f.agreement_valid_from ? when(f.agreement_valid_from) : null)}{row("Valid until", f.agreement_valid_until ? when(f.agreement_valid_until) : null)}
              {row("Initial investment", f.initial_investment ? inr(f.initial_investment) : null)}{row("Payment terms", f.payment_terms)}
              {row("Plan", f.subscription_plan)}{row("Last sign-in", f.last_login_at ? when(f.last_login_at) : "never")}
            </dl>
          </Panel>
          <Panel title="Papers and identity">
            <dl className="mb-3 grid gap-x-6 gap-y-2 text-[13.5px] sm:grid-cols-2">{row("GST", f.gst_number)}{row("PAN", mask(f.pan_last4))}{row("Aadhaar", mask(f.aadhaar_last4))}{row("Bank account", `${mask(f.bank_last4)}${f.bank_name ? ` · ${f.bank_name}` : ""}`)}{row("IFSC", f.bank_ifsc_code)}{row("UPI", f.upi_id)}</dl>
            <ul className="flex flex-wrap gap-2 text-[13px]">{docs.map(([k, v]) => <li key={k} className={`rounded-full border px-3 py-1 ${v ? "border-ok/40 text-ok" : "border-line text-faint"}`}>{k}: {v ? "on file" : "missing"}</li>)}</ul>
          </Panel>
        </div>
        <div className="space-y-4">
          {canEdit && (
            <Panel title="Decision">
              <ActionForm action={setFranchiseStatusAction} className="space-y-2">
                <input type="hidden" name="id" value={f.id} />
                <input name="reason" placeholder="Reason (shown to them when rejecting or pausing)" className={`${filterInput} w-full`} />
                <div className="flex flex-wrap gap-1.5">
                  {f.approval_status !== "approved" && <SubmitButton name="status" value="approved" variant="ok" size="sm">Approve</SubmitButton>}
                  {f.approval_status === "pending" && <SubmitButton name="status" value="rejected" variant="danger" size="sm">Reject</SubmitButton>}
                  {f.approval_status === "approved" && <SubmitButton name="status" value="suspended" variant="danger" size="sm">Pause</SubmitButton>}
                  {["suspended", "rejected"].includes(f.approval_status) && <SubmitButton name="status" value="pending" variant="outline" size="sm">Back to review</SubmitButton>}
                </div>
                {f.rejection_reason && <p className="text-[12.5px] text-sale">Last reason: {f.rejection_reason}</p>}
              </ActionForm>
            </Panel>
          )}
          <Panel title="Territory, targets and commission">
            {canEdit ? (
              <ActionForm action={saveFranchiseTermsAction} className="space-y-2.5">
                <input type="hidden" name="id" value={f.id} />
                <label className={lab}>Territory name<input name="franchise_territory" defaultValue={f.franchise_territory ?? ""} className={`${filterInput} mt-1 w-full`} /></label>
                <label className={lab}>Cities<textarea name="territory_cities" defaultValue={f.territory_cities ?? ""} rows={2} className={`${filterInput} mt-1 h-auto w-full py-2`} placeholder="Kochi, Thrissur" /></label>
                <label className={lab}>States<input name="territory_states" defaultValue={f.territory_states ?? ""} className={`${filterInput} mt-1 w-full`} /></label>
                <label className={lab}>Pincodes<textarea name="territory_pincodes" defaultValue={f.territory_pincodes ?? ""} rows={2} className={`${filterInput} mt-1 h-auto w-full py-2`} /></label>
                <div className="grid grid-cols-2 gap-2">
                  <label className={lab}>Royalty %<input name="royalty_percentage" inputMode="decimal" defaultValue={f.royalty_percentage ?? ""} className={`${filterInput} mt-1 w-full`} /></label>
                  <label className={lab}>Monthly target (₹)<input name="minimum_monthly_target" inputMode="decimal" defaultValue={f.minimum_monthly_target ?? ""} className={`${filterInput} mt-1 w-full`} /></label>
                  <label className={lab}>Credit limit (₹)<input name="credit_limit" inputMode="decimal" defaultValue={f.credit_limit ?? ""} className={`${filterInput} mt-1 w-full`} /></label>
                  <label className={lab}>Security deposit (₹)<input name="security_deposit" inputMode="decimal" defaultValue={f.security_deposit ?? ""} className={`${filterInput} mt-1 w-full`} /></label>
                </div>
                <label className={lab}>Agreement valid until<input type="date" name="agreement_valid_until" defaultValue={f.agreement_valid_until ? String(f.agreement_valid_until).slice(0, 10) : ""} className={`${filterInput} mt-1 w-full`} /></label>
                <SubmitButton size="sm">Save terms</SubmitButton>
              </ActionForm>
            ) : (
              <dl className="space-y-2 text-[13.5px]">{row("Territory", f.franchise_territory)}{row("Cities", f.territory_cities)}{row("Royalty", f.royalty_percentage != null ? `${f.royalty_percentage}%` : null)}{row("Monthly target", f.minimum_monthly_target ? inr(f.minimum_monthly_target) : null)}</dl>
            )}
            <p className="mt-3 text-[12.5px] text-faint">Credit {f.credit_limit ? inr(f.credit_limit) : "—"} · owes {f.outstanding_balance ? inr(f.outstanding_balance) : "nothing"}</p>
          </Panel>
        </div>
      </div>
    </div>
  );
}
