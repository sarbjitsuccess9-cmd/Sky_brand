"use client";

import { useState } from "react";
import { BellRing, CalendarClock, Pause, Play, Plus, RefreshCw, Repeat, Send, Trash2, XCircle } from "lucide-react";
import { ActionForm, ConfirmButton, SubmitButton } from "@/features/admin/components/ActionForm";
import { addLeadsAction, batchStatusAction, continueAction, deleteBatchAction, remindAction, rescheduleAction, retargetAction, saveSetAction, sendBatchAction, withdrawLeadAction } from "../actions";
import type { Facets } from "../audience";
import type { AudienceFilter } from "../types";
import { LeadFields } from "./LeadFields";
import { Targeting, type SetOption } from "./Targeting";

const inp = "h-9 rounded-full border border-line bg-white px-3.5 text-[13px] outline-none focus:border-brand";
const Id = ({ id }: { id: number }) => <input type="hidden" name="id" value={id} />;

/** The buttons staff use on a batch, depending on where it is. */
export function BatchControls({ id, status, sendAt, canEdit, canDelete, hasOffers }: { id: number; status: string; sendAt: string | null; canEdit: boolean; canDelete: boolean; hasOffers: boolean }) {
  if (!canEdit) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {(status === "draft" || status === "scheduled") && (
        <ActionForm action={sendBatchAction}><Id id={id} /><SubmitButton size="md"><Send className="size-4" /> Send now</SubmitButton></ActionForm>
      )}
      {status === "live" && (
        <>
          <ActionForm action={continueAction}><Id id={id} /><SubmitButton variant="dark" size="md" title="Deliver to anyone in the same audience who has room today"><RefreshCw className="size-4" /> Continue with same audience</SubmitButton></ActionForm>
          <ActionForm action={remindAction}><Id id={id} /><SubmitButton variant="outline" size="md"><BellRing className="size-4" /> Remind unanswered</SubmitButton></ActionForm>
          <ActionForm action={batchStatusAction}><Id id={id} /><input type="hidden" name="to" value="paused" /><SubmitButton variant="outline" size="md"><Pause className="size-4" /> Pause</SubmitButton></ActionForm>
        </>
      )}
      {status === "paused" && (
        <ActionForm action={batchStatusAction}><Id id={id} /><input type="hidden" name="to" value="live" /><SubmitButton size="md"><Play className="size-4" /> Resume</SubmitButton></ActionForm>
      )}
      {!["done", "cancelled"].includes(status) && (
        <ActionForm action={batchStatusAction}><Id id={id} /><input type="hidden" name="to" value="cancelled" /><ConfirmButton confirmLabel="Click again to cancel the batch"><XCircle className="size-4" /> Cancel batch</ConfirmButton></ActionForm>
      )}
      {canDelete && !hasOffers && (
        <ActionForm action={deleteBatchAction}><Id id={id} /><ConfirmButton confirmLabel="Click again to delete"><Trash2 className="size-4" /> Delete</ConfirmButton></ActionForm>
      )}
      {(status === "draft" || status === "scheduled") && (
        <ActionForm action={rescheduleAction} className="flex items-center gap-1.5">
          <Id id={id} />
          <input type="datetime-local" name="send_at" defaultValue={sendAt ? sendAt.slice(0, 16).replace(" ", "T") : ""} className={inp} aria-label="Send at" />
          <SubmitButton variant="outline" size="md"><CalendarClock className="size-4" /> {status === "scheduled" ? "Reschedule" : "Schedule"}</SubmitButton>
        </ActionForm>
      )}
    </div>
  );
}

export function AddLeadsPanel({ id, categories, fixed }: { id: number; categories: string[]; fixed: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-white px-4 text-[13px] font-semibold hover:border-ink"><Plus className="size-4" /> Add leads</button>
      ) : (
        <ActionForm action={addLeadsAction} resetOnSuccess onSuccess={() => setOpen(false)} className="space-y-3 rounded-2xl border border-line bg-white p-4">
          <Id id={id} />
          <LeadFields categories={categories} showAssign={fixed} />
          <div className="flex gap-2"><SubmitButton>Add to this batch</SubmitButton><button type="button" onClick={() => setOpen(false)} className="h-10 rounded-full px-4 text-[13px] font-semibold text-muted hover:text-ink">Close</button></div>
          <p className="text-[12px] text-muted">If the batch is live, new leads go straight to the same audience (daily limits still apply).</p>
        </ActionForm>
      )}
    </div>
  );
}

export function RetargetPanel({ id, facets, lastSet, saved, current }: { id: number; facets: Facets; lastSet: SetOption | null; saved: SetOption[]; current: { mode: string; filter: AudienceFilter; audienceId: number | null } }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-white px-4 text-[13px] font-semibold hover:border-ink"><Repeat className="size-4" /> Re-send to another audience / the last set</button>
      ) : (
        <ActionForm action={retargetAction} onSuccess={() => setOpen(false)} className="space-y-3 rounded-2xl border border-line bg-white p-4">
          <Id id={id} />
          <p className="text-[12.5px] text-muted">Members who already have these leads keep them. Anyone new in the audience gets every open lead (daily limits apply).</p>
          <Targeting facets={facets} lastSet={lastSet} saved={saved} initial={{ mode: current.mode === "last" ? "filter" : current.mode, filter: current.filter, audienceId: current.audienceId }} />
          <div className="flex gap-2"><SubmitButton><Send className="size-4" /> Deliver to this audience</SubmitButton><button type="button" onClick={() => setOpen(false)} className="h-10 rounded-full px-4 text-[13px] font-semibold text-muted hover:text-ink">Close</button></div>
        </ActionForm>
      )}
    </div>
  );
}

export function SaveSetForm({ audienceId }: { audienceId: number }) {
  return (
    <ActionForm action={saveSetAction} resetOnSuccess className="flex items-center gap-1.5">
      <input type="hidden" name="audience_id" value={audienceId} />
      <input name="name" required minLength={2} placeholder="Name this set" className={inp} aria-label="Set name" />
      <SubmitButton variant="outline" size="md">Save set</SubmitButton>
    </ActionForm>
  );
}

export function WithdrawButton({ leadId }: { leadId: number }) {
  return (
    <ActionForm action={withdrawLeadAction}><input type="hidden" name="lead" value={leadId} /><ConfirmButton confirmLabel="Take back?">Take back</ConfirmButton></ActionForm>
  );
}
