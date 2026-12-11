import Link from "next/link";
import { Clock, MessageCircle, PhoneCall, Receipt, UserRound } from "lucide-react";
import {
  adminCallbacks, adminQueueCounts, adminThreads, botMessages, cannedReplies, chatsTodayStats, memberInfo, messagesAfter, myPresence, staffBoard, type Thread,
} from "@/features/support/server";
import { listTeams, topicLabel } from "@/features/support/teams";
import {
  saveBotMessageAction, savePresenceSettingsAction, setPresenceAction, staffCallbackAction, staffClaimAction, staffCloseAction, staffTransferAction,
} from "@/features/support/actions";
import { ConsoleRefresher, MarkRead, ReplyBox } from "@/features/support/components/StaffConsole";
import { ActionForm, SubmitButton } from "@/features/admin/components/ActionForm";
import { PageHeader, Panel } from "@/features/admin/components/AdminUI";
import { Badge } from "@/components/ui/Bits";
import { formatDate } from "@/lib/format";
import { one } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { cn } from "@/lib/utils";
import { OptionsTab, ReportsTab, RequestsTab, RolesTab } from "@/features/support/admin/Tabs";
import { aiStatus } from "@/features/automation/ai"; // AU: "Suggest reply" (draft only) — off when no AI key / switch

export const metadata = { title: "Support" };

const input = "h-9 rounded-lg border border-line bg-white px-2.5 text-[13px] outline-none focus:border-brand";
const when = (d: string) => formatDate(d, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const ago = (d: string | null) => {
  if (!d) return "never";
  const s = Math.max(0, Math.round((Date.now() - new Date(d.toString().replace(" ", "T")).getTime()) / 1000));
  return s < 60 ? `${s}s ago` : s < 3600 ? `${Math.round(s / 60)} min ago` : `${Math.round(s / 3600)} h ago`;
};
const recent = (d: string | null, ms = 6000) => (d ? Date.now() - new Date(d.toString().replace(" ", "T")).getTime() < ms : false);

type View = "mine" | "queue" | "all" | "closed" | "callbacks" | "bot" | "requests" | "roles" | "options" | "reports";

export default async function SupportAdminPage({ searchParams }: { searchParams: Promise<{ team?: string; view?: string; t?: string; status?: string; role?: string }> }) {
  const me = await requireRole("admin", "/admin/support");
  const sp = await searchParams;
  const view: View = (["mine", "queue", "all", "closed", "callbacks", "bot", "requests", "roles", "options", "reports"] as const).find((v) => v === sp.view) ?? "mine";
  const [teams, counts, board, stats, presence, canned] = await Promise.all([listTeams(), adminQueueCounts(me.uid), staffBoard(), chatsTodayStats(), myPresence(me.uid), cannedReplies()]);
  const ai = await aiStatus().catch(() => ({ on: false, reason: "AI is unavailable." }));
  const team = teams.some((t) => t.team_key === sp.team) ? sp.team : undefined;
  const threadId = Number(sp.t) || 0;
  const isChatView = view === "mine" || view === "queue" || view === "all" || view === "closed";
  const [threads, callbacks, thread, bots] = await Promise.all([
    isChatView ? adminThreads({ view: view as "mine" | "queue" | "all" | "closed", staffId: me.uid, team }) : Promise.resolve([]),
    view === "callbacks" ? adminCallbacks(team) : Promise.resolve([]),
    threadId && isChatView ? one<Thread>("SELECT * FROM sky_chat_threads WHERE id = ?", [threadId]) : Promise.resolve(null),
    view === "bot" ? botMessages() : Promise.resolve([]),
  ]);
  const messages = thread ? await messagesAfter(thread.id, 0) : [];
  const info = thread ? await memberInfo(thread.member_role, thread.member_id) : null;
  const liveOthers = board.filter((b) => b.live && b.staff_id !== me.uid);
  const mine = thread?.assigned_admin === me.uid && thread.status === "assigned";
  const owner = board.find((b) => b.staff_id === thread?.assigned_admin);
  const state = presence?.live ? "online" : presence?.status === "online" ? "stale" : (presence?.status ?? "offline");
  const href = (q: Record<string, string | undefined>) => {
    const p = new URLSearchParams(Object.entries({ view, team, status: sp.status, role: sp.role, ...q }).filter(([, v]) => v) as [string, string][]);
    return `/admin/support?${p}`;
  };
  const tabs: [View, string, number | null][] = [
    ["mine", "My chats", counts.mine],
    ["queue", "Queue", counts.queue],
    ["all", "All open", counts.all],
    ["closed", "Closed", null],
    ["requests", "Requests", null],
    ["callbacks", "Call-backs", null],
    ["roles", "Staff roles", null],
    ["options", "Contact options", null],
    ["reports", "Reports", null],
    ["bot", "Bot messages", null],
  ];

  return (
    <div>
      <ConsoleRefresher />
      <PageHeader
        eyebrow="People"
        title="Support"
        description="Live chats are routed to staff who are online — at most 3 each, then the person with the fewest. Go online to start receiving chats."
        actions={
          <Link href="/admin/support/payments" className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-4 text-[13px] font-semibold ring-1 ring-line hover:ring-ink">
            <Receipt className="size-4" /> Payments
          </Link>
        }
      />

      <div className="mb-4 grid gap-3 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1.4fr)]">
        <Panel title="Your status">
          <div className="flex flex-wrap items-center gap-2">
            {(["online", "away", "offline"] as const).map((s) => (
              <ActionForm key={s} action={setPresenceAction}>
                <input type="hidden" name="status" value={s} />
                <SubmitButton size="sm" variant={state === s || (s === "online" && state === "stale") ? "dark" : "outline"}>
                  {s === "online" ? "Go online" : s === "away" ? "Away" : "Offline"}
                </SubmitButton>
              </ActionForm>
            ))}
            <span className={cn("ml-1 inline-flex items-center gap-1.5 text-[12.5px] font-semibold", state === "online" ? "text-ok" : "text-muted")}>
              <span className={cn("size-2 rounded-full", state === "online" ? "animate-pulse bg-ok" : state === "away" ? "bg-warn" : "bg-faint")} />
              {state === "online" ? "Live — receiving chats" : state === "away" ? "Away — no new chats" : state === "stale" ? "Heartbeat lost — reconnecting" : "Offline"}
            </span>
          </div>
          <details className="mt-3 text-[13px]">
            <summary className="cursor-pointer font-semibold text-brand">Chats at a time &amp; teams</summary>
            <ActionForm action={savePresenceSettingsAction} className="mt-2 flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2">
                Max chats
                <input name="max_chats" type="number" min={1} max={8} defaultValue={presence?.max_chats ?? 3} className={`${input} w-16`} />
              </label>
              {teams.map((t) => (
                <label key={t.team_key} className="flex items-center gap-1.5 text-[12.5px]">
                  <input type="checkbox" name="teams" value={t.team_key} defaultChecked={(presence?.teams ?? "").split(",").includes(t.team_key)} className="size-3.5 accent-brand" /> {t.name.replace(/ team$/i, "")}
                </label>
              ))}
              <SubmitButton size="xs" variant="dark">Save</SubmitButton>
              <span className="w-full text-[11.5px] text-faint">No team ticked = you take chats from every team.</span>
            </ActionForm>
          </details>
        </Panel>
        <Panel title={`Today · ${stats.started} chats · ${stats.closed} closed · ${stats.waiting} waiting${stats.avgWait != null ? ` · avg pick-up ${stats.avgWait < 60 ? `${stats.avgWait}s` : `${Math.round(stats.avgWait / 60)} min`}` : ""}`}>
          {board.length === 0 ? (
            <p className="text-[13px] text-muted">Nobody has used the console yet — go online to appear here.</p>
          ) : (
            <ul className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
              {board.map((b) => (
                <li key={b.staff_id} className="flex items-center gap-2 text-[13px]">
                  <span className={cn("size-2 shrink-0 rounded-full", b.live ? "bg-ok" : b.status === "away" ? "bg-warn" : "bg-faint")} />
                  <span className="min-w-0 flex-1 truncate font-medium">{b.name || `Staff #${b.staff_id}`}{b.staff_id === me.uid && " (you)"}</span>
                  <span className={cn("tabular-nums", b.open_count > b.max_chats && "font-bold text-sale")}>{b.open_count}/{b.max_chats}</span>
                  <span className="w-16 text-right text-[11.5px] text-faint">{b.today} today</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <div className="mb-3 flex flex-wrap gap-1.5">
        {tabs.map(([k, label, n]) => (
          <Link key={k} href={href({ view: k, t: undefined })} className={cn("inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-semibold ring-1", view === k ? "bg-ink text-white ring-ink" : "bg-white ring-line hover:ring-ink")}>
            {label}
            {n ? <span className={cn("rounded-full px-1.5 text-[11px]", view === k ? "bg-white/20" : k === "queue" ? "bg-sale text-white" : "bg-mist")}>{n}</span> : null}
          </Link>
        ))}
      </div>
      {(isChatView || view === "callbacks") && (
        <div className="mb-4 flex flex-wrap gap-1.5">
          <Link href={href({ team: undefined, t: undefined })} className={cn("rounded-full px-3 py-1 text-[12px] font-semibold ring-1", !team ? "bg-brand-50 text-brand ring-brand/30" : "bg-white ring-line")}>All teams</Link>
          {teams.map((t) => (
            <Link key={t.team_key} href={href({ team: t.team_key, t: undefined })} className={cn("rounded-full px-3 py-1 text-[12px] font-semibold ring-1", team === t.team_key ? "bg-brand-50 text-brand ring-brand/30" : "bg-white ring-line")}>
              {t.name.replace(/ team$/i, "")}
            </Link>
          ))}
        </div>
      )}

      {view === "requests" ? (
        <RequestsTab status={sp.status} role={sp.role} t={threadId || undefined} href={href} meId={me.uid} />
      ) : view === "roles" ? (
        <RolesTab />
      ) : view === "options" ? (
        <OptionsTab />
      ) : view === "reports" ? (
        <ReportsTab />
      ) : isChatView ? (
        <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
          <Panel bodyClass="p-0">
            {threads.length === 0 ? (
              <p className="p-6 text-center text-[13px] text-muted">{view === "queue" ? "Nobody is waiting. 🎉" : "No chats here."}</p>
            ) : (
              <ul className="max-h-[68vh] divide-y divide-line overflow-y-auto">
                {threads.map((t) => (
                  <li key={t.id}>
                    <Link href={href({ t: String(t.id) })} className={cn("block p-3 hover:bg-mist", t.id === threadId && "bg-brand-50")}>
                      <p className="flex items-center gap-2 text-[13px] font-semibold">
                        <span className="min-w-0 flex-1 truncate">{t.name}</span>
                        {t.overloaded ? <span className="rounded-full bg-sale/10 px-1.5 text-[10px] font-bold text-sale">busy</span> : null}
                        {t.unread_staff > 0 && <span className="rounded-full bg-brand px-1.5 text-[10px] font-bold text-white">{t.unread_staff}</span>}
                      </p>
                      <p className="text-[11.5px] text-brand">{topicLabel(t.topic)}{t.member_role ? ` · ${t.member_role}` : " · guest"}</p>
                      <p className="truncate text-[12px] text-muted">{t.last_body ?? "No messages yet"}</p>
                      <p className="flex items-center gap-1 text-[11px] text-faint">
                        {t.status === "queued" ? <><Clock className="size-3" /> waiting since {when(t.queue_since ?? t.created_at)}</> : <><UserRound className="size-3" /> {t.assigned_name ?? "unassigned"} · {when(t.last_message_at)}</>}
                      </p>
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
                  {thread.status !== "closed" && !mine && (
                    <ActionForm action={staffClaimAction}>
                      <input type="hidden" name="thread_id" value={thread.id} />
                      <SubmitButton size="xs" variant="primary">{thread.assigned_admin ? "Take over" : "Pick"}</SubmitButton>
                    </ActionForm>
                  )}
                </div>
              }
            >
              <MarkRead threadId={thread.id} unread={thread.unread_staff} />
              <div className="grid gap-4 xl:grid-cols-[1fr_230px]">
                <div>
                  <div className="max-h-[50vh] space-y-2 overflow-y-auto rounded-2xl bg-mist/60 p-3">
                    {messages.map((m) =>
                      m.sender === "system" || m.sender === "bot" ? (
                        <p key={m.id} className="text-center text-[11.5px] text-muted">{m.sender === "bot" && "🤖 "}{m.body}</p>
                      ) : (
                        <div key={m.id} className={cn("flex", m.sender === "staff" ? "justify-end" : "justify-start")}>
                          <div className={cn("max-w-[78%] rounded-2xl px-3 py-2 text-[13.5px]", m.sender === "staff" ? "bg-brand text-white" : "bg-white shadow-card")}>
                            <p className="whitespace-pre-wrap">{m.body}</p>
                            <p className={cn("mt-0.5 text-[10.5px]", m.sender === "staff" ? "text-white/70" : "text-faint")}>
                              {m.sender === "staff" ? m.staff_name || "Staff" : thread.name} · {when(m.created_at)}
                              {m.sender === "staff" && thread.member_read_msg_id >= m.id && " · seen ✓✓"}
                            </p>
                          </div>
                        </div>
                      ),
                    )}
                    {recent(thread.typing_member_at) && <p className="text-[12px] text-muted">{thread.name} is typing…</p>}
                  </div>
                  {thread.status !== "closed" ? (
                    <ReplyBox threadId={thread.id} canned={canned} aiOff={ai.on ? null : ai.reason} locked={!mine && thread.assigned_admin ? `Held by ${owner?.name || "a colleague"} — press Take over to reply` : undefined} />
                  ) : (
                    <p className="mt-3 text-[13px] text-muted">Closed{thread.close_tag ? ` · ${thread.close_tag}` : ""}{thread.close_note ? ` — ${thread.close_note}` : ""}</p>
                  )}
                  {thread.status !== "closed" && (
                    <div className="mt-3 grid gap-2 border-t border-line pt-3 sm:grid-cols-2">
                      <ActionForm action={staffTransferAction} className="flex gap-1.5">
                        <input type="hidden" name="thread_id" value={thread.id} />
                        <select name="to" className={`${input} min-w-0 flex-1`} defaultValue="">
                          <option value="" disabled>Transfer to…</option>
                          {liveOthers.length > 0 && (
                            <optgroup label="Live now">
                              {liveOthers.map((b) => (
                                <option key={b.staff_id} value={`staff:${b.staff_id}`}>{b.name || `Staff #${b.staff_id}`} ({b.open_count}/{b.max_chats})</option>
                              ))}
                            </optgroup>
                          )}
                          <optgroup label="Team queue">
                            {teams.map((t) => (
                              <option key={t.team_key} value={`team:${t.team_key}`}>{t.name}</option>
                            ))}
                          </optgroup>
                        </select>
                        <SubmitButton size="xs" variant="outline">Transfer</SubmitButton>
                      </ActionForm>
                      <ActionForm action={staffCloseAction} className="flex gap-1.5">
                        <input type="hidden" name="thread_id" value={thread.id} />
                        <select name="tag" className={input} defaultValue="resolved">
                          {["resolved", "billing", "technical", "sales", "no-response", "spam"].map((t) => (
                            <option key={t}>{t}</option>
                          ))}
                        </select>
                        <input name="note" placeholder="Closing note" className={`${input} min-w-0 flex-1`} />
                        <SubmitButton size="xs" variant="danger">Close</SubmitButton>
                      </ActionForm>
                    </div>
                  )}
                </div>
                <aside className="space-y-2 rounded-2xl border border-line p-3 text-[12.5px]">
                  <p className="font-semibold">Customer</p>
                  {info ? (
                    <>
                      <p>{info.name}</p>
                      <p className="text-muted">{info.label} · #{thread.member_id}</p>
                      {info.email && <a href={`mailto:${info.email}`} className="block break-all font-medium text-brand">{info.email}</a>}
                      {info.extra.map((x) => (
                        <p key={x} className="text-muted">{x}</p>
                      ))}
                    </>
                  ) : (
                    <p className="text-muted">Guest · {thread.name}</p>
                  )}
                  {thread.phone && <a href={`tel:${thread.phone}`} className="flex items-center gap-1 font-semibold text-brand"><PhoneCall className="size-3.5" /> {thread.phone}</a>}
                  <hr className="border-line" />
                  <p className="text-muted">Team: {thread.team}</p>
                  {thread.context && <p className="text-muted">From: {thread.context}</p>}
                  <p className="text-muted">Started {when(thread.created_at)}</p>
                  {thread.assigned_admin && <p className="text-muted">With {owner?.name || `staff #${thread.assigned_admin}`}{thread.claimed ? " (picked)" : ""}{thread.overloaded ? " · over capacity" : ""}</p>}
                  <p className="text-muted">Last seen online: {ago(owner?.last_seen ?? null)}</p>
                </aside>
              </div>
            </Panel>
          ) : (
            <Panel>
              <div className="grid min-h-[300px] place-items-center text-center text-[13px] text-muted">
                <div>
                  <MessageCircle className="mx-auto size-8 text-brand" />
                  <p className="mt-2">Pick a chat on the left to read and reply.</p>
                </div>
              </div>
            </Panel>
          )}
        </div>
      ) : view === "callbacks" ? (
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
      ) : (
        <Panel title="Bot messages — what customers see before a person joins">
          <p className="mb-3 text-[12.5px] text-muted">
            Placeholders: <code>{"{{name}}"}</code> staff first name · <code>{"{{n}}"}</code> queue position · <code>{"{{eta}}"}</code> wait · <code>{"{{hours}}"}</code> chat hours. Quick-reply chips are JSON: <code>{'[{"label":"Plans","topic":"billing"}]'}</code>. Chat hours: settings keys <code>chat_open_hour</code> / <code>chat_close_hour</code> (default 9 and 21, India time).
          </p>
          <div className="space-y-3">
            {bots.map((b) => (
              <ActionForm key={b.msg_key} action={saveBotMessageAction} className="grid gap-2 rounded-2xl border border-line p-3 md:grid-cols-[150px_1fr_auto] md:items-start">
                <input type="hidden" name="msg_key" value={b.msg_key} />
                <div>
                  <p className="font-mono text-[12px] font-semibold">{b.msg_key}</p>
                  <label className="mt-1 flex items-center gap-1.5 text-[12px]">
                    <input type="checkbox" name="is_active" defaultChecked={b.is_active === 1} className="size-3.5 accent-brand" /> Send it
                  </label>
                </div>
                <div className="space-y-1.5">
                  <textarea name="body" rows={2} defaultValue={b.body} className="w-full rounded-xl border border-line px-3 py-2 text-[13px] outline-none focus:border-brand" />
                  {(b.chips || b.msg_key === "ask_topic") && <textarea name="chips" rows={2} defaultValue={b.chips ?? ""} className="w-full rounded-xl border border-line px-3 py-2 font-mono text-[12px] outline-none focus:border-brand" />}
                </div>
                <SubmitButton size="xs" variant="dark">Save</SubmitButton>
              </ActionForm>
            ))}
          </div>
        </Panel>
      )}
    </div>
  );
}
