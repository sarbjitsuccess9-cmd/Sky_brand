"use client";

import { useActionState, useState } from "react";
import { Plus } from "lucide-react";
import { Sheet } from "@/components/ui/Interactive";
import { Button } from "@/components/ui/Button";
import { Field, FormError, Input, Select, Textarea } from "@/components/ui/Form";
import { formatINR } from "@/lib/format";
import { applyFundingAction, connectMarketplaceAction, createCampaignAction } from "./actions";
import { SubmitButton, useActionToast } from "../shared/client";

export function ConnectButton({ m }: { m: { id: number; name: string; store_url: string | null; connected: number } }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(connectMarketplaceAction, undefined);
  useActionToast(state, () => setOpen(false));
  return (
    <>
      <Button size="sm" variant={m.connected ? "outline" : "dark"} onClick={() => setOpen(true)}>
        {m.connected ? "Manage" : "Connect"}
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} title={`Connect ${m.name}`}>
        <form action={action} className="space-y-4 p-5">
          <input type="hidden" name="marketplace_id" value={m.id} />
          <p className="text-[14px] text-muted">Link your {m.name} seller account. Your Sky catalogue and stock levels sync both ways, and every order lands in one inbox.</p>
          <FormError message={state?.error} />
          <Field label="Your store link" htmlFor="mk-url" hint="The public link to your shop on this marketplace.">
            <Input id="mk-url" name="store_url" defaultValue={m.store_url ?? ""} placeholder="https://…" />
          </Field>
          <Field label="Seller API key (optional)" htmlFor="mk-key" hint="Your advisor can set this up with you on a call.">
            <Input id="mk-key" name="api_key" type="password" autoComplete="off" placeholder="Paste key" />
          </Field>
          <SubmitButton className="w-full" arrow>
            {m.connected ? "Update connection" : `Connect ${m.name}`}
          </SubmitButton>
        </form>
      </Sheet>
    </>
  );
}

export function NewCampaignButton() {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(createCampaignAction, undefined);
  useActionToast(state, () => setOpen(false));
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus className="size-4" /> New campaign
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} title="New ad campaign">
        <form action={action} className="space-y-4 p-5">
          <FormError message={state?.error} />
          <Field label="Campaign name" htmlFor="c-name">
            <Input id="c-name" name="name" required placeholder="Diwali — warm light" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Where" htmlFor="c-plat">
              <Select id="c-plat" name="platform" defaultValue="instagram">
                <option value="instagram">Instagram</option>
                <option value="facebook">Facebook</option>
                <option value="google">Google</option>
                <option value="amazon">Amazon ads</option>
                <option value="flipkart">Flipkart ads</option>
                <option value="meesho">Meesho ads</option>
              </Select>
            </Field>
            <Field label="Format" htmlFor="c-type">
              <Select id="c-type" name="type" defaultValue="reels">
                <option value="reels">Reels / video</option>
                <option value="carousel">Carousel</option>
                <option value="search">Search</option>
                <option value="shopping">Shopping</option>
                <option value="lead">Lead form</option>
              </Select>
            </Field>
            <Field label="Budget (₹)" htmlFor="c-budget">
              <Input id="c-budget" name="budget" inputMode="numeric" defaultValue="5000" />
            </Field>
            <Field label="Cities" htmlFor="c-cities">
              <Input id="c-cities" name="cities" placeholder="Pune, Mumbai" />
            </Field>
            <Field label="Starts" htmlFor="c-start">
              <Input id="c-start" name="start_date" type="date" />
            </Field>
            <Field label="Ends" htmlFor="c-end">
              <Input id="c-end" name="end_date" type="date" />
            </Field>
          </div>
          <Field label="Who should see it?" htmlFor="c-aud">
            <Textarea id="c-aud" name="audience" rows={2} placeholder="Women 25–45 into home decor and gifting" />
          </Field>
          <div className="flex gap-2">
            <Button type="submit" name="launch" value="0" variant="outline" className="flex-1">Save draft</Button>
            <Button type="submit" name="launch" value="1" className="flex-1">Launch</Button>
          </div>
        </form>
      </Sheet>
    </>
  );
}

export function ApplyFundingButton({ f }: { f: { id: number; plan_name: string; bank_name: string; min_amount: number | null; max_amount: number | null; tenure_months: number | null } }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(applyFundingAction, undefined);
  useActionToast(state, () => setOpen(false));
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        Apply
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} title={f.plan_name}>
        <form action={action} className="space-y-4 p-5">
          <input type="hidden" name="funding_option_id" value={f.id} />
          <p className="text-[14px] text-muted">
            {f.bank_name} · {f.min_amount ? formatINR(f.min_amount) : "—"} to {f.max_amount ? formatINR(f.max_amount) : "—"}
          </p>
          <FormError message={state?.error} />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Amount (₹)" htmlFor="f-amt">
              <Input id="f-amt" name="amount" inputMode="numeric" required defaultValue={f.min_amount ?? ""} />
            </Field>
            <Field label="Tenure (months)" htmlFor="f-ten">
              <Input id="f-ten" name="tenure" inputMode="numeric" defaultValue={f.tenure_months ?? ""} />
            </Field>
          </div>
          <Field label="What is it for?" htmlFor="f-notes">
            <Textarea id="f-notes" name="notes" rows={3} placeholder="Inventory for the festive season, a second machine…" />
          </Field>
          <p className="rounded-xl bg-mist p-3 text-[12px] text-muted">Keep your Udyam certificate and 6 months of bank statements ready — the funding desk will ask for them.</p>
          <SubmitButton className="w-full" arrow>
            Send application
          </SubmitButton>
        </form>
      </Sheet>
    </>
  );
}
