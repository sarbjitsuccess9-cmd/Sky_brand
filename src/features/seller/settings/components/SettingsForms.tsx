"use client";

import { useActionState, useState } from "react";
import { LiquidSlider } from "@/components/ui/LiquidGlass";
import { Card, Field } from "../../ui/kit";
import { SubmitBtn, useActionToast } from "../../ui/client";
import { changePasswordAction, saveBankAction, saveProfileAction, saveStoreRulesAction } from "../actions";

type Rules = { store_tagline: string | null; default_courier_charge: number; free_shipping_over: number | null; default_eta_days: number; low_stock_threshold: number; return_window_days: number };

export function StoreRulesForm({ rules }: { rules: Rules }) {
  const [state, action] = useActionState(saveStoreRulesAction, undefined);
  useActionToast(state);
  const [low, setLow] = useState(rules.low_stock_threshold);
  const [ret, setRet] = useState(rules.return_window_days);
  return (
    <Card title="Store rules" subtitle="Defaults for every product. Override courier charges per city or product on Shipping.">
      <form action={action} className="grid gap-4 sm:grid-cols-3">
        <Field label="Store tagline" className="sm:col-span-3">
          <input name="store_tagline" maxLength={200} defaultValue={rules.store_tagline ?? ""} className="ph-input" placeholder="What makes your store special, in one line" />
        </Field>
        <Field label="Default courier charge (₹)">
          <input name="default_courier_charge" inputMode="decimal" defaultValue={rules.default_courier_charge} className="ph-input" />
        </Field>
        <Field label="Free delivery over (₹)" hint="Blank = never free">
          <input name="free_shipping_over" inputMode="decimal" defaultValue={rules.free_shipping_over ?? ""} className="ph-input" />
        </Field>
        <Field label="Delivery time (days)">
          <input name="default_eta_days" inputMode="numeric" defaultValue={rules.default_eta_days} className="ph-input" />
        </Field>
        <div className="sm:col-span-3 grid gap-5 sm:grid-cols-2 [--lq-checked:var(--phoenix-primary)]">
          <div>
            <p className="ph-label">Low-stock alert at <b className="ph-primary">{low}</b> units</p>
            <LiquidSlider value={low} onChange={setLow} label="Low-stock threshold" min={0} max={100} name="low_stock_threshold" />
          </div>
          <div>
            <p className="ph-label">Returns accepted for <b className="ph-primary">{ret}</b> days</p>
            <LiquidSlider value={ret} onChange={setRet} label="Return window in days" min={0} max={30} name="return_window_days" />
          </div>
        </div>
        <div className="sm:col-span-3"><SubmitBtn>Save store rules</SubmitBtn></div>
      </form>
    </Card>
  );
}

type Profile = Record<string, string | null>;

export function ProfileForm({ role, profile }: { role: "vendor" | "retailer"; profile: Profile }) {
  const [state, action] = useActionState(saveProfileAction, undefined);
  useActionToast(state);
  const v = (k: string) => profile[k] ?? "";
  return (
    <Card title="Profile & business" subtitle="Shown on your products and invoices.">
      <form action={action} className="grid gap-4 sm:grid-cols-2">
        {role === "vendor" ? (
          <>
            <Field label="Shop name"><input name="shop_name" required defaultValue={v("shop_name")} className="ph-input" /></Field>
            <Field label="Owner name"><input name="shop_owner" required defaultValue={v("shop_owner")} className="ph-input" /></Field>
            <Field label="Contact number"><input name="contact" defaultValue={v("contact")} className="ph-input" /></Field>
            <Field label="Business type"><input name="b_type" defaultValue={v("b_type")} className="ph-input" placeholder="Wholesaler, manufacturer…" /></Field>
          </>
        ) : (
          <>
            <Field label="Your name"><input name="name" required defaultValue={v("name")} className="ph-input" /></Field>
            <Field label="Mobile"><input name="mobile" required defaultValue={v("mobile")} className="ph-input" /></Field>
            <Field label="Store / company name"><input name="company_name" defaultValue={v("company_name")} className="ph-input" /></Field>
            <Field label="What you sell"><input name="business_category" defaultValue={v("business_category")} className="ph-input" /></Field>
            <Field label="Address" className="sm:col-span-2"><input name="company_address" defaultValue={v("company_address")} className="ph-input" /></Field>
            <Field label="City"><input name="company_city" defaultValue={v("company_city")} className="ph-input" /></Field>
            <Field label="State"><input name="company_state" defaultValue={v("company_state")} className="ph-input" /></Field>
            <Field label="Pincode"><input name="company_pincode" defaultValue={v("company_pincode")} className="ph-input" inputMode="numeric" /></Field>
            <Field label="Website"><input name="website_url" defaultValue={v("website_url")} className="ph-input" placeholder="https://" /></Field>
            <Field label="Message to buyers" className="sm:col-span-2"><textarea name="personal_message" rows={2} defaultValue={v("personal_message")} className="ph-input" /></Field>
          </>
        )}
        <Field label="Profile photo / logo" className="sm:col-span-2"><input type="file" name="avatar" accept="image/png,image/jpeg,image/webp" className="ph-input !h-auto py-2" /></Field>
        <div className="sm:col-span-2"><SubmitBtn>Save profile</SubmitBtn></div>
      </form>
    </Card>
  );
}

export function BankForm({ bank }: { bank: Profile }) {
  const [state, action] = useActionState(saveBankAction, undefined);
  useActionToast(state);
  const v = (k: string) => bank[k] ?? "";
  return (
    <Card title="Payouts" subtitle="Where we send your earnings.">
      <form action={action} className="grid gap-4 sm:grid-cols-2">
        <Field label="Account holder"><input name="bank_account_holder_name" defaultValue={v("bank_account_holder_name")} className="ph-input" /></Field>
        <Field label="Bank"><input name="bank_name" defaultValue={v("bank_name")} className="ph-input" /></Field>
        <Field label="Account number"><input name="bank_account_number" defaultValue={v("bank_account_number")} className="ph-input" inputMode="numeric" /></Field>
        <Field label="IFSC"><input name="bank_ifsc_code" defaultValue={v("bank_ifsc_code")} className="ph-input uppercase" /></Field>
        <Field label="Branch"><input name="bank_branch" defaultValue={v("bank_branch")} className="ph-input" /></Field>
        <Field label="UPI ID"><input name="upi_id" defaultValue={v("upi_id")} className="ph-input" placeholder="name@bank" /></Field>
        <div className="sm:col-span-2"><SubmitBtn>Save payout details</SubmitBtn></div>
      </form>
    </Card>
  );
}

export function PasswordForm() {
  const [state, action] = useActionState(changePasswordAction, undefined);
  useActionToast(state);
  return (
    <Card title="Password">
      <form action={action} className="grid gap-4 sm:grid-cols-3">
        <Field label="Current"><input type="password" name="current" required autoComplete="current-password" className="ph-input" /></Field>
        <Field label="New (8+ characters)"><input type="password" name="next" required minLength={8} autoComplete="new-password" className="ph-input" /></Field>
        <Field label="Repeat new"><input type="password" name="confirm" required minLength={8} autoComplete="new-password" className="ph-input" /></Field>
        <div className="sm:col-span-3"><SubmitBtn variant="secondary">Change password</SubmitBtn></div>
      </form>
    </Card>
  );
}
