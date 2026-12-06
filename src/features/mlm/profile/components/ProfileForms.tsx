"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Camera, Eraser, ImagePlus, KeyRound, Mail, Trash2, UserX, ArrowRightLeft } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Field, Input, Textarea } from "@/components/ui/Form";
import { Sheet } from "@/components/ui/Interactive";
import { Badge } from "@/components/ui/Bits";
import { cancelAccountRequestAction, removeSignatureAction, requestAccountChangeAction, revealBiometricsAction, saveAboutAction, saveContactAction, savePayoutAction, saveSignatureAction, uploadProfileImageAction } from "../actions";
import type { MemberProfile, MyRequest } from "../queries";
import { Card, SaveRow } from "./kit";
import { GatedForm, usePasswordPrompt } from "./PasswordGate";
import { SignaturePad } from "./SignaturePad";
import { useToast } from "@/components/ui/Toast";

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

const fmtAadhaar = (v: string) => v.replace(/\D/g, "").slice(0, 12).replace(/(\d{4})(?=\d)/g, "$1 ");

/** Personal information + biometrics + social: one form, one "Save Information" button, password-gated. */
export function MainProfileForm({ p, onEmail }: { p: MemberProfile; onEmail: () => void }) {
  const [state, dispatch, pending] = useActionState(saveAboutAction, undefined);
  const formRef = useRef<HTMLFormElement>(null);
  const [aadhaar, setAadhaar] = useState("");
  const [reveal, setReveal] = useState<{ aadhaar: string; pan: string } | null>(null);
  const { ask, modal } = usePasswordPrompt();
  const { toast } = useToast();
  useEffect(() => {
    if (state?.ok) setAadhaar("");
  }, [state]);
  useEffect(() => {
    if (!reveal) return;
    const t = setTimeout(() => setReveal(null), 30_000); // the full numbers disappear again after 30 s
    return () => clearTimeout(t);
  }, [reveal]);
  const doReveal = async () => {
    let err: string | undefined;
    for (let tries = 0; tries < 3; tries++) {
      const pw = await ask(err);
      if (!pw) return;
      const fd = new FormData();
      fd.set("confirm_password", pw);
      const r = await revealBiometricsAction(undefined, fd);
      if (r?.reveal) return setReveal(r.reveal);
      err = r?.error;
      if (!r?.needsPassword) return toast({ kind: "error", title: "Couldn't reveal", body: r?.error });
    }
  };
  const k = p.kyc;
  return (
    <Card id="details" title="Your information" note="Change what you need, then press Save information. We'll ask for your password first.">
      <GatedForm dispatch={dispatch} state={state} formRef={formRef} className="space-y-6">
        <section className="space-y-3">
          <h3 className="text-[12px] font-bold uppercase tracking-[0.14em] text-faint">Personal information</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Username" htmlFor="pf-user" hint="Your member ID. It can't be changed.">
              <Input id="pf-user" value={p.code} readOnly disabled />
            </Field>
            <Field label="Your full name" htmlFor="pf-dn" hint={p.displayName === p.name ? undefined : `Sign-in name: ${p.name}`}>
              <Input id="pf-dn" name="display_name" defaultValue={p.displayName === p.name ? "" : p.displayName} placeholder={p.name} maxLength={80} />
            </Field>
            <Field label="Your e-mail" htmlFor="pf-mail" hint="Changing it needs a code we email to the new address.">
              <div className="flex gap-2">
                <Input id="pf-mail" value={p.email ?? ""} readOnly placeholder="No email yet" />
                <Button type="button" variant="outline" onClick={onEmail}>
                  <Mail className="size-4" /> {p.email ? "Change" : "Add"}
                </Button>
              </div>
            </Field>
            <Field label="Your phone no." htmlFor="pf-mob">
              <Input id="pf-mob" name="mobile" type="tel" required defaultValue={p.mobile} />
            </Field>
            <Field label="Headline" htmlFor="pf-hl" className="sm:col-span-2">
              <Input id="pf-hl" name="headline" defaultValue={p.headline} placeholder="Helping families start small businesses" maxLength={120} />
            </Field>
            <Field label="Short bio" htmlFor="pf-bio" className="sm:col-span-2">
              <Textarea id="pf-bio" name="bio" defaultValue={p.bio} maxLength={500} placeholder="Two lines about you and why you joined." />
            </Field>
          </div>
        </section>

        <section className="space-y-3">
          <h3 className="text-[12px] font-bold uppercase tracking-[0.14em] text-faint">Biometrics &amp; KYC</h3>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Date of birth" htmlFor="pf-dob">
              <Input id="pf-dob" name="dob" type="date" defaultValue={p.dob} max={new Date().toISOString().slice(0, 10)} />
            </Field>
            <Field label="Aadhaar no." htmlFor="pf-aad" hint={k.hasAadhaar ? `Saved: ${k.aadhaar}. Leave blank to keep.` : "Needed for KYC and payouts."}>
              <Input id="pf-aad" name="aadhaar" inputMode="numeric" autoComplete="off" placeholder={k.aadhaar || "0000 0000 0000"} value={aadhaar} onChange={(e) => setAadhaar(fmtAadhaar(e.target.value))} />
            </Field>
            <Field label="PAN no." htmlFor="pf-pan" hint={k.hasPan ? `Saved: ${k.pan}. Leave blank to keep.` : "Format AAAAA9999A."}>
              <Input id="pf-pan" name="pan" autoComplete="off" maxLength={10} className="uppercase" placeholder={k.pan || "ABCDE1234F"} />
            </Field>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[13px]">
            <button type="button" onClick={doReveal} className="font-semibold text-brand" disabled={!k.hasAadhaar && !k.hasPan}>
              Reveal saved numbers (asks for your password)
            </button>
            {reveal && (
              <span className="rounded-xl bg-mist px-3 py-1.5 font-mono text-[13px]" role="status">
                {reveal.aadhaar || "—"} · {reveal.pan || "—"}
              </span>
            )}
          </div>
          <p className="text-[12.5px] text-muted">Stored encrypted. Everywhere else only the last digits show (XXXX XXXX 1234).</p>
        </section>

        <section className="space-y-3">
          <h3 className="text-[12px] font-bold uppercase tracking-[0.14em] text-faint">Social</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {(["facebook", "youtube", "instagram", "x", "linkedin", "website"] as const).map((n) => (
              <Field key={n} label={n === "x" ? "X (Twitter)" : n[0]!.toUpperCase() + n.slice(1)} htmlFor={`pf-${n}`}>
                <Input id={`pf-${n}`} name={n} type="url" defaultValue={p.socials[n]} placeholder="https://" />
              </Field>
            ))}
          </div>
        </section>

        <SaveRow
          pending={pending}
          state={state}
          label="Save information"
          extra={
            <Button type="button" variant="ghost" onClick={() => confirm("Discard the changes you haven't saved?") && formRef.current?.reset()}>
              Cancel changes
            </Button>
          }
        />
      </GatedForm>
      {modal}
    </Card>
  );
}

export function PasswordCard({ onOpen }: { onOpen: () => void }) {
  return (
    <Card title="Change password" note="We email you a 6-digit code, and you confirm with your current password. Other devices are signed out afterwards.">
      <Button variant="outline" onClick={onOpen}>
        <KeyRound className="size-4" /> Change my password
      </Button>
    </Card>
  );
}

export function ContactCard({ p }: { p: MemberProfile }) {
  const [state, dispatch, pending] = useActionState(saveContactAction, undefined);
  return (
    <Card title="Address & other numbers" note="Used for deliveries and for Sky to reach you. Whether your team can see your phone is set in Privacy.">
      <GatedForm dispatch={dispatch} state={state} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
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
        <SaveRow pending={pending} state={state} label="Save address" />
      </GatedForm>
    </Card>
  );
}

export function PayoutCard({ p }: { p: MemberProfile }) {
  const [state, dispatch, pending] = useActionState(savePayoutAction, undefined);
  const k = p.kyc;
  return (
    <Card title="Payouts & nominee" note="Withdrawals go to the account below. Your account number stays masked; leave it blank to keep it.">
      <div className="mb-4 flex flex-wrap gap-2">
        <Badge tone={k.verified ? "ok" : "muted"}>{k.verified ? "KYC verified" : "KYC pending"}</Badge>
        <Badge tone={k.hasBank ? "ok" : "muted"}>{k.hasBank ? "Payout method added" : "No payout method"}</Badge>
      </div>
      <GatedForm dispatch={dispatch} state={state} className="space-y-3">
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
      </GatedForm>
    </Card>
  );
}

export function SignatureCard({ p }: { p: MemberProfile }) {
  const { toast } = useToast();
  const { ask, modal } = usePasswordPrompt();
  const [busy, setBusy] = useState(false);
  const [blob, setBlob] = useState<Blob | null>(null); // what is currently drawn (null = empty pad)
  const run = async (fn: (fd: FormData) => Promise<{ ok?: boolean; error?: string; message?: string; needsPassword?: boolean } | undefined>, attach?: (fd: FormData) => void) => {
    let err: string | undefined;
    for (let tries = 0; tries < 3; tries++) {
      const pw = await ask(err);
      if (!pw) return false;
      const fd = new FormData();
      fd.set("confirm_password", pw);
      attach?.(fd);
      setBusy(true);
      const r = await fn(fd);
      setBusy(false);
      if (r?.ok) {
        toast({ kind: "success", title: r.message ?? "Done" });
        return true;
      }
      err = r?.error;
      if (!r?.needsPassword) {
        toast({ kind: "error", title: "That didn't save", body: r?.error });
        return false;
      }
    }
    return false;
  };
  return (
    <Card title="Signature" note="Appears on your ID card. Draw it with your finger or mouse; only a small PNG is kept.">
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Badge tone={p.signature ? "ok" : "sale"}>{p.signature ? "Signature verified" : "No signature added"}</Badge>
        {p.signature && <img src={p.signature} alt="Your saved signature" className="h-14 rounded-lg bg-mist p-1" />}
      </div>
      <SignaturePad onChange={setBlob} />
      <div className="mt-3 flex flex-wrap gap-2">
        <Button disabled={!blob || busy} onClick={() => run((fd) => saveSignatureAction(undefined, fd), (fd) => fd.set("file", blob!, "signature.png"))}>
          Save signature
        </Button>
        {p.signature && (
          <Button variant="outline" disabled={busy} onClick={() => confirm("Remove your saved signature?") && run((fd) => removeSignatureAction(undefined, fd))}>
            <Eraser className="size-4" /> Remove signature
          </Button>
        )}
      </div>
      {modal}
    </Card>
  );
}

export function DangerZone({ requests }: { requests: MyRequest[] }) {
  const [kind, setKind] = useState<null | "transfer" | "delete">(null);
  const [state, dispatch, pending] = useActionState(requestAccountChangeAction, undefined);
  const { toast } = useToast();
  useEffect(() => {
    if (state?.ok) {
      setKind(null);
      toast({ kind: "success", title: "Request sent", body: state.message });
    }
  }, [state, toast]);
  const open = (k: string) => requests.find((r) => r.kind === k && r.status === "pending");
  return (
    <Card title="Danger zone" note="These are requests: our team reviews them and nothing is removed instantly.">
      <div className="grid gap-3 sm:grid-cols-2">
        {([
          ["transfer", "Transfer ownership", "Hand this account to someone you trust. We verify both of you first.", ArrowRightLeft],
          ["delete", "Delete my account", "Ask us to close it. If approved, your data is kept for 15 days, then cleared.", UserX],
        ] as const).map(([k, t, d, Icon]) => (
          <div key={k} className="rounded-2xl border border-sale/30 bg-sale/5 p-4">
            <Icon className="size-5 text-sale" />
            <p className="mt-2 text-[14px] font-bold">{t}</p>
            <p className="mt-0.5 text-[12.5px] text-muted">{d}</p>
            {open(k) ? (
              <button className="mt-3 text-[13px] font-semibold text-sale" onClick={() => void cancelAccountRequestAction(open(k)!.id).then(() => toast({ kind: "info", title: "Request cancelled" }))}>
                Request pending · cancel it
              </button>
            ) : (
              <Button size="sm" variant="outline" className="mt-3" onClick={() => setKind(k)}>
                Request…
              </Button>
            )}
          </div>
        ))}
      </div>
      {requests.filter((r) => r.status !== "pending" && r.status !== "cancelled").slice(0, 3).map((r) => (
        <p key={r.id} className="mt-3 text-[12.5px] text-muted">
          {r.kind === "delete" ? "Delete request" : "Transfer request"}: <b>{r.status}</b>
          {r.staffNote ? ` — ${r.staffNote}` : ""}
          {r.purgeAfter ? ` (data kept until ${r.purgeAfter.slice(0, 10)})` : ""}
        </p>
      ))}
      <Sheet open={kind !== null} onClose={() => setKind(null)} title={kind === "delete" ? "Request account deletion" : "Request ownership transfer"}>
        {kind && (
          <GatedForm dispatch={dispatch} state={state} className="space-y-3 p-5">
            <input type="hidden" name="kind" value={kind} />
            {kind === "transfer" && (
              <Field label="Email of the new owner" htmlFor="rq-mail">
                <Input id="rq-mail" name="new_owner_email" type="email" required />
              </Field>
            )}
            <Field label="Anything we should know? (optional)" htmlFor="rq-note">
              <Textarea id="rq-note" name="note" maxLength={600} />
            </Field>
            <p className="text-[12.5px] text-muted">{kind === "delete" ? "Pending payouts and orders are settled first. Your wallet balance must be withdrawn or cleared." : "The new owner must already be a verified member or sign up first."}</p>
            <Button type="submit" variant="danger" disabled={pending}>
              {pending ? "Sending…" : "Send request"}
            </Button>
          </GatedForm>
        )}
      </Sheet>
    </Card>
  );
}
