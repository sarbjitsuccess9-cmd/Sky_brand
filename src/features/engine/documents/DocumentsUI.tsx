"use client";

import { useActionState, useState } from "react";
import { FileUp } from "lucide-react";
import { Sheet } from "@/components/ui/Interactive";
import { Button } from "@/components/ui/Button";
import { Field, FormError, Input, Textarea } from "@/components/ui/Form";
import { formatINR } from "@/lib/format";
import { applyRegistrationAction, saveKycAction } from "./actions";
import { SubmitButton, useActionToast } from "../shared/client";

export function ApplyButton({ type, disabled }: { type: { id: number; name: string; price: number; description: string | null }; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<string | null>(null);
  const [state, action] = useActionState(applyRegistrationAction, undefined);
  useActionToast(state, () => setOpen(false));
  return (
    <>
      <Button size="sm" variant={disabled ? "outline" : "dark"} disabled={disabled} onClick={() => setOpen(true)}>
        {disabled ? "On file" : "Start"}
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} title={type.name}>
        <form action={action} className="space-y-4 p-5">
          <input type="hidden" name="registration_type_id" value={type.id} />
          <p className="text-[14px] text-muted">{type.description}</p>
          <div className="flex items-center justify-between rounded-2xl bg-mist p-4 text-[13px]">
            <span>Sky service fee</span>
            <span className="font-display text-lg font-bold">{type.price ? formatINR(type.price) : "Free"}</span>
          </div>
          <FormError message={state?.error} />
          <Field label="Number (if you already have one)" htmlFor="r-num" hint="Leave empty and we'll file it for you.">
            <Input id="r-num" name="registration_number" />
          </Field>
          <div>
            <p className="mb-1.5 text-[13px] font-medium">Supporting document</p>
            <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-dashed border-line bg-mist p-4 text-[13px] text-muted transition hover:border-brand">
              <FileUp className="size-5 text-brand" />
              <span className="min-w-0 flex-1 truncate">{file ?? "PDF or photo — certificate, ID or address proof"}</span>
              <input type="file" name="document" accept="application/pdf,image/*" className="sr-only" onChange={(e) => setFile(e.target.files?.[0]?.name ?? null)} />
            </label>
          </div>
          <Field label="Anything we should know?" htmlFor="r-notes">
            <Textarea id="r-notes" name="notes" rows={3} />
          </Field>
          <SubmitButton className="w-full" arrow>
            Submit for review
          </SubmitButton>
        </form>
      </Sheet>
    </>
  );
}

export function KycForm({ gstin, pan, aadhaarMasked, hasDocs }: { gstin: string; pan: string; aadhaarMasked: string; hasDocs: { gst: boolean; pan: boolean; aadhaar: boolean } }) {
  const [state, action] = useActionState(saveKycAction, undefined);
  useActionToast(state);
  return (
    <form action={action} className="space-y-4">
      <FormError message={state?.error} />
      <div className="grid gap-4 md:grid-cols-3">
        <KycField name="gstin" label="GSTIN" value={gstin} placeholder="27AABCH1234M1Z5" fileName="gst_certificate_image" hasDoc={hasDocs.gst} />
        <KycField name="pan_number" label="PAN" value={pan} placeholder="ABCDE1234F" fileName="pan_image" hasDoc={hasDocs.pan} />
        <KycField name="aadhaar_number" label="Aadhaar (owner)" value="" placeholder={aadhaarMasked || "12 digits"} fileName="aadhaar_image" hasDoc={hasDocs.aadhaar} />
      </div>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[12px] text-faint">Stored securely and only used for verification and invoices.</p>
        <SubmitButton>Save IDs</SubmitButton>
      </div>
    </form>
  );
}

function KycField({ name, label, value, placeholder, fileName, hasDoc }: { name: string; label: string; value: string; placeholder: string; fileName: string; hasDoc: boolean }) {
  const [file, setFile] = useState<string | null>(null);
  return (
    <div className="rounded-2xl border border-line p-4">
      <Field label={label} htmlFor={`k-${name}`}>
        <Input id={`k-${name}`} name={name} defaultValue={value} placeholder={placeholder} className="font-mono uppercase" />
      </Field>
      <label className="mt-3 flex cursor-pointer items-center gap-2 text-[12px] font-semibold text-brand">
        <FileUp className="size-4" />
        <span className="truncate">{file ?? (hasDoc ? "Replace document ✓ on file" : "Upload document")}</span>
        <input type="file" name={fileName} accept="application/pdf,image/*" className="sr-only" onChange={(e) => setFile(e.target.files?.[0]?.name ?? null)} />
      </label>
    </div>
  );
}
