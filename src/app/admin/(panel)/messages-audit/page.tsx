import Link from "next/link";
import { Download, ShieldAlert } from "lucide-react";
import { auditTranscript, listAuditThreads, listBlocks, listFlaggedMessages, listReports, listReveals } from "@/features/messaging/audit";
import { ReportButtons, StaffReply, UnblockButton } from "@/features/messaging/components/AuditActions";
import { LinkTabs, PageHeader, Pager, Table, filterInput, td, th } from "@/features/admin/components/AdminUI";
import { Badge } from "@/components/ui/Bits";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata = { title: "Message audit" };

type SP = Promise<{ tab?: string; q?: string; t?: string; page?: string }>;
const when = (s: string) => formatDate(s, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export default async function MessagesAuditPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const tab = ["threads", "flagged", "reports", "blocks", "reveals"].includes(sp.tab ?? "") ? sp.tab! : "threads";
  const openId = Number(sp.t) || 0;
  const tr = openId ? await auditTranscript(openId) : null;
  const tabs = ["threads", "flagged", "reports", "blocks", "reveals"].map((k) => ({ key: k, label: { threads: "All conversations", flagged: "Flagged messages", reports: "Reports", blocks: "Blocks", reveals: "Urgent calls" }[k]!, href: `/admin/messages-audit?tab=${k}` }));

  return (
    <div>
      <PageHeader
        title="Message audit"
        description="Every chat between businesses (and customers) is recorded here, including what people typed before phone numbers, emails and social handles were hidden. Staff can join any conversation."
        actions={<a href={`/admin/messages-audit/export?${new URLSearchParams({ ...(sp.q ? { q: sp.q } : {}), ...(tab === "flagged" ? { flagged: "1" } : {}) })}`} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-white px-3.5 text-[13px] font-semibold"><Download className="size-4" /> Export CSV</a>}
      />
      <LinkTabs items={tabs} active={tab} />

      {tr ? (
        <div className="space-y-4">
          <Link href={`/admin/messages-audit?tab=${tab}`} className="text-[13px] font-semibold text-brand">← Back to the list</Link>
          <div className="rounded-2xl border border-line bg-white p-4">
            <p className="font-display text-lg font-bold">{tr.thread.a} <span className="text-faint">↔</span> {tr.thread.b}</p>
            <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[12.5px] text-muted">
              Thread #{tr.thread.id} · {tr.thread.context_label ?? tr.thread.context_type} <Badge tone={tr.thread.status === "open" ? "ok" : "muted"}>{tr.thread.status}</Badge>
              {tr.thread.flags > 0 && <Badge tone="warn">{tr.thread.flags} flag{tr.thread.flags > 1 ? "s" : ""}</Badge>}
              <a className="font-semibold text-brand" href={`/admin/messages-audit/export?t=${tr.thread.id}`}>Export this thread</a>
            </p>
          </div>
          <ul className="space-y-2">
            {tr.messages.map((m) => (
              <li key={m.id} className={cn("rounded-2xl border p-3.5 text-[13.5px]", m.flagged ? "border-gold/50 bg-gold/10" : "border-line bg-white")}>
                <p className="flex flex-wrap items-center gap-2 text-[12px] text-muted"><b className="text-ink">{m.sender}</b> {when(m.created_at)} {m.read_at ? "· read" : "· unread"} {m.flagged && <Badge tone="warn"><ShieldAlert className="mr-1 inline size-3" />hidden: {m.reason}</Badge>}</p>
                <p className="mt-1 whitespace-pre-wrap">{m.body}</p>
                {m.original && <p className="mt-1.5 rounded-lg bg-white/70 px-2.5 py-1.5 text-[12.5px] ring-1 ring-gold/40"><b>Typed originally:</b> {m.original}</p>}
                {m.attachments.map((a) => <a key={a.url} href={a.url} target="_blank" rel="noreferrer" className="mt-1 block text-[12.5px] font-semibold text-brand underline">{a.name}</a>)}
              </li>
            ))}
          </ul>
          {tr.reports.length > 0 && <p className="text-[12.5px] text-muted">Reports: {tr.reports.map((r) => `${r.reporter}: “${r.reason}” (${r.status})`).join(" · ")}</p>}
          <StaffReply threadId={tr.thread.id} closed={tr.thread.status === "closed"} />
        </div>
      ) : tab === "threads" ? (
        <Threads q={sp.q} page={Number(sp.page) || 1} />
      ) : tab === "flagged" ? (
        <Flagged />
      ) : tab === "reports" ? (
        <Reports />
      ) : tab === "blocks" ? (
        <Blocks />
      ) : (
        <Reveals />
      )}
    </div>
  );
}

async function Threads({ q, page }: { q?: string; page: number }) {
  const { rows, total } = await listAuditThreads({ q, page });
  return (
    <>
      <form className="mb-3 flex gap-2" action="/admin/messages-audit">
        <input name="q" defaultValue={q} placeholder="Search names, messages, thread #" className={cn(filterInput, "w-full max-w-sm")} />
        <button className="h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-white">Search</button>
      </form>
      <Table head={<><th className={th}>Between</th><th className={th}>About</th><th className={th}>Last message</th><th className={th}>Msgs</th><th className={th}></th></>}>
        {rows.map((r) => (
          <tr key={r.id}>
            <td className={td}><Link className="font-semibold hover:text-brand" href={`/admin/messages-audit?t=${r.id}`}>{r.a}<br /><span className="text-muted">↔ {r.b}</span></Link></td>
            <td className={td}>{r.context_label ?? r.context_type}</td>
            <td className={td}><span className="line-clamp-1 max-w-xs text-muted">{r.preview ?? "—"}</span>{r.last_message_at && <span className="text-[11px] text-faint">{when(r.last_message_at)}</span>}</td>
            <td className={td}>{r.messages}</td>
            <td className={td}>{r.flags > 0 && <Badge tone="warn">{r.flags} flagged</Badge>} {r.staff_joined && <Badge tone="brand">staff in</Badge>} {r.status === "closed" && <Badge tone="muted">closed</Badge>}</td>
          </tr>
        ))}
        {rows.length === 0 && <tr><td className={td} colSpan={5}>No conversations match.</td></tr>}
      </Table>
      <Pager page={page} total={total} pageSize={30} basePath="/admin/messages-audit" params={{ q }} />
    </>
  );
}

async function Flagged() {
  const rows = await listFlaggedMessages();
  return (
    <Table head={<><th className={th}>When</th><th className={th}>From</th><th className={th}>Shown to receiver</th><th className={th}>Typed originally</th><th className={th}>Why</th></>}>
      {rows.map((r) => (
        <tr key={r.id}>
          <td className={td}><Link className="text-brand" href={`/admin/messages-audit?t=${r.thread_id}&tab=flagged`}>{when(r.created_at)}</Link></td>
          <td className={td}>{r.sender}</td>
          <td className={td}>{r.body}</td>
          <td className={td}><b>{r.original}</b></td>
          <td className={td}>{r.reason}</td>
        </tr>
      ))}
      {rows.length === 0 && <tr><td className={td} colSpan={5}>Nothing flagged.</td></tr>}
    </Table>
  );
}

async function Reports() {
  const rows = await listReports();
  return (
    <Table head={<><th className={th}>When</th><th className={th}>Reporter</th><th className={th}>Reason</th><th className={th}>Status</th><th className={th}></th></>}>
      {rows.map((r) => (
        <tr key={r.id}>
          <td className={td}><Link className="text-brand" href={`/admin/messages-audit?t=${r.thread_id}&tab=reports`}>{when(r.created_at)}</Link></td>
          <td className={td}>{r.reporter}</td>
          <td className={td}>{r.reason}</td>
          <td className={td}><Badge tone={r.status === "open" ? "warn" : "muted"}>{r.status}</Badge></td>
          <td className={td}>{r.status === "open" && <ReportButtons id={r.id} />}</td>
        </tr>
      ))}
      {rows.length === 0 && <tr><td className={td} colSpan={5}>No reports.</td></tr>}
    </Table>
  );
}

async function Blocks() {
  const rows = await listBlocks();
  return (
    <Table head={<><th className={th}>When</th><th className={th}>Blocked by</th><th className={th}>Blocked</th><th className={th}>Reason</th><th className={th}></th></>}>
      {rows.map((r) => (
        <tr key={r.id}><td className={td}>{when(r.created_at)}</td><td className={td}>{r.blocker}</td><td className={td}>{r.blocked}</td><td className={td}>{r.reason ?? "—"}</td><td className={td}><UnblockButton id={r.id} /></td></tr>
      ))}
      {rows.length === 0 && <tr><td className={td} colSpan={5}>No blocks.</td></tr>}
    </Table>
  );
}

async function Reveals() {
  const rows = await listReveals();
  return (
    <Table head={<><th className={th}>When</th><th className={th}>Customer</th><th className={th}>Business</th><th className={th}>How</th><th className={th}>Reason</th><th className={th}>IP</th></>}>
      {rows.map((r) => (
        <tr key={r.id}><td className={td}>{when(r.created_at)}</td><td className={td}>{r.viewer}</td><td className={td}>{r.target}</td><td className={td}>{r.channel === "phone" ? "Number shown" : "Sky call-back"}</td><td className={td}>{r.reason}</td><td className={td}>{r.ip}</td></tr>
      ))}
      {rows.length === 0 && <tr><td className={td} colSpan={6}>No urgent call requests yet.</td></tr>}
    </Table>
  );
}
