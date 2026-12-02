"use client";

import { useActionState, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Send, X } from "lucide-react";
import { Field, btnClass } from "../../ui/kit";
import { SubmitBtn, useActionToast } from "../../ui/client";
import { addLeadAction, replyLeadAction, sendQuoteAction, setLeadStatusAction } from "../actions";
import type { LeadStatus } from "../queries";

type ProductOpt = { id: number; name: string };

export function ReplyBox({ leadId, quick }: { leadId: number; quick: string[] }) {
  const [state, action] = useActionState(replyLeadAction, undefined);
  const ref = useRef<HTMLTextAreaElement>(null);
  useActionToast(state, () => {
    if (ref.current) ref.current.value = "";
  });
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="lead_id" value={leadId} />
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
        {quick.map((q) => (
          <button
            key={q}
            type="button"
            className="ph-badge ph-badge-secondary shrink-0 cursor-pointer normal-case tracking-normal hover:opacity-80"
            onClick={() => {
              if (ref.current) {
                ref.current.value = q;
                ref.current.focus();
              }
            }}
          >
            {q}
          </button>
        ))}
      </div>
      <div className="flex items-end gap-2">
        <textarea
          ref={ref}
          name="body"
          required
          maxLength={2000}
          rows={2}
          placeholder="Write a reply… (price, delivery time, one question back)"
          className="ph-input min-h-0 flex-1 resize-none"
          style={{ minHeight: "3rem" }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) e.currentTarget.form?.requestSubmit();
          }}
        />
        <SubmitBtn className="h-12">
          <Send className="size-4" /> Send
        </SubmitBtn>
      </div>
    </form>
  );
}

export function LeadStatusForm({ leadId, status, quote, options }: { leadId: number; status: LeadStatus; quote: number | null; options: { value: LeadStatus; label: string }[] }) {
  const [state, action] = useActionState(setLeadStatusAction, undefined);
  useActionToast(state);
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="lead_id" value={leadId} />
      <Field label="Stage" className="min-w-[140px] flex-1">
        <select name="status" defaultValue={status} className="ph-input">
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Quote (₹)" className="w-[140px]">
        <input name="quote_amount" inputMode="decimal" defaultValue={quote ?? ""} placeholder="e.g. 45000" className="ph-input" />
      </Field>
      <SubmitBtn variant="phoenix">Update</SubmitBtn>
    </form>
  );
}

export function AddLead({ products }: { products: ProductOpt[] }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(addLeadAction, undefined);
  const router = useRouter();
  useActionToast(state, (s) => {
    setOpen(false);
    if (s.id) router.push(`/seller/leads?lead=${s.id}`);
  });
  if (!open)
    return (
      <button type="button" className={btnClass("primary", "md")} onClick={() => setOpen(true)}>
        <Plus className="size-4" /> Add a lead
      </button>
    );
  return (
    <div className="fixed inset-0 z-[80] grid place-items-center bg-black/40 p-4 backdrop-blur-sm" role="dialog" aria-modal aria-label="Add a lead">
      <form action={action} className="ph-card ph-rise w-full max-w-lg space-y-3 p-5" style={{ background: "var(--phoenix-card-bg)" }}>
        <div className="flex items-center justify-between">
          <h2 className="text-[17px] font-extrabold">Add a lead</h2>
          <button type="button" className={btnClass("ghost", "sm", true)} onClick={() => setOpen(false)} aria-label="Close">
            <X className="size-4" />
          </button>
        </div>
        <p className="ph-muted text-[13px]">From a call, WhatsApp or a walk-in — keep every enquiry in one place.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Buyer name">
            <input name="buyer_name" required minLength={2} maxLength={120} className="ph-input" />
          </Field>
          <Field label="Phone">
            <input name="buyer_phone" inputMode="tel" className="ph-input" placeholder="98XXXXXXXX" />
          </Field>
          <Field label="Email">
            <input name="buyer_email" type="email" className="ph-input" />
          </Field>
          <Field label="City">
            <input name="city" maxLength={80} className="ph-input" />
          </Field>
          <Field label="Product">
            <select name="product_id" className="ph-input" defaultValue={0}>
              <option value={0}>General enquiry</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Quantity">
            <input name="quantity" maxLength={60} className="ph-input" placeholder="e.g. 50 units" />
          </Field>
          <Field label="Came from" className="sm:col-span-2">
            <select name="source" className="ph-input" defaultValue="manual">
              <option value="manual">Phone / walk-in</option>
              <option value="whatsapp">WhatsApp</option>
              <option value="referral">Referral</option>
              <option value="storefront">My storefront</option>
              <option value="marketplace">Sky Brand marketplace</option>
              <option value="ad">An ad</option>
            </select>
          </Field>
          <Field label="What they need" className="sm:col-span-2">
            <textarea name="requirement" maxLength={2000} rows={3} className="ph-input" />
          </Field>
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" className={btnClass("ghost")} onClick={() => setOpen(false)}>
            Cancel
          </button>
          <SubmitBtn>Save lead</SubmitBtn>
        </div>
      </form>
    </div>
  );
}

export function QuoteForm({ requestId, products, suggested }: { requestId: number; products: ProductOpt[]; suggested: number | null }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(sendQuoteAction, undefined);
  const router = useRouter();
  useActionToast(state, (s) => {
    setOpen(false);
    if (s.id) router.push(`/seller/leads?lead=${s.id}`);
  });
  if (!open)
    return (
      <button type="button" className={btnClass("primary", "sm")} onClick={() => setOpen(true)}>
        <Send className="size-3.5" /> Send quote
      </button>
    );
  return (
    <form action={action} className="ph-rise mt-3 w-full space-y-3 rounded-2xl p-3" style={{ background: "var(--phoenix-gray-100)" }}>
      <input type="hidden" name="request_id" value={requestId} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Your total quote (₹)">
          <input name="quote_amount" required inputMode="decimal" defaultValue={suggested ?? ""} className="ph-input" />
        </Field>
        <Field label="Product (optional)">
          <select name="product_id" className="ph-input" defaultValue={0}>
            <option value={0}>—</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Message to the buyer">
        <textarea
          name="message"
          required
          minLength={10}
          maxLength={2000}
          rows={3}
          className="ph-input"
          defaultValue="Hello! We can supply this with GST invoice and delivery to your city. Samples available before the bulk order. Delivery time: "
        />
      </Field>
      <div className="flex justify-end gap-2">
        <button type="button" className={btnClass("ghost", "sm")} onClick={() => setOpen(false)}>
          Cancel
        </button>
        <SubmitBtn size="sm">
          <Send className="size-3.5" /> Send quote
        </SubmitBtn>
      </div>
    </form>
  );
}
