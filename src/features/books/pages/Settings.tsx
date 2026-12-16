import { ActionForm, Field, FormGrid, Panel, SubmitButton, inputCls, selectCls } from "../components/kit";
import { ensureBooks } from "../core";
import { saveSettingsAction } from "../actions";
import { ENTITY_TYPES } from "../types";
import { GST_STATES } from "@/features/invoicing/gst";
import type { Ctx } from "./ctx";

export async function Settings({ a, disclaimer }: Ctx) {
  const s = await ensureBooks(a.owner);
  const chk = (k: string, label: string, on: number, hint?: string) => (
    <label className="flex items-start gap-2 text-[13.5px]"><input type="checkbox" name={k} value="1" defaultChecked={!!on} className="mt-0.5 size-4 accent-brand" /><span>{label}{hint && <span className="block text-[12px] text-muted">{hint}</span>}</span></label>
  );
  return (
    <Panel title="Your tax profile">
      <p className="mb-4 text-[13px] text-muted">This decides which due dates you see, which ITR form we suggest and how GST is split. {a.isStaff ? "Prefilled from the company set up in Staff & offices." : "Prefilled from your bill generator settings."}</p>
      <ActionForm action={saveSettingsAction} className="space-y-4">
        <FormGrid>
          <Field label="Business name"><input name="businessName" defaultValue={s.business_name} maxLength={190} className={inputCls} /></Field>
          <Field label="Business type"><select name="entityType" defaultValue={s.entity_type} className={selectCls}>{ENTITY_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select></Field>
          <Field label="PAN"><input name="pan" defaultValue={s.pan} maxLength={10} className={`${inputCls} uppercase`} /></Field>
          <Field label="GSTIN"><input name="gstin" defaultValue={s.gstin} maxLength={15} className={`${inputCls} uppercase`} /></Field>
          <Field label="State (if no GSTIN)"><select name="stateCode" defaultValue={s.state_code} className={selectCls}><option value="">-</option>{GST_STATES.filter((x) => !x.legacy).map((x) => <option key={x.code} value={x.code}>{x.name}</option>)}</select></Field>
          <Field label="GST return frequency"><select name="gstFiling" defaultValue={s.gst_filing} className={selectCls}><option value="monthly">Monthly</option><option value="quarterly">Quarterly (QRMP)</option></select></Field>
          <Field label="Presumptive taxation"><select name="presumptive" defaultValue={s.presumptive} className={selectCls}><option value="none">Not using it</option><option value="44AD">44AD - business</option><option value="44ADA">44ADA - profession</option></select></Field>
          <Field label="Preferred income-tax regime"><select name="taxRegime" defaultValue={s.tax_regime} className={selectCls}><option value="new">New regime</option><option value="old">Old regime</option></select></Field>
        </FormGrid>
        <div className="grid gap-3 sm:grid-cols-3">
          {chk("gstRegistered", "Registered for GST", s.gst_registered, "Adds GST return due dates")}
          {chk("tdsDeductor", "I deduct TDS", s.tds_deductor, "Adds TDS deposit and return dates")}
          {chk("auditApplicable", "Tax audit applies", s.audit_applicable, "ITR due date moves to 31 October")}
        </div>
        <SubmitButton>Save profile</SubmitButton>
      </ActionForm>
      <p className="mt-4 text-[12px] text-muted">{disclaimer}</p>
    </Panel>
  );
}
