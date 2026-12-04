import Link from "next/link";
import { MessageCircle, PhoneCall, Receipt } from "lucide-react";
import { adminCallbacks, adminQueueCounts, adminThreads, messagesAfter } from "@/features/support/server";
import { listTeams, topicLabel } from "@/features/support/teams";
import { staffCallbackAction, staffReplyAction, staffThreadAction } from "@/features/support/actions";
import { ActionForm, SubmitButton } from "@/features/admin/components/ActionForm";
import { LinkTabs, PageHeader, Panel } from "@/features/admin/components/AdminUI";
import { Badge } from "@/components/ui/Bits";
import { formatDate } from "@/lib/format";
import { one } from "@/lib/db";
import { cn } from "@/lib/utils";
import type { Thread } from "@/features/support/server";

export const metadata = { title: "Support" };

const input = "h-9 rounded-lg border border-line bg-white px-2.5 text-[13px] outline-none focus:border-brand";
const when = (d: string) => formatDate(d, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export default async function SupportAdminPage({ searchParams }: { searchParams: Promise<{ team?: string; view?: string; t?: string; status?: string }> }) {
  const sp = await searchParams;
  const view = sp.view === "callbacks" ? "callbacks" : "chats";
  const [teams, counts] = await Promise.all([listTeams(), adminQueueCounts()]);
  const team = teams.some((t) => t.team_key === sp.team) ? sp.team : undefined;
  const threadId = Number(sp.t) || 0;
  const [threads, callbacks, thread] = await Promise.all([
    view === "chats" ? adminThreads({ team, status: sp.status }) : Promise.resolve([]),
    view === "callbacks" ? adminCallbacks(team) : Promise.resolve([]),
    threadId ? one<Thread>("SELECT * FROM sky_chat_threads WHERE id = ?", [threadId]) : Promise.resolve(null),
  ]);
  const messages = thread ? await messagesAfter(thread.id, 0) : [];
  const count = (k: string) => counts.find((c) => c.team === k);
  const href = (q: Record<string, string | undefined>) => {
    const p = new URLSearchParams(Object.entries({ view, team, ...q }).filter(([, v]) => v) as [string, string][]);
    return `/admin/support?${p}`;
  };

  return (
    <div>
      <PageHeader
        eyebrow="People"
        title="Support"
        description="Live chats and call-back requests from every page (platform connections, lead generator, MLM, warehousing, billing…), routed to teams by topic."
        actions={
          <Link href="/admin/support/payments" className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-4 text-[13px] font-semibold ring-1 ring-line hover:ring-ink">
            <Receipt className="size-4" /> Payments
          </Link>
        }
      />
      <LinkTabs
        active={view}
        items={[
          { key: "chats", href: href({ view: "chats", t: undefined }), label: "Live chats", count: counts.reduce((a, c) => a + Number(c.open), 0) },
          { key: "callbacks", href: href({ view: "callbacks", t: undefined }), label: "Call-backs" },
        ]}
      />
      <div className="mb-4 flex flex-wrap gap-1.5">
        <Link href={href({ team: undefined, t: undefined })} className={cn("rounded-full px-3 py-1.5 text-[12px] font-semibold ring-1", !team ? "bg-ink text-white ring-ink" : "bg-white ring-line")}>All teams</Link>
        {teams.map((t) => (
          <Link key={t.team_key} href={href({ team: t.team_key, t: undefined })} className={cn("rounded-full px-3 py-1.5 text-[12px] font-semibold ring-1", team === t.team_key ? "bg-ink text-white ring-ink" : "bg-white ring-line")}>
            {t.name}
            {view === "chats" && count(t.team_key) ? ` · ${count(t.team_key)!.open}${Number(count(t.team_key)!.unread) ? ` (${count(t.team_key)!.unread} new)` : ""}` : ""}
          </Link>
        ))}
      </div>

      {view === "chats" ? (
        <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
          <Panel title={sp.status === "closed" ? "Closed chats" : "Open chats"} action={<Link href={href({ status: sp.status === "closed" ? undefined : "closed", t: undefined })} className="text-[12px] font-semibold text-brand">{sp.status === "closed" ? "Show open" : "Show closed"}</Link>} bodyClass="p-0">
            {threads.length === 0 ? (
              <p className="p-6 text-center text-[13px] text-muted">No chats here. 🎉</p>
            ) : (
              <ul className="max-h-[70vh] divide-y divide-line overflow-y-auto">
                {threads.map((t) => (
                  <li key={t.id}>
                    <Link href={href({ t: String(t.id), status: sp.status })} className={cn("block p-3 hover:bg-mist", t.id === threadId && "bg-brand-50")}>
                      <p className="flex items-center gap-2 text-[13px] font-semibold">
                        <span className="min-w-0 flex-1 truncate">{t.name}</span>
                        {t.unread_staff > 0 && <span className="rounded-full bg-brand px-1.5 text-[10px] font-bold text-white">{t.unread_staff}</span>}
                      </p>
                      <p className="text-[11.5px] text-brand">{topicLabel(t.topic)}{t.member_role ? ` · ${t.member_role}` : " · guest"}</p>
                      <p className="truncate text-[12px] text-muted">{t.last_body}</p>
                      <p className="text-[11px] text-faint">{when(t.last_message_at)}{t.assigned_name ? ` · ${t.assigned_name}` : ""}</p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          {thread ? (
            <Panel
              title={`${thread.name} · ${topicLabel(thread.topic)}`}
              action={
                <div className="flex items-center gap-1.5">
                  <Badge tone={thread.status === "closed" ? "muted" : thread.status === "assigned" ? "brand" : "warn"}>{thread.status}</Badge>
                  <ActionForm action={staffThreadAction}>
                    <input type="hidden" name="thread_id" value={thread.id} />
                    <SubmitButton size="xs" variant="ghost" name="op" value={thread.status === "closed" ? "reopen" : "close"}>{thread.status === "closed" ? "Reopen" : "Close"}</SubmitButton>
                  </ActionForm>
                </div>
              }
            >
              <p className="mb-3 text-[12px] text-muted">
                {thread.member_role ? `${thread.member_role} #${thread.member_id}` : "Guest"} · {thread.phone ? <a href={`tel:${thread.phone}`} className="font-semibold text-brand">{thread.phone}</a> : "no phone"} · {thread.email ?? "no email"}
                {thread.context ? ` · from: ${thread.context}` : ""}
              </p>
              <div className="max-h-[52vh] space-y-2 overflow-y-auto rounded-2xl bg-mist/60 p-3">
                {messages.map((m) =>
                  m.sender === "system" ? (
                    <p key={m.id} className="text-center text-[11.5px] text-muted">{m.body}</p>
                  ) : (
                    <div key={m.id} className={cn("flex", m.sender === "staff" ? "justify-end" : "justify-start")}>
                      <div className={cn("max-w-[78%] rounded-2xl px-3 py-2 text-[13.5px]", m.sender === "staff" ? "bg-brand text-white" : "bg-white shadow-card")}>
                        <p className="whitespace-pre-wrap">{m.body}</p>
                        <p className={cn("mt-0.5 text-[10.5px]", m.sender === "staff" ? "text-white/70" : "text-faint")}>{m.sender === "staff" ? m.staff_name || "Staff" : thread.name} · {when(m.created_at)}</p>
                      </div>
                    </div>
                  ),
                )}
              </div>
              <ActionForm action={staffReplyAction} className="mt-3 flex gap-2">
                <input type="hidden" name="thread_id" value={thread.id} />
                <textarea name="body" rows={2} required placeholder="Reply… (the member sees it within 3 seconds)" className="flex-1 rounded-xl border border-line px-3 py-2 text-[14px] outline-none focus:border-brand" />
                <SubmitButton size="sm" variant="primary">Send</SubmitButton>
              </ActionForm>
              <ActionForm action={staffThreadAction} className="mt-2 flex flex-wrap items-center gap-2">
                <input type="hidden" name="thread_id" value={thread.id} />
                <select name="team" defaultValue={thread.team} className={input}>
                  {teams.map((t) => (
                    <option key={t.team_key} value={t.team_key}>{t.name}</option>
                  ))}
                </select>
                <SubmitButton size="xs" variant="outline" name="op" value="team">Move to team</SubmitButton>
                {!thread.assigned_admin && <SubmitButton size="xs" variant="dark" name="op" value="claim">Assign to me</SubmitButton>}
              </ActionForm>
            </Panel>
          ) : (
            <Panel>
              <div className="grid min-h-[300px] place-items-center text-center text-[13px] text-muted">
                <div>
                  <MessageCircle className="mx-auto size-8 text-brand" />
                  <p className="mt-2">Pick a chat on the left to reply.</p>
                </div>
              </div>
            </Panel>
          )}
        </div>
      ) : (
        <Panel title="Call-back requests" bodyClass="p-0">
          {callbacks.length === 0 ? (
            <p className="p-6 text-center text-[13px] text-muted">No call-backs waiting.</p>
          ) : (
            <ul className="divide-y divide-line">
              {callbacks.map((c) => (
                <li key={c.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1 text-[13px]">
                    <p className="flex flex-wrap items-center gap-2 text-[14px] font-semibold">
                      <PhoneCall className="size-4 text-brand" /> {c.name}
                      {c.phone ? <a href={`tel:${c.phone}`} className="text-brand">{c.phone}</a> : <span className="text-[12px] font-normal text-muted">(member — see account)</span>}
                      <Badge tone={c.status === "new" ? "warn" : c.status === "called" ? "brand" : "muted"}>{c.status}</Badge>
                    </p>
                    <p className="text-muted">{topicLabel(c.topic)} · {c.preferred_time ?? "any time"} · {when(c.created_at)}{c.member_role ? ` · ${c.member_role} #${c.member_id}` : ""}</p>
                    {c.note && <p>{c.note}</p>}
                    {c.context && <p className="text-[12px] text-faint">{c.context}</p>}
                  </div>
                  <ActionForm action={staffCallbackAction} className="flex flex-wrap items-center gap-1.5">
                    <input type="hidden" name="id" value={c.id} />
                    <input name="staff_note" defaultValue={c.staff_note ?? ""} placeholder="Note" className={`${input} w-40`} />
                    <select name="status" defaultValue={c.status} className={input}>
                      <option value="new">New</option>
                      <option value="called">Called</option>
                      <option value="closed">Closed</option>
                    </select>
                    <SubmitButton size="xs" variant="dark">Save</SubmitButton>
                  </ActionForm>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}
    </div>
  );
}
