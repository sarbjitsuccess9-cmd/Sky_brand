"use client";

import { useState } from "react";
import Link from "next/link";
import { Bell, ChevronDown, Crown, Download, KeyRound, LogOut, Pause, Play, Trash2, Wallet, CalendarPlus, StickyNote, Copy, Boxes } from "lucide-react";
import { ActionForm, SubmitButton } from "@/features/admin/components/ActionForm";
import { PLANS } from "@/features/admin/types";
import { cn } from "@/lib/utils";
import {
  addNoteAction, adjustStockAction, adjustWalletAction, anonymiseAction, changePlanAction, extendTrialAction, forceLogoutAction, passwordResetAction,
  reactivateAction, recordDuplicateAction, sendNotificationAction, suspendAction,
} from "../actions";

const input = "h-9 w-full rounded-xl border border-line bg-white px-3 text-[13px] outline-none focus:border-brand";
const area = "w-full rounded-xl border border-line bg-white px-3 py-2 text-[13px] outline-none focus:border-brand";

function Block({ icon: Icon, title, children, open, danger }: { icon: React.ComponentType<{ className?: string }>; title: string; children: React.ReactNode; open?: boolean; danger?: boolean }) {
  return (
    <details open={open} className={cn("group rounded-2xl border bg-white", danger ? "border-sale/25" : "border-line")}>
      <summary className="flex cursor-pointer list-none items-center gap-2.5 px-3.5 py-3 text-[13px] font-semibold text-ink [&::-webkit-details-marker]:hidden">
        <Icon className={cn("size-4", danger ? "text-sale" : "text-brand")} />
        <span className="flex-1">{title}</span>
        <ChevronDown className="size-4 text-faint transition group-open:rotate-180" />
      </summary>
      <div className="space-y-2 border-t border-line px-3.5 py-3">{children}</div>
    </details>
  );
}
const Hidden = ({ role, id }: { role: string; id: number }) => (
  <>
    <input type="hidden" name="role" value={role} />
    <input type="hidden" name="id" value={id} />
  </>
);

export type ActionPerms = { edit: boolean; plans: boolean; finance: boolean; messages: boolean; products: boolean; del: boolean; exportData: boolean };

export function UserActions({
  role, id, perms, suspended, anonymised, plan, products, planEnd, related, canSuspend,
}: {
  role: string; id: number; perms: ActionPerms; suspended: boolean; anonymised: boolean; plan: string | null; planEnd: string | null; canSuspend: boolean;
  products: { id: number; name: string; stock: string | null }[];
  related: { role: string; id: number; name: string; why: string; merged: boolean }[];
}) {
  const [dup, setDup] = useState(related.find((r) => !r.merged) ? `${related.find((r) => !r.merged)!.role}:${related.find((r) => !r.merged)!.id}` : "");
  if (anonymised) return <p className="rounded-2xl border border-line bg-white p-4 text-[13px] text-muted">This account was anonymised. Only the trail and export remain.</p>;
  return (
    <div className="space-y-2.5">
      {!perms.edit && <p className="rounded-xl bg-mist px-3 py-2 text-[12px] text-muted">You can look but not change this account — your role has read-only access to Users.</p>}

      {perms.edit && (
        <Block icon={StickyNote} title="Note or tag" open>
          <ActionForm action={addNoteAction} resetOnSuccess className="space-y-2">
            <Hidden role={role} id={id} />
            <textarea name="body" rows={3} maxLength={2000} placeholder="Only staff see this. e.g. “Asked for GST help on call, promised a call-back Monday.”" className={area} />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-1.5 text-[12px] text-muted"><input type="checkbox" name="pinned" value="1" /> Pin to top</label>
              <div className="flex gap-1.5">
                <SubmitButton size="sm" variant="outline" name="kind" value="note">Save note</SubmitButton>
              </div>
            </div>
          </ActionForm>
          <ActionForm action={addNoteAction} resetOnSuccess className="flex gap-1.5">
            <Hidden role={role} id={id} />
            <input type="hidden" name="kind" value="tag" />
            <input name="body" maxLength={40} placeholder="Tag, e.g. vip, refund-risk" className={input} />
            <SubmitButton size="sm" variant="outline">Tag</SubmitButton>
          </ActionForm>
        </Block>
      )}

      {perms.edit && perms.plans && role === "entrepreneur" && (
        <>
          <Block icon={Crown} title="Change plan">
            <ActionForm action={changePlanAction} className="space-y-2">
              <Hidden role={role} id={id} />
              <div className="grid grid-cols-2 gap-2">
                <select name="plan" defaultValue={plan ?? "spark"} className={input} aria-label="Plan">
                  {PLANS.map((p) => <option key={p} value={p}>{p[0]!.toUpperCase() + p.slice(1)}</option>)}
                </select>
                <input type="date" name="end_date" defaultValue={planEnd ?? ""} className={input} aria-label="Ends on" />
              </div>
              <input name="reason" placeholder="Why? (kept in the trail)" className={input} />
              <SubmitButton size="sm">Change plan</SubmitButton>
            </ActionForm>
          </Block>
          <Block icon={CalendarPlus} title="Extend plan / trial">
            <ActionForm action={extendTrialAction} className="space-y-2">
              <Hidden role={role} id={id} />
              <div className="grid grid-cols-[90px_1fr] gap-2">
                <input name="days" type="number" min={1} max={365} defaultValue={14} className={input} aria-label="Days" />
                <input name="reason" placeholder="Why?" className={input} />
              </div>
              <SubmitButton size="sm">Add days</SubmitButton>
            </ActionForm>
          </Block>
        </>
      )}

      {perms.edit && perms.messages && (
        <Block icon={Bell} title="Send a message">
          <ActionForm action={sendNotificationAction} resetOnSuccess className="space-y-2">
            <Hidden role={role} id={id} />
            <input name="title" maxLength={150} placeholder="Title" className={input} />
            <textarea name="body" rows={2} maxLength={450} placeholder="Message (optional)" className={area} />
            <input name="link" placeholder="Link inside Sky, e.g. /engine/billing (optional)" className={input} />
            <SubmitButton size="sm">Send</SubmitButton>
          </ActionForm>
        </Block>
      )}

      {perms.edit && perms.finance && role === "network" && (
        <Block icon={Wallet} title="Adjust wallet">
          <ActionForm action={adjustWalletAction} resetOnSuccess className="space-y-2">
            <Hidden role={role} id={id} />
            <input name="amount" type="number" step="0.01" placeholder="Amount in ₹ (− to deduct)" className={input} />
            <input name="reason" maxLength={255} placeholder="Reason — the member sees this on their ledger" className={input} />
            <SubmitButton size="sm" variant="dark">Apply adjustment</SubmitButton>
          </ActionForm>
        </Block>
      )}

      {perms.edit && perms.products && products.length > 0 && (
        <Block icon={Boxes} title="Correct stock">
          <ActionForm action={adjustStockAction} resetOnSuccess className="space-y-2">
            <Hidden role={role} id={id} />
            <select name="product_id" className={input} aria-label="Product">
              {products.map((p) => <option key={p.id} value={p.id}>{p.name.slice(0, 40)} (stock {p.stock ?? "—"})</option>)}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input name="delta" type="number" placeholder="+ add / − remove" className={input} />
              <select name="kind" className={input} aria-label="Kind"><option value="correction">Count correction</option><option value="restock">Restock</option><option value="damage">Damaged / lost</option><option value="adjust">Other</option></select>
            </div>
            <input name="reason" placeholder="Why?" className={input} />
            <SubmitButton size="sm" variant="dark">Record movement</SubmitButton>
          </ActionForm>
        </Block>
      )}

      {perms.edit && (
        <Block icon={KeyRound} title="Access">
          {role !== "admin" && (
            <ActionForm action={passwordResetAction}>
              <Hidden role={role} id={id} />
              <SubmitButton size="sm" variant="outline" className="w-full">E-mail a password-reset link</SubmitButton>
            </ActionForm>
          )}
          <ActionForm action={forceLogoutAction} className="space-y-1.5">
            <Hidden role={role} id={id} />
            <input name="reason" placeholder="Reason (optional)" className={input} />
            <SubmitButton size="sm" variant="outline" className="w-full"><LogOut className="size-3.5" /> Sign out on every device</SubmitButton>
          </ActionForm>
          {canSuspend && (
            <ActionForm action={suspended ? reactivateAction : suspendAction} className="space-y-1.5 border-t border-line pt-2">
              <Hidden role={role} id={id} />
              <input name="reason" placeholder={suspended ? "Why reactivate?" : "Why suspend? (required)"} className={input} />
              <SubmitButton size="sm" variant={suspended ? "ok" : "danger"} className="w-full">{suspended ? <><Play className="size-3.5" /> Reactivate account</> : <><Pause className="size-3.5" /> Suspend account</>}</SubmitButton>
            </ActionForm>
          )}
        </Block>
      )}

      {perms.edit && related.length > 0 && (
        <Block icon={Copy} title={`Possible duplicates (${related.length})`}>
          <ul className="space-y-1.5 text-[12.5px]">
            {related.map((r) => (
              <li key={`${r.role}${r.id}`} className="flex items-center justify-between gap-2">
                <Link href={`/admin/users/${r.role}/${r.id}`} className="min-w-0 truncate font-medium text-brand hover:underline">{r.name} · {r.role} #{r.id}</Link>
                <span className="shrink-0 text-muted">{r.merged ? "recorded" : r.why}</span>
              </li>
            ))}
          </ul>
          <ActionForm action={recordDuplicateAction} className="space-y-1.5 border-t border-line pt-2">
            <Hidden role={role} id={id} />
            <select name="dup_pick" value={dup} onChange={(e) => setDup(e.target.value)} className={input} aria-label="Duplicate account">
              {related.filter((r) => !r.merged).map((r) => <option key={`${r.role}:${r.id}`} value={`${r.role}:${r.id}`}>{r.name} ({r.role} #{r.id})</option>)}
            </select>
            <input type="hidden" name="dup_role" value={dup.split(":")[0]} />
            <input type="hidden" name="dup_id" value={dup.split(":")[1]} />
            <p className="text-[11.5px] text-muted">Only records that this account is the same person. Nothing is merged, moved or deleted.</p>
            <SubmitButton size="sm" variant="outline">Record as duplicate of this account</SubmitButton>
          </ActionForm>
        </Block>
      )}

      {perms.exportData && (
        <Block icon={Download} title="Export all data">
          <p className="text-[12px] text-muted">Everything we hold about this account (orders, payments, chats, sessions…). KYC numbers are masked. The export is recorded in the trail.</p>
          <div className="flex gap-2">
            <a href={`/admin/users/${role}/${id}/export?format=json`} className="inline-flex h-8 items-center rounded-full border border-line bg-white px-3 text-[12px] font-semibold hover:border-ink">JSON</a>
            <a href={`/admin/users/${role}/${id}/export?format=csv`} className="inline-flex h-8 items-center rounded-full border border-line bg-white px-3 text-[12px] font-semibold hover:border-ink">CSV</a>
          </div>
        </Block>
      )}

      {perms.del && role !== "admin" && (
        <Block icon={Trash2} title="Anonymise (erase personal data)" danger>
          <p className="text-[12px] text-muted">Removes name, contact, address, KYC and bank details and signs the person out for good. Orders and payments stay for accounting. This cannot be undone.</p>
          <ActionForm action={anonymiseAction} className="space-y-2">
            <Hidden role={role} id={id} />
            <input name="reason" placeholder="Reason / request reference (required)" className={input} />
            <input name="confirm" placeholder={`Type ANONYMISE ${id} to confirm`} autoComplete="off" className={input} />
            <SubmitButton size="sm" variant="danger" className="w-full">Erase personal data</SubmitButton>
          </ActionForm>
        </Block>
      )}
    </div>
  );
}
