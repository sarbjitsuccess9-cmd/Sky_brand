import Link from "next/link";
import { CalendarDays, CheckCircle2, Clock, Plus, Ticket } from "lucide-react";
import { Badge } from "@/components/ui/Bits";
import { LinkTabs, PageHeader, StatCard, Table, Thumb, filterInput, td, th } from "@/features/admin/components/AdminUI";
import { formatINR } from "@/lib/format";
import { requireRole } from "@/lib/session";
import { adminCounts, adminList } from "@/features/webinars/queries";
import { StatusButtons } from "@/features/webinars/components/AdminBits";
import { dateLong, timeShort } from "@/features/webinars/time";
import { kindLabel, modeLabel, placeLine, utc } from "@/features/webinars/types";

export const metadata = { title: "Webinars" };
const TONE = { published: "ok", pending: "warn", draft: "muted", cancelled: "sale", rejected: "sale" } as const;
const TABS = ["upcoming", "pending", "past", "all"] as const;

export default async function AdminWebinarsPage({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string }> }) {
  await requireRole("admin", "/admin/webinars");
  const sp = await searchParams;
  const tab = (TABS as readonly string[]).includes(sp.tab ?? "") ? (sp.tab as (typeof TABS)[number]) : "upcoming";
  const [rows, counts] = await Promise.all([adminList(tab, sp.q?.trim() || undefined), adminCounts()]);
  return (
    <div>
      <PageHeader
        eyebrow="Content"
        title="Webinars & events"
        description="Create events, approve host proposals, see who registered and check people in."
        actions={<Link href="/admin/webinars/new" className="inline-flex h-9 items-center gap-1.5 rounded-full bg-brand px-4 text-[13px] font-semibold text-white hover:bg-brand-600"><Plus className="size-4" /> New webinar</Link>}
      />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Upcoming" value={counts.upcoming} icon={<CalendarDays className="size-4" />} href="/admin/webinars?tab=upcoming" />
        <StatCard label="Waiting for review" value={counts.pending} tone="warn" icon={<Clock className="size-4" />} href="/admin/webinars?tab=pending" />
        <StatCard label="Seats booked" value={counts.registrations} tone="ok" icon={<Ticket className="size-4" />} />
        <StatCard label="All events" value={counts.all} tone="dark" icon={<CheckCircle2 className="size-4" />} href="/admin/webinars?tab=all" />
      </div>
      <LinkTabs
        active={tab}
        items={[
          { key: "upcoming", label: "Upcoming", href: "/admin/webinars?tab=upcoming", count: counts.upcoming },
          { key: "pending", label: "Proposals", href: "/admin/webinars?tab=pending", count: counts.pending },
          { key: "past", label: "Past", href: "/admin/webinars?tab=past", count: counts.past },
          { key: "all", label: "All", href: "/admin/webinars?tab=all", count: counts.all },
        ]}
      />
      <form className="mb-4 flex gap-2">
        <input type="hidden" name="tab" value={tab} />
        <input name="q" defaultValue={sp.q ?? ""} placeholder="Search title, city, host…" className={`${filterInput} w-full max-w-sm`} />
        <button className="h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-white">Search</button>
      </form>
      <Table head={<>{["Event", "When (IST)", "Where", "Seats", "Price", "Status", ""].map((h) => <th key={h} className={th}>{h}</th>)}</>}>
          {rows.map((w) => (
            <tr key={w.id} className="border-t border-line">
              <td className={td}>
                <Link href={`/admin/webinars/${w.id}`} className="flex min-w-[220px] items-center gap-3">
                  <Thumb src={w.cover} className="size-12" />
                  <span className="min-w-0"><span className="block truncate text-[14px] font-semibold hover:text-brand">{w.title}</span><span className="block text-[12px] text-muted">{kindLabel(w.kind)} · {w.host_name}{w.is_promoted ? " · promoted" : ""}{w.proposed_by_role ? ` · proposed by ${w.proposed_by_role} #${w.proposed_by_id}` : ""}</span></span>
                </Link>
              </td>
              <td className={`${td} whitespace-nowrap text-[13px]`}>{dateLong(utc(w.starts_at))}<br /><span className="text-muted">{timeShort(utc(w.starts_at))}</span></td>
              <td className={`${td} text-[13px]`}><span className="block min-w-[120px]">{placeLine(w)}</span><span className="text-[12px] text-muted">{modeLabel(w.mode)}</span></td>
              <td className={`${td} whitespace-nowrap text-[13px] tabular-nums`}>{w.registered}{w.capacity ? ` / ${w.capacity}` : ""}{w.waitlisted > 0 && <span className="text-warn"> +{w.waitlisted} waiting</span>}<br /><span className="text-[12px] text-muted">{w.attended_count} attended</span></td>
              <td className={`${td} whitespace-nowrap text-[13px]`}>{Number(w.price) > 0 ? formatINR(w.price) : "Free"}</td>
              <td className={td}><Badge tone={TONE[w.status as keyof typeof TONE] ?? "muted"}>{w.status}</Badge></td>
              <td className={td}><StatusButtons id={w.id} status={w.status} compact /></td>
            </tr>
          ))}
          {!rows.length && <tr><td colSpan={7} className="px-3 py-10 text-center text-[14px] text-muted">Nothing here yet.</td></tr>}
        </Table>
      <p className="mt-3 text-[12px] text-muted">Showing {rows.length}. <Link href="/webinars" target="_blank" className="font-semibold text-brand">Open public page ↗</Link></p>
    </div>
  );
}
