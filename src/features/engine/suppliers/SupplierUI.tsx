"use client";

import { useActionState, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Sheet } from "@/components/ui/Interactive";
import { Button } from "@/components/ui/Button";
import { Field, FormError, Input, Select, Textarea } from "@/components/ui/Form";
import { formatINR, toNumber } from "@/lib/format";
import { createPOAction, deleteSupplierAction, saveSupplierAction } from "./actions";
import { SubmitButton, useActionToast } from "../shared/client";
import type { Supplier } from "./queries";

const KINDS = [
  ["supplier", "Raw material supplier"],
  ["manufacturer", "Manufacturer / maker"],
  ["wholesaler", "Wholesaler"],
  ["logistics", "Logistics / courier"],
  ["service", "Service partner"],
] as const;

export function SupplierSheetButton({ supplier }: { supplier?: Supplier }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(saveSupplierAction, undefined);
  useActionToast(state, () => setOpen(false));
  return (
    <>
      {supplier ? (
        <button onClick={() => setOpen(true)} className="grid size-8 place-items-center rounded-full text-muted transition hover:bg-mist hover:text-brand" aria-label={`Edit ${supplier.name}`}>
          <Pencil className="size-4" />
        </button>
      ) : (
        <Button onClick={() => setOpen(true)} arrow>
          <Plus className="size-4" /> Add supplier
        </Button>
      )}
      <Sheet open={open} onClose={() => setOpen(false)} title={supplier ? `Edit ${supplier.name}` : "Add a supplier"}>
        <form action={action} className="space-y-4 p-5">
          {supplier && <input type="hidden" name="id" value={supplier.id} />}
          <FormError message={state?.error} />
          <Field label="Business name" htmlFor="s-name">
            <Input id="s-name" name="name" required defaultValue={supplier?.name} placeholder="Pune Walnut Works" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Type" htmlFor="s-kind">
              <Select id="s-kind" name="kind" defaultValue={supplier?.kind ?? "supplier"}>
                {KINDS.map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </Select>
            </Field>
            <Field label="Status" htmlFor="s-status">
              <Select id="s-status" name="status" defaultValue={supplier?.status ?? "active"}>
                <option value="active">Active</option>
                <option value="onboarding">Onboarding</option>
                <option value="paused">Paused</option>
              </Select>
            </Field>
            <Field label="Contact person" htmlFor="s-contact">
              <Input id="s-contact" name="contact_name" defaultValue={supplier?.contact_name ?? ""} />
            </Field>
            <Field label="Phone" htmlFor="s-phone">
              <Input id="s-phone" name="phone" type="tel" defaultValue={supplier?.phone ?? ""} />
            </Field>
            <Field label="Email" htmlFor="s-email" className="col-span-2">
              <Input id="s-email" name="email" type="email" defaultValue={supplier?.email ?? ""} />
            </Field>
            <Field label="City" htmlFor="s-city">
              <Input id="s-city" name="city" defaultValue={supplier?.city ?? ""} />
            </Field>
            <Field label="What they supply" htmlFor="s-cat">
              <Input id="s-cat" name="category" defaultValue={supplier?.category ?? ""} placeholder="Brass fittings" />
            </Field>
            <Field label="Payment terms" htmlFor="s-terms">
              <Input id="s-terms" name="payment_terms" defaultValue={supplier?.payment_terms ?? ""} placeholder="30 days" />
            </Field>
            <Field label="Rating (1–5)" htmlFor="s-rating">
              <Input id="s-rating" name="rating" inputMode="decimal" defaultValue={supplier?.rating ?? ""} />
            </Field>
          </div>
          <Field label="Notes" htmlFor="s-notes">
            <Textarea id="s-notes" name="notes" rows={3} defaultValue={supplier?.notes ?? ""} placeholder="Lead time, quality, MOQ…" />
          </Field>
          <div className="flex items-center justify-between gap-2 pt-2">
            {supplier ? (
              <button formAction={deleteSupplierAction} className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-sale">
                <Trash2 className="size-4" /> Remove
              </button>
            ) : (
              <span />
            )}
            <SubmitButton>{supplier ? "Save changes" : "Add supplier"}</SubmitButton>
          </div>
        </form>
      </Sheet>
    </>
  );
}

type Line = { item: string; qty: string; rate: string };

export function NewPOButton({ suppliers }: { suppliers: { id: number; name: string }[] }) {
  const [open, setOpen] = useState(false);
  const [lines, setLines] = useState<Line[]>([{ item: "", qty: "1", rate: "" }]);
  const [state, action] = useActionState(createPOAction, undefined);
  useActionToast(state, () => {
    setOpen(false);
    setLines([{ item: "", qty: "1", rate: "" }]);
  });
  const total = lines.reduce((n, l) => n + toNumber(l.qty) * toNumber(l.rate), 0);
  return (
    <>
      <Button variant="dark" onClick={() => setOpen(true)} disabled={!suppliers.length}>
        <Plus className="size-4" /> New purchase order
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} title="New purchase order">
        <form action={action} className="space-y-4 p-5">
          <input type="hidden" name="lines" value={JSON.stringify(lines)} />
          <FormError message={state?.error} />
          <Field label="Supplier" htmlFor="po-sup">
            <Select id="po-sup" name="supplier_id" required>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </Select>
          </Field>
          <div>
            <p className="mb-1.5 text-[13px] font-medium">Items</p>
            <div className="space-y-2">
              {lines.map((l, i) => (
                <div key={i} className="grid grid-cols-[1fr_64px_90px_32px] gap-2">
                  <Input value={l.item} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, item: e.target.value } : x)))} placeholder="Item" aria-label="Item" />
                  <Input value={l.qty} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, qty: e.target.value } : x)))} inputMode="numeric" aria-label="Quantity" />
                  <Input value={l.rate} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, rate: e.target.value } : x)))} inputMode="decimal" placeholder="₹ rate" aria-label="Rate" />
                  <button type="button" onClick={() => setLines(lines.length > 1 ? lines.filter((_, j) => j !== i) : lines)} className="grid place-items-center text-faint hover:text-sale" aria-label="Remove line">
                    <Trash2 className="size-4" />
                  </button>
                </div>
              ))}
            </div>
            <button type="button" onClick={() => setLines([...lines, { item: "", qty: "1", rate: "" }])} className="mt-2 text-[13px] font-semibold text-brand">
              + Add item
            </button>
          </div>
          <Field label="Expected delivery" htmlFor="po-date">
            <Input id="po-date" type="date" name="expected_date" />
          </Field>
          <div className="flex items-center justify-between rounded-2xl bg-mist p-4">
            <span className="text-[13px] text-muted">Total</span>
            <span className="font-display text-xl font-bold tabular-nums">{formatINR(total)}</span>
          </div>
          <div className="flex gap-2">
            <Button type="submit" name="send" value="0" variant="outline" className="flex-1">
              Save draft
            </Button>
            <Button type="submit" name="send" value="1" className="flex-1">
              Send to supplier
            </Button>
          </div>
        </form>
      </Sheet>
    </>
  );
}
