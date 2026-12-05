"use client";

import { useActionState, useRef } from "react";
import { Camera, ImagePlus, Trash2 } from "lucide-react";
import { Field, Input, Textarea } from "@/components/ui/Form";
import { Badge } from "@/components/ui/Bits";
import { saveAboutAction, saveContactAction, savePayoutAction, uploadProfileImageAction } from "../actions";
import type { MemberProfile } from "../queries";
import { Card, SaveRow } from "./kit";

export function ImagesCard({ p }: { p: MemberProfile }) {
  return (
    <Card title="Photo & banner" note="Your picture shows in the panel header, on your ID card and to your downline (if you allow it). JPG, PNG or WebP up to 10 MB.">
      <div className="grid gap-5 sm:grid-cols-[auto_1fr] sm:items-start">
        <ImageForm kind="avatar" src={p.avatar} />
        <ImageForm kind="banner" src={p.banner} />
      </div>
    </Card>
  );
}

function ImageForm({ kind, src }: { kind: "avatar" | "banner"; src: string | null }) {
  const [state, action, pending] = useActionState(uploadProfileImageAction, undefined);
  const file = useRef<HTMLInputElement>(null);
  const avatar = kind === "avatar";
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="kind" value={kind} />
      <p className="text-[12px] font-semibold uppercase tracking-wider text-faint">{avatar ? "Profile photo" : "Banner"}</p>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => file.current?.click()}
          className={`group relative grid shrink-0 place-items-center overflow-hidden bg-mist ring-1 ring-line ${avatar ? "size-24 rounded-full" : "h-24 w-full max-w-sm rounded-2xl"}`}
          aria-label={avatar ? "Change photo" : "Change banner"}
        >
          {src ? <img src={src} alt="" className="size-full object-cover" /> : avatar ? <Camera className="size-7 text-faint" /> : <ImagePlus className="size-7 text-faint" />}
          <span className="absolute inset-0 grid place-items-center bg-ink/55 text-[12px] font-semibold text-white opacity-0 transition group-hover:opacity-100">{pending ? "Uploading…" : "Change"}</span>
        </button>
        {!avatar && <div className="hidden text-[12.5px] text-muted sm:block">Wide pictures work best (3:1).</div>}
      </div>
      <input ref={file} type="file" name="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" onChange={(e) => e.currentTarget.form?.requestSubmit()} />
      <div className="flex items-center gap-3 text-[13px]">
        <button type="button" onClick={() => file.current?.click()} className="font-semibold text-brand">
          {src ? "Replace" : "Upload"}
        </button>
        {src && (
          <button name="remove" value="1" className="flex items-center gap-1 font-semibold text-sale" disabled={pending}>
            <Trash2 className="size-3.5" /> Remove
          </button>
        )}
        {state?.error && <span className="text-sale">{state.error}</span>}
        {state?.ok && <span className="text-ok">{state.message}</span>}
      </div>
    </form>
  );
}

export function AboutCard({ p }: { p: MemberProfile }) {
  const [state, action, pending] = useActionState(saveAboutAction, undefined);
  return (
    <Card title="About you" note="What your team sees on your card and profile. Your sign-in name stays the same.">
      <form action={action} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Display name" htmlFor="pf-dn">
            <Input id="pf-dn" name="display_name" defaultValue={p.displayName === p.name ? "" : p.displayName} placeholder={p.name} maxLength={80} />
          </Field>
          <Field label="Headline" htmlFor="pf-hl">
            <Input id="pf-hl" name="headline" defaultValue={p.headline} placeholder="Helping families start small businesses" maxLength={120} />
          </Field>
        </div>
        <Field label="Short bio" htmlFor="pf-bio">
          <Textarea id="pf-bio" name="bio" defaultValue={p.bio} maxLength={500} placeholder="Two lines about you and why you joined." />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          {(["instagram", "youtube", "facebook", "linkedin", "website"] as const).map((k) => (
            <Field key={k} label={k[0]!.toUpperCase() + k.slice(1)} htmlFor={`pf-${k}`}>
              <Input id={`pf-${k}`} name={k} type="url" defaultValue={p.socials[k]} placeholder="https://" />
            </Field>
          ))}
        </div>
        <SaveRow pending={pending} state={state} label="Save profile" />
      </form>
    </Card>
  );
}

export function ContactCard({ p }: { p: MemberProfile }) {
  const [state, action, pending] = useActionState(saveContactAction, undefined);
  return (
    <Card title="Contact & address" note="Used for deliveries and for Sky to reach you. Whether your team can see your phone is set in Privacy.">
      <form action={action} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Mobile" htmlFor="pf-mob">
            <Input id="pf-mob" name="mobile" type="tel" required defaultValue={p.mobile} />
          </Field>
          <Field label="WhatsApp" htmlFor="pf-wa">
            <Input id="pf-wa" name="whatsapp" type="tel" defaultValue={p.whatsapp} />
          </Field>
          <Field label="Alternate number" htmlFor="pf-alt">
            <Input id="pf-alt" name="alt_mobile" type="tel" defaultValue={p.altMobile} />
          </Field>
        </div>
        <Field label="Address line 1" htmlFor="pf-a1">
          <Input id="pf-a1" name="address_line1" defaultValue={p.address.line1} autoComplete="address-line1" />
        </Field>
        <Field label="Address line 2" htmlFor="pf-a2">
          <Input id="pf-a2" name="address_line2" defaultValue={p.address.line2} autoComplete="address-line2" />
        </Field>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="City" htmlFor="pf-city">
            <Input id="pf-city" name="city" defaultValue={p.address.city} />
          </Field>
          <Field label="State" htmlFor="pf-state">
            <Input id="pf-state" name="state" defaultValue={p.address.state} />
          </Field>
          <Field label="Pincode" htmlFor="pf-pin">
            <Input id="pf-pin" name="pincode" inputMode="numeric" maxLength={6} defaultValue={p.address.pincode} />
          </Field>
        </div>
        <SaveRow pending={pending} state={state} label="Save contact details" />
      </form>
    </Card>
  );
}

export function PayoutCard({ p }: { p: MemberProfile }) {
  const [state, action, pending] = useActionState(savePayoutAction, undefined);
  const k = p.kyc;
  return (
    <Card title="Payouts, nominee & KYC" note="Withdrawals go to the account below. Your account number stays masked; leave it blank to keep it.">
      <div className="mb-4 flex flex-wrap gap-2">
        <Badge tone={k.verified ? "ok" : "muted"}>{k.verified ? "KYC verified" : "KYC pending"}</Badge>
        <Badge tone={k.pan ? "ok" : "muted"}>PAN {k.pan || "not added"}</Badge>
        <Badge tone={k.aadhaar ? "ok" : "muted"}>Aadhaar {k.aadhaar || "not added"}</Badge>
        <Badge tone={k.hasBank ? "ok" : "muted"}>{k.hasBank ? "Payout method added" : "No payout method"}</Badge>
      </div>
      {!k.verified && <p className="mb-4 rounded-2xl bg-mist p-3 text-[13px] text-muted">To finish KYC, send your PAN and Aadhaar pictures to the network support team (Support tab). Usually done within 2 working days.</p>}
      <form action={action} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="UPI ID" htmlFor="pf-upi">
            <Input id="pf-upi" name="upi_id" defaultValue={p.payout.upi} placeholder="name@bank" />
          </Field>
          <Field label="Account holder" htmlFor="pf-hold">
            <Input id="pf-hold" name="bank_account_holder_name" defaultValue={p.payout.holder} />
          </Field>
          <Field label="Bank" htmlFor="pf-bank">
            <Input id="pf-bank" name="bank_name" defaultValue={p.payout.bankName} />
          </Field>
          <Field label="Branch" htmlFor="pf-br">
            <Input id="pf-br" name="bank_branch" defaultValue={p.payout.branch} />
          </Field>
          <Field label="Account number" htmlFor="pf-acct" hint={p.payout.hasAccount ? `Saved: ${p.payout.accountMasked}` : undefined}>
            <Input id="pf-acct" name="bank_account_number" inputMode="numeric" autoComplete="off" placeholder={p.payout.hasAccount ? p.payout.accountMasked : "Account number"} />
          </Field>
          <Field label="IFSC" htmlFor="pf-ifsc" hint={p.payout.ifsc ? `Saved: ${p.payout.ifsc.slice(0, 4)}•••••${p.payout.ifsc.slice(-2)}` : undefined}>
            <Input id="pf-ifsc" name="bank_ifsc_code" autoComplete="off" maxLength={11} placeholder={p.payout.ifsc ? "Leave blank to keep" : "HDFC0001234"} />
          </Field>
          <Field label="Nominee name" htmlFor="pf-nn">
            <Input id="pf-nn" name="nominee_name" defaultValue={p.payout.nomineeName} />
          </Field>
          <Field label="Relation" htmlFor="pf-nr">
            <Input id="pf-nr" name="nominee_relation" defaultValue={p.payout.nomineeRelation} placeholder="Spouse, parent…" />
          </Field>
        </div>
        <SaveRow pending={pending} state={state} label="Save payout details" />
      </form>
    </Card>
  );
}
