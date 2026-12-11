import Link from "next/link";
import { Search } from "lucide-react";
import { Badge } from "@/components/ui/Bits";
import { Panel } from "@/features/admin/components/AdminUI";
import { ActionForm, ConfirmButton } from "@/features/admin/components/ActionForm";
import { cn } from "@/lib/utils";
import { removeNoteAction } from "../actions";
import type { Candidate } from "../queries";
import type { ChatMessageRow, ChatThread, Note } from "../tabs";
import { ROLE_DEFS, userHref, type UserRole } from "../roles";
import { RevealButton } from "./RevealButton";
import type { FactGroup } from "../queries";

export const RoleBadge = ({ role }: { role: UserRole }) => <Badge tone={ROLE_DEFS[role].tone === "muted" ? "light" : ROLE_DEFS[role].tone}>{ROLE_DEFS[role].badge}</Badge>;

/** Search box (GET) used on /admin/users and at the top of the 360 page. */
export function SearchBox({ q, action = "/admin/users", autoFocus, placeholder, compact }: { q?: string; action?: string; autoFocus?: boolean; placeholder?: string; compact?: boolean }) {
  return (
    <form action={action} className={cn("flex items-center gap-2 rounded-full border border-line bg-white px-4 focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/10", compact ? "h-10" : "h-12")} role="search">
      <Search className="size-4 shrink-0 text-faint" />
      <input
        name="q" defaultValue={q} autoFocus={autoFocus} autoComplete="off" data-desk-search
        placeholder={placeholder ?? "User ID, e-mail, mobile, name, business, order code or referral code"}
        className="h-full min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-faint"
      />
      <button className="h-8 shrink-0 rounded-full bg-ink px-4 text-[12px] font-semibold text-white hover:bg-night-3">Find</button>
    </form>
  );
}

export function CandidateList({ items, maskedContacts = true }: { items: Candidate[]; maskedContacts?: boolean }) {
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
      {items.map((c) => (
        <li key={`${c.role}${c.id}`}>
          <Link href={userHref(c.role, c.id)} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 hover:bg-mist/50">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-50 text-[13px] font-bold text-brand">{(c.name || "?").slice(0, 1).toUpperCase()}</span>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-2">
                <span className="truncate text-[14px] font-semibold text-ink">{c.name}</span>
                <RoleBadge role={c.role} />
                {!c.active && <Badge tone="sale">Not active</Badge>}
              </span>
              <span className="block truncate text-[12.5px] text-muted">
                #{c.id}{c.code ? ` · ${c.code}` : ""}{c.business ? ` · ${c.business}` : ""} · {maskedContacts ? maskEmailTxt(c.email) : c.email}{c.mobile ? ` · ${maskedContacts ? maskPhoneTxt(c.mobile) : c.mobile}` : ""}
              </span>
            </span>
            <span className="flex flex-wrap items-center gap-1">
              {c.matched.slice(0, 3).map((m) => <span key={m} className="rounded-full bg-mist px-2 py-0.5 text-[11px] font-medium text-muted">{m}</span>)}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
import { maskEmail as maskEmailTxt, maskPhone as maskPhoneTxt } from "../roles";

export function FactsGrid({ role, id, groups }: { role: string; id: number; groups: FactGroup[] }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {groups.map((g) => (
        <Panel key={g.title} title={g.title} className={g.facts.some((f) => f.wide) ? "lg:col-span-2" : ""}>
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            {g.facts.map((f) => (
              <div key={f.label} className={cn("min-w-0", f.wide && "sm:col-span-2")}>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-faint">{f.label}</dt>
                <dd className="mt-0.5 break-words text-[13.5px] text-ink">
                  {f.reveal ? <RevealButton role={role} id={id} rkey={f.reveal} masked={f.value} /> : <span className={cn(f.mono && "font-mono text-[12.5px]")}>{f.value}</span>}
                </dd>
              </div>
            ))}
          </dl>
        </Panel>
      ))}
      {groups.some((g) => g.title === "KYC" || g.title === "Bank & payouts") && (
        <p className="text-[12px] text-muted lg:col-span-2">ID numbers, bank accounts and contact details are masked. “Reveal” asks for a reason and writes an audit line with your name before showing the value for 30 seconds.</p>
      )}
    </div>
  );
}

export function NotesPanel({ role, id, notes, canEdit }: { role: string; id: number; notes: Note[]; canEdit: boolean }) {
  const tags = notes.filter((n) => n.kind === "tag");
  const list = notes.filter((n) => n.kind === "note");
  return (
    <Panel title="Notes & tags (staff only)" className="mb-4">
      {tags.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-1.5">
          {tags.map((t) => (
            <ActionForm key={t.id} action={removeNoteAction} className="inline-flex">
              <input type="hidden" name="role" value={role} />
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="note_id" value={t.id} />
              <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 py-0.5 pl-2.5 pr-1 text-[12px] font-semibold text-brand-700">
                {t.body}
                {canEdit && <ConfirmButton className="!h-5 !px-1.5 !text-[10px]" confirmLabel="Remove?">×</ConfirmButton>}
              </span>
            </ActionForm>
          ))}
        </div>
      )}
      {list.length === 0 ? (
        <p className="text-[13px] text-muted">No notes yet. Use “Note or tag” on the right to add one.</p>
      ) : (
        <ul className="space-y-2.5">
          {list.map((n) => (
            <li key={n.id} className={cn("rounded-xl border px-3 py-2.5", n.pinned ? "border-gold/40 bg-gold/5" : "border-line")}>
              <p className="whitespace-pre-wrap text-[13px] text-ink">{n.body}</p>
              <div className="mt-1.5 flex items-center justify-between gap-2 text-[11.5px] text-muted">
                <span>{n.pinned ? "📌 " : ""}{n.staff_name} · {n.created_at.slice(0, 16)}</span>
                {canEdit && (
                  <ActionForm action={removeNoteAction}>
                    <input type="hidden" name="role" value={role} />
                    <input type="hidden" name="id" value={id} />
                    <input type="hidden" name="note_id" value={n.id} />
                    <ConfirmButton confirmLabel="Delete?" className="!h-6 !px-2 !text-[11px]">Delete</ConfirmButton>
                  </ActionForm>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

export function ThreadView({ role, id, thread, messages }: { role: string; id: number; thread: ChatThread; messages: ChatMessageRow[] }) {
  return (
    <Panel title={`Conversation #${thread.id} · ${thread.context_label ?? thread.context_type}`} className="mb-4" action={<Link href={`/admin/messages-audit?t=${thread.id}`} className="text-[12px] font-semibold text-brand hover:underline">Open in Message audit</Link>}>
      <p className="mb-3 rounded-xl bg-warn/5 px-3 py-2 text-[12px] text-warn">Opening this conversation was recorded in the trail. Contact details typed by members are already hidden below.</p>
      <ul className="space-y-2.5">
        {messages.map((m) => {
          const mine = m.sender_role === role && m.sender_id === id;
          return (
            <li key={m.id} className={cn("flex", mine ? "justify-start" : "justify-end")}>
              <div className={cn("max-w-[88%] rounded-2xl px-3.5 py-2 text-[13px]", mine ? "bg-brand-50 text-ink" : "bg-mist text-ink", m.flagged && "ring-1 ring-warn/40")}>
                <p className="mb-0.5 text-[11px] font-semibold text-muted">{m.sender_role === "admin" ? "Sky team" : `${m.sender_role} #${m.sender_id}`} · {m.at.slice(5, 16)}</p>
                <p className="whitespace-pre-wrap break-words">{m.body}</p>
                {m.flagged && (
                  <p className="mt-1 flex flex-wrap items-center gap-2 text-[11.5px] text-warn">
                    Contact details hidden{m.reason ? ` (${m.reason})` : ""}
                    {m.has_original && <RevealButton role={role} id={id} rkey="chat_original" extra={m.id} label="Show original" />}
                  </p>
                )}
              </div>
            </li>
          );
        })}
        {messages.length === 0 && <li className="text-[13px] text-muted">No messages.</li>}
      </ul>
    </Panel>
  );
}
