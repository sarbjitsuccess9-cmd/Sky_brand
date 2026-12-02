"use client";

import { useActionState, useRef, useState } from "react";
import { FileUp, PhoneCall, Plus, Trash2 } from "lucide-react";
import { Field } from "../../ui/kit";
import { SubmitBtn, useActionToast } from "../../ui/client";
import { addTurnoverAction, caRequestAction, deleteDocumentAction, deleteTurnoverAction, saveGstinAction, uploadDocumentAction } from "../actions";

type DocOpt = { value: string; label: string; hint: string; expires: boolean };

export function DocumentUpload({ types, initialType }: { types: DocOpt[]; initialType?: string }) {
  const [state, action] = useActionState(uploadDocumentAction, undefined);
  const [type, setType] = useState(initialType ?? types[0]?.value ?? "gstin");
  const [fileName, setFileName] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  useActionToast(state, () => {
    form.current?.reset();
    setFileName(null);
  });
  const meta = types.find((t) => t.value === type);
  return (
    <form ref={form} action={action} className="grid gap-3 sm:grid-cols-2">
      <Field label="Document">
        <select name="doc_type" className="ph-input" value={type} onChange={(e) => setType(e.target.value)}>
          {types.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Number" hint={meta?.hint}>
        <input name="doc_number" maxLength={60} className="ph-input uppercase" autoComplete="off" />
      </Field>
      <Field label="Issued on">
        <input type="date" name="issued_on" className="ph-input" />
      </Field>
      <Field label={meta?.expires ? "Valid until" : "Valid until (if any)"}>
        <input type="date" name="expires_on" className="ph-input" />
      </Field>
      <label className="ph-input flex cursor-pointer items-center gap-2 sm:col-span-2" style={{ height: "auto", padding: "0.75rem 0.8rem", borderStyle: "dashed" }}>
        <FileUp className="ph-primary size-4 shrink-0" />
        <span className="ph-muted truncate text-[13px]">{fileName ?? "Upload the certificate — PDF, JPG or PNG up to 10 MB"}</span>
        <input type="file" name="file" accept="application/pdf,image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => setFileName(e.target.files?.[0]?.name ?? null)} />
      </label>
      <div className="flex justify-end sm:col-span-2">
        <SubmitBtn>
          <FileUp className="size-4" /> Save document
        </SubmitBtn>
      </div>
    </form>
  );
}

export function DeleteDocument({ id }: { id: number }) {
  const [state, action] = useActionState(deleteDocumentAction, undefined);
  useActionToast(state);
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <SubmitBtn variant="ghost" size="sm" confirm="Remove this document?">
        <Trash2 className="size-3.5" />
        <span className="sr-only">Remove</span>
      </SubmitBtn>
    </form>
  );
}

export function GstinForm({ current }: { current: string | null }) {
  const [state, action] = useActionState(saveGstinAction, undefined);
  useActionToast(state);
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <Field label="GSTIN" className="min-w-[220px] flex-1" hint="Shown on every invoice you send.">
        <input name="gstin" defaultValue={current ?? ""} maxLength={15} required placeholder="27AABCH1234M1Z5" className="ph-input font-mono uppercase tracking-wider" />
      </Field>
      <SubmitBtn variant="phoenix">{current ? "Update" : "Save"}</SubmitBtn>
    </form>
  );
}

export function CaRequestForm({ services, phone, shop, initialService }: { services: { value: string; label: string; from: string }[]; phone: string | null; shop: string; initialService?: string }) {
  const [state, action] = useActionState(caRequestAction, undefined);
  const [service, setService] = useState(initialService ?? services[0]?.value ?? "gst_registration");
  const form = useRef<HTMLFormElement>(null);
  useActionToast(state, () => form.current?.reset());
  return (
    <form ref={form} action={action} className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {services.map((s) => (
          <label
            key={s.value}
            className="ph-card ph-hover cursor-pointer p-2.5 text-[12.5px] transition"
            style={service === s.value ? { borderColor: "var(--phoenix-primary)", boxShadow: "0 0 0 3px rgba(var(--phoenix-primary-rgb), .14)" } : undefined}
          >
            <input type="radio" name="service" value={s.value} checked={service === s.value} onChange={() => setService(s.value)} className="sr-only" />
            <span className="ph-strong block font-extrabold leading-snug">{s.label}</span>
            <span className="ph-muted block text-[11.5px]">{s.from}</span>
          </label>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Phone">
          <input name="contact_phone" required inputMode="tel" defaultValue={phone ?? ""} className="ph-input" />
        </Field>
        <Field label="Business name">
          <input name="business_name" defaultValue={shop} maxLength={200} className="ph-input" />
        </Field>
        <Field label="Best time to call">
          <select name="preferred_time" className="ph-input" defaultValue="">
            <option value="">Any time</option>
            <option>Morning (9–12)</option>
            <option>Afternoon (12–4)</option>
            <option>Evening (4–8)</option>
          </select>
        </Field>
      </div>
      <Field label="Anything the CA should know?">
        <textarea name="notes" rows={2} maxLength={1000} className="ph-input" placeholder="e.g. I sell clothes online from Jaipur, turnover about ₹30 lakh, no GST yet." />
      </Field>
      <SubmitBtn size="lg">
        <PhoneCall className="size-4" /> Request a CA call
      </SubmitBtn>
    </form>
  );
}

export function TurnoverForm({ min, max }: { min: string; max: string }) {
  const [state, action] = useActionState(addTurnoverAction, undefined);
  const form = useRef<HTMLFormElement>(null);
  useActionToast(state, () => form.current?.reset());
  return (
    <form ref={form} action={action} className="grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
      <Field label="Amount (₹)">
        <input name="amount" required inputMode="decimal" className="ph-input" placeholder="e.g. 85000" />
      </Field>
      <Field label="Date">
        <input type="date" name="entry_date" required min={min} max={max} defaultValue={max} className="ph-input" />
      </Field>
      <Field label="Where">
        <select name="channel" className="ph-input" defaultValue="Offline / counter">
          <option>Offline / counter</option>
          <option>Other marketplace</option>
          <option>Own website</option>
          <option>B2B / wholesale</option>
        </select>
      </Field>
      <SubmitBtn variant="phoenix">
        <Plus className="size-4" /> Add
      </SubmitBtn>
    </form>
  );
}

export function DeleteTurnover({ id }: { id: number }) {
  const [state, action] = useActionState(deleteTurnoverAction, undefined);
  useActionToast(state);
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <SubmitBtn variant="ghost" size="sm" confirm="Remove this entry?">
        <Trash2 className="size-3.5" />
        <span className="sr-only">Remove</span>
      </SubmitBtn>
    </form>
  );
}
