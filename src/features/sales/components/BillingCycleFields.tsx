"use client";

import { useState } from "react";
import { Repeat } from "lucide-react";
import { Input, Label, Select } from "@/components/ui/Form";
import { BILLING_CYCLES, type ProductBilling } from "../billing-label";

/**
 * Drop-in section for a product form. Posts three fields: billing_cycle, billing_price, billing_trial_days.
 * After saving the product, call saveProductBilling(ownerId, productId, formData) from "@/features/sales/billing".
 *   <BillingCycleFields defaultValue={await getProductBilling(id)} />
 */
export function BillingCycleFields({ defaultValue }: { defaultValue?: ProductBilling | null }) {
  const [cycle, setCycle] = useState(defaultValue?.cycle ?? "one_time");
  const sub = cycle !== "one_time";
  return (
    <fieldset className="rounded-2xl border border-line bg-white p-4">
      <legend className="flex items-center gap-1.5 px-1 text-[13px] font-semibold"><Repeat className="size-4 text-brand" /> How do customers pay?</legend>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className={sub ? "" : "sm:col-span-3"}>
          <Label htmlFor="billing_cycle">Billing</Label>
          <Select id="billing_cycle" name="billing_cycle" value={cycle} onChange={(e) => setCycle(e.target.value as typeof cycle)}>
            {BILLING_CYCLES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </Select>
        </div>
        {sub && (
          <>
            <div>
              <Label htmlFor="billing_price">Price per {BILLING_CYCLES.find((c) => c.value === cycle)?.per} (₹)</Label>
              <Input id="billing_price" name="billing_price" inputMode="decimal" defaultValue={defaultValue?.price ?? ""} placeholder="Same as product price" />
            </div>
            <div>
              <Label htmlFor="billing_trial_days">Free trial (days)</Label>
              <Input id="billing_trial_days" name="billing_trial_days" inputMode="numeric" defaultValue={defaultValue?.trialDays ?? 0} />
            </div>
          </>
        )}
      </div>
      <p className="mt-2 text-[12px] text-muted">{sub ? "Customers are billed again every cycle until they cancel." : "A single payment. Choose a subscription for memberships, boxes, courses or software."}</p>
    </fieldset>
  );
}
