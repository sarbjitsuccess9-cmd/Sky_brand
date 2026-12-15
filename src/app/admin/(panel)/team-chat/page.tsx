import Link from "next/link";
import { MessageSquare, Plus, Download } from "lucide-react";
import { can, requirePermission } from "@/features/admin/access";
import { LinkTabs, PageHeader, Panel } from "@/features/admin/components/AdminUI";
import { ActionForm, SubmitButton } from "@/features/admin/components/ActionForm";
import { Badge, EmptyState } from "@/components/ui/Bits";
import { query } from "@/lib/db";
import { loadOrg } from "@/features/staffv2/hierarchy";
import { channelMessages, getThread, isMember, myChannels, notesFor } from "@/features/staffv2/work";
import { addCaseNote, addFollowup, cancelScheduled, createGroupAction, openDmAction, queryEscalationsFor, raiseEscalation, respondEscalation, scheduleMessage, takeOverChat } from "@/features/staffv2/actions-work";
import { ChannelView } from "@/features/staffv2/components/ChannelView";
import { NavTo } from "@/features/staffv2/components/NavTo";
import { area, Check, F, inp, sel } from "@/features/staffv2/components/ui";
import { cannedReplies } from "@/features/support/server";
import { timeAgo } from "@/lib/format";

export const metadata = { title: "Team chat" };
export const dynamic = "force-dynamic";
const TABS = [["chat", "Chat"], ["escalations", "Escalations"], ["case", "Notes & follow-ups"], ["records", "Records"]] as const;

export default async function TeamChatPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requirePermission("desk", "view");
  const sp = await searchParams;
  const tab = TABS.some((t) => t[0] === sp.tab) ? sp.tab! : sp.c ? "chat" : "chat";
  const canRecords = await can("staff", "export");
  const org = await loadOrg();
  return (
    <div>
      <PageHeader title="Team chat" description="Talk to colleagues, hand a customer over with context, and leave notes for whoever helps next. Every conversation here is recorded." />
      <LinkTabs items={TABS.filter((t) => t[0] !== "records" || canRecords).map(([k, l]) => ({ key: k, label: l, href: `/admin/team-chat?tab=${k}` }))} active={tab} />
      {tab === "chat" && <Chat uid={s.uid} org={org} c={Number(sp.c) || 0} />}
      {tab === "escalations" && <Escalations uid={s.uid} org={org} />}
      {tab === "case" && <Case uid={s.uid} org={org} thread={Number(sp.thread) || 0} />}
      {tab === "records" && canRecords && <Records rec={Number(sp.rec) || 0} />}
    </div>
  );
}

type Org = Awaited<ReturnType<typeof loadOrg>>;

async function Chat({ uid, org, c }: { uid: number; org: Org; c: number }) {
  const channels = await myChannels(uid);
  const open = c && (await isMember(c, uid)) ? c : 0;
  const active = channels.find((x) => x.id === open);
  const msgs = open ? await channelMessages(open, 0) : [];
  const colleagues = [...org.nodes.values()].filter((n) => n.active && n.uid !== uid);
  const title = (ch: (typeof channels)[number]) => ch.name ?? (ch.others || "Conversation");
  return (
    <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
      <div className="space-y-3">
        <Panel title="Conversations" bodyClass="p-2">
          <ul className="space-y-1">
            {channels.map((ch) => (
              <li key={ch.id}>
                <Link href={`/admin/team-chat?c=${ch.id}`} className={`block rounded-xl px-3 py-2 text-[13px] hover:bg-mist ${ch.id === open ? "bg-mist" : ""}`}>
                  <span className="flex items-center gap-2"><span className="flex-1 truncate font-semibold">{title(ch)}</span>{ch.kind === "escalation" && <Badge tone="warn">escalation</Badge>}{ch.unread > 0 && <Badge tone="sale">{ch.unread}</Badge>}</span>
                  <span className="block truncate text-[12px] text-muted">{ch.last_body ?? "No messages yet"}</span>
                </Link>
              </li>
            ))}
            {channels.length === 0 && <li className="px-3 py-4 text-[13px] text-muted">No conversations yet. Start one below.</li>}
          </ul>
        </Panel>
        <Panel title="Message a colleague">
          <ActionForm action={openDmAction} className="flex gap-2" >
            <NavTo />
            <select name="user_id" required className={sel} aria-label="Colleague"><option value="">Choose…</option>{colleagues.map((n) => <option key={n.uid} value={n.uid}>{n.name} · {n.positionName ?? "—"}</option>)}</select>
            <SubmitButton size="sm">Open</SubmitButton>
          </ActionForm>
          <details className="mt-3"><summary className="flex cursor-pointer list-none items-center gap-1 text-[13px] font-semibold text-brand marker:hidden"><Plus className="size-3.5" /> New group</summary>
            <ActionForm action={createGroupAction} className="mt-2 space-y-2"><NavTo />
              <input name="name" required placeholder="Group name" className={inp} />
              <div className="max-h-40 overflow-y-auto rounded-lg border border-line p-2">{colleagues.map((n) => <Check key={n.uid} name="members" value={String(n.uid)} label={n.name} />)}</div>
              <SubmitButton size="sm" variant="dark">Create</SubmitButton>
            </ActionForm>
          </details>
        </Panel>
      </div>
      <div>
        {open && active ? (
          <>
            <p className="mb-2 flex items-center gap-2 text-sm font-semibold"><MessageSquare className="size-4 text-brand" /> {title(active)} {active.subject_type && <Badge tone="muted">{active.subject_type} #{active.subject_id}</Badge>}</p>
            <ChannelView key={open} channelId={open} me={uid} initial={msgs} />
          </>
        ) : <EmptyState icon={<MessageSquare className="size-5" />} title="Pick a conversation" body="Choose one on the left, or message a colleague." />}
      </div>
    </div>
  );
}

async function Escalations({ uid, org }: { uid: number; org: Org }) {
  const rows = await queryEscalationsFor(uid);
  const me = org.nodes.get(uid);
  const sup = org.superior(uid);
  const uppers = [...org.nodes.values()].filter((n) => n.active && n.uid !== uid && org.isAbove(n.uid, uid));
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
      <div className="space-y-3">
        {rows.length === 0 && <EmptyState title="No escalations or questions" body="When you raise a chat to your superior — or someone asks you a question — it shows up here." />}
        {rows.map((e) => {
          const mine = e.to_staff === uid;
          const live = e.status === "open" || e.status === "accepted";
          const canAct = live && (mine || org.isAbove(uid, e.from_staff));
          return (
            <section key={e.id} className="rounded-2xl border border-line bg-white p-4">
              <p className="flex flex-wrap items-center gap-2 text-[13px]">
                <Badge tone={e.direction === "ask" ? "brand" : "warn"}>{e.direction === "ask" ? "question" : "escalation"}</Badge>
                <Badge tone={live ? "sale" : "ok"}>{e.status.replace("_", " ")}</Badge>{e.auto_raised ? <Badge tone="muted">raised by the SLA sweep</Badge> : null}
                <b>{e.from_name}</b> → <b>{e.to_name}</b><span className="ml-auto text-muted">{timeAgo(e.created_at)}</span>
              </p>
              <p className="mt-1 text-[13px]">{e.reason}</p>
              {e.subject_type && e.subject_type !== "other" && <p className="text-[12px] text-muted">About {e.subject_type.replace("_", " ")} #{e.subject_id}</p>}
              {e.context && <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap rounded-xl bg-mist p-2 text-[12px]">{e.context}</pre>}
              {e.response && <p className="mt-2 rounded-xl bg-ok/5 p-2 text-[13px]"><b>Answer:</b> {e.response}</p>}
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {e.channel_id && <Link href={`/admin/team-chat?c=${e.channel_id}`} className="text-[12px] font-semibold text-brand">Open the conversation →</Link>}
              </div>
              {canAct && (
                <ActionForm action={respondEscalation} className="mt-2 flex flex-wrap items-end gap-2">
                  <input type="hidden" name="id" value={e.id} />
                  <input name="response" placeholder={e.direction === "ask" ? "Your answer" : "A note (optional)"} className={`${inp} min-w-0 flex-1`} />
                  {e.direction === "up" && <SubmitButton name="action" value="accept" size="sm" variant="outline">Accept</SubmitButton>}
                  {e.direction === "up" && e.subject_type && e.subject_type !== "other" && <SubmitButton name="action" value="take_over" size="sm" variant="dark">Take it over</SubmitButton>}
                  <SubmitButton name="action" value="resolve" size="sm" variant="ok">{e.direction === "ask" ? "Send answer" : "Resolved"}</SubmitButton>
                  <SubmitButton name="action" value="decline" size="sm" variant="danger">Decline</SubmitButton>
                </ActionForm>
              )}
            </section>
          );
        })}
      </div>
      <Panel title="Raise something to my superior">
        {me && sup ? <p className="mb-2 text-[12px] text-muted">Goes to {org.nodes.get(sup)?.name} unless you pick someone else above you.</p> : <p className="mb-2 text-[12px] text-warn">No superior is set for you yet.</p>}
        <ActionForm action={raiseEscalation} className="space-y-3" resetOnSuccess>
          <F label="About"><select name="subject_type" className={sel}><option value="chat_thread">A customer chat</option><option value="loan">A loan application</option><option value="request">A help request</option><option value="other">Something else</option></select></F>
          <F label="Number" hint="Chat, loan or request number"><input name="subject_id" inputMode="numeric" className={inp} /></F>
          <F label="Send to"><select name="to_staff" className={sel}><option value="">My superior</option>{uppers.map((n) => <option key={n.uid} value={n.uid}>{n.name} · {n.positionName}</option>)}</select></F>
          <F label="What do you need?"><textarea name="reason" required minLength={8} rows={3} className={area} /></F>
          <SubmitButton>Raise it</SubmitButton>
        </ActionForm>
      </Panel>
    </div>
  );
}

async function Case({ uid, org, thread }: { uid: number; org: Org; thread: number }) {
  const mine = await query<{ id: number; name: string | null; topic: string | null; status: string; last_message_at: string | null }>("SELECT id, name, topic, status, last_message_at FROM sky_chat_threads WHERE assigned_admin = ? AND status <> 'closed' ORDER BY last_message_at DESC LIMIT 20", [uid]).catch(() => []);
  const t = thread ? await getThread(thread) : null;
  const notes = t ? await notesFor({ role: t.member_role, id: t.member_id, guest: t.guest_token, thread: t.id }) : [];
  const scheduled = t ? await query<{ id: number; body: string; send_at: string; status: string }>("SELECT id, body, send_at, status FROM sky_scheduled_messages WHERE thread_id = ? ORDER BY id DESC LIMIT 10", [t.id]) : [];
  const canned = await cannedReplies().catch(() => []);
  const me = org.nodes.get(uid);
  const canTake = t && t.assigned_admin !== uid && t.status !== "closed" && (me?.isOwner || (me?.canTakeOver && t.assigned_admin && org.isAbove(uid, t.assigned_admin)));
  return (
    <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
      <Panel title="My open chats" bodyClass="p-2">
        <ul className="space-y-1">
          {mine.map((c) => <li key={c.id}><Link href={`/admin/team-chat?tab=case&thread=${c.id}`} className={`block rounded-xl px-3 py-2 text-[13px] hover:bg-mist ${c.id === thread ? "bg-mist" : ""}`}><b>#{c.id}</b> {c.name?.split(" ")[0] ?? "Guest"} <span className="text-muted">· {c.topic}</span></Link></li>)}
          {mine.length === 0 && <li className="px-3 py-4 text-[13px] text-muted">No chats assigned to you right now.</li>}
        </ul>
        <form className="mt-2 flex gap-2 px-1"><input type="hidden" name="tab" value="case" /><input name="thread" inputMode="numeric" placeholder="Chat #" className={inp} aria-label="Chat number" /><button className="h-9 rounded-full bg-ink px-3 text-[12px] font-semibold text-white">Open</button></form>
      </Panel>
      {!t ? <EmptyState icon={<MessageSquare className="size-5" />} title="Pick a chat" body="See what earlier agents wrote about this customer, add your own note, set a follow-up or schedule a reply." /> : (
        <div className="space-y-4">
          <Panel title={`Chat #${t.id} — ${t.name?.split(" ")[0] ?? "Guest"}${t.member_role ? ` (${t.member_role})` : ""}`} action={<Badge tone={t.status === "closed" ? "muted" : "ok"}>{t.status}</Badge>}>
            <p className="text-[13px] text-muted">Topic {t.topic} · team {t.team}. Names are first-name only; phone and e-mail stay hidden. Open the live chat in <Link href="/admin/support" className="font-semibold text-brand">Support & payments</Link>.</p>
            {canTake && <ActionForm action={takeOverChat} className="mt-2"><input type="hidden" name="thread_id" value={t.id} /><SubmitButton variant="dark" size="sm">Take over this chat</SubmitButton></ActionForm>}
          </Panel>
          <Panel title={`Notes for the next agent (${notes.length})`} bodyClass="space-y-3">
            <ul className="space-y-2">
              {notes.map((n) => <li key={`${n.src}${n.id}`} className="rounded-xl bg-mist p-3 text-[13px]"><p className="whitespace-pre-wrap">{n.body}</p><p className="mt-1 text-[11px] text-muted">{n.staff_name ?? "Staff"} · {timeAgo(n.created_at)}{n.subject ? ` · ${n.subject}` : ""}{n.tags ? ` · ${n.tags}` : ""}{n.src === "user" ? " · from the customer profile" : ""}</p></li>)}
              {notes.length === 0 && <li className="text-[13px] text-muted">Nobody has written about this customer yet.</li>}
            </ul>
            <ActionForm action={addCaseNote} className="space-y-2" resetOnSuccess>
              <input type="hidden" name="thread_id" value={t.id} />
              <textarea name="body" required rows={3} className={area} placeholder="What happened, what was promised, what the next person should do…" />
              <div className="flex flex-wrap items-center gap-2"><input name="tags" className={`${inp} max-w-xs`} placeholder="Tags: billing, vip" /><Check name="pinned" label="Pin" /><SubmitButton size="sm">Save note</SubmitButton></div>
            </ActionForm>
          </Panel>
          <div className="grid gap-4 md:grid-cols-2">
            <Panel title="Follow up later"><ActionForm action={addFollowup} className="space-y-2" resetOnSuccess><input type="hidden" name="thread_id" value={t.id} />
              <input name="note" required className={inp} placeholder="Call back about the GST certificate" /><input type="datetime-local" name="due_at" required className={inp} /><SubmitButton size="sm">Remind me</SubmitButton></ActionForm></Panel>
            <Panel title="Send a message later">
              <ActionForm action={scheduleMessage} className="space-y-2" resetOnSuccess><input type="hidden" name="thread_id" value={t.id} />
                <textarea name="body" required rows={2} className={area} placeholder="Good morning! Your documents are ready." id="sched-body" />
                {canned.length > 0 && <select className={sel} aria-label="Canned reply" defaultValue="" data-canned>{<option value="">Insert a canned reply…</option>}{canned.map((c) => <option key={c.id} value={c.body}>{c.title}</option>)}</select>}
                <input type="datetime-local" name="send_at" required className={inp} /><SubmitButton size="sm">Schedule</SubmitButton></ActionForm>
              <ul className="mt-2 space-y-1 text-[12px]">{scheduled.map((m) => <li key={m.id} className="flex items-center gap-2"><Badge tone={m.status === "sent" ? "ok" : m.status === "pending" ? "warn" : "muted"}>{m.status}</Badge><span className="truncate">{m.body.slice(0, 50)}</span><span className="ml-auto text-muted">{new Date(m.send_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
                {m.status === "pending" && <ActionForm action={cancelScheduled}><input type="hidden" name="id" value={m.id} /><button className="text-sale">cancel</button></ActionForm>}</li>)}</ul>
            </Panel>
          </div>
          <Panel title="Escalate this chat"><ActionForm action={raiseEscalation} className="flex flex-wrap items-end gap-2" resetOnSuccess><input type="hidden" name="subject_type" value="chat_thread" /><input type="hidden" name="subject_id" value={t.id} />
            <input name="reason" required minLength={8} className={`${inp} min-w-0 flex-1`} placeholder="Why do you need your superior?" /><SubmitButton size="sm" variant="dark">Hand over with context</SubmitButton></ActionForm></Panel>
        </div>
      )}
    </div>
  );
}

async function Records({ rec }: { rec: number }) {
  const chans = await query<{ id: number; kind: string; name: string | null; n: number; members: string; last: string | null }>(
    `SELECT c.id, c.kind, c.name, (SELECT COUNT(*) FROM sky_staff_messages m WHERE m.channel_id = c.id) AS n,
            (SELECT GROUP_CONCAT(u.firstname SEPARATOR ', ') FROM sky_staff_channel_members x JOIN users u ON u.id = x.user_id WHERE x.channel_id = c.id) AS members, c.last_message_at AS last
     FROM sky_staff_channels c ORDER BY COALESCE(c.last_message_at, c.created_at) DESC LIMIT 100`).catch(() => []);
  const msgs = rec ? await channelMessages(rec, 0) : [];
  return (
    <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
      <Panel title="All staff conversations" bodyClass="p-2"><ul className="space-y-1">{chans.map((c) => <li key={c.id}><Link href={`/admin/team-chat?tab=records&rec=${c.id}`} className={`block rounded-xl px-3 py-2 text-[13px] hover:bg-mist ${c.id === rec ? "bg-mist" : ""}`}><b>{c.name ?? c.members}</b> <span className="text-muted">· {c.n} messages</span></Link></li>)}</ul></Panel>
      {rec ? (
        <Panel title="Recorded conversation (read only)" action={<a href={`/admin/team-chat/export?c=${rec}`} className="inline-flex items-center gap-1 text-[12px] font-semibold text-brand"><Download className="size-3.5" /> CSV</a>} bodyClass="space-y-1.5 max-h-[60vh] overflow-y-auto">
          {msgs.map((m) => <p key={m.id} className="text-[13px]"><b>{m.sender}</b> <span className="text-[11px] text-muted">{new Date(m.created_at).toLocaleString("en-IN")}</span><br /><span className="whitespace-pre-wrap">{m.body}</span></p>)}
        </Panel>
      ) : <EmptyState title="Choose a conversation" body="Opening or exporting a record is written to the audit log." />}
    </div>
  );
}
