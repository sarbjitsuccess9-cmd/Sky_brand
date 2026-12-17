import Link from "next/link";
import { Eye, Plus } from "lucide-react";
import { can, requirePermission } from "@/features/admin/access";
import { LinkTabs, PageHeader, Panel, Table, td, th } from "@/features/admin/components/AdminUI";
import { Badge } from "@/components/ui/Bits";
import "@/features/occasions/occasions.css";
import { OccasionWordmark } from "@/components/layout/OccasionWordmark";
import { RushForm, SettingsForm, ToggleOccasion } from "@/features/occasions/components/AdminForms";
import { getRushWindows, getSettings, listOccasions, instancesOf } from "@/features/occasions/queries";
import { dayAt, fmtRange, hhmm } from "@/features/occasions/calendar";

export const metadata = { title: "Occasions & rush hours" };

const TONE = { festive: "brand", calm: "muted", solemn: "warn" } as const;

export default async function OccasionsAdmin({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePermission("occasions", "view");
  const sp = await searchParams;
  const tab = sp.tab === "rush" || sp.tab === "settings" ? sp.tab : "calendar";
  const [canEdit, st] = await Promise.all([can("occasions", "edit"), getSettings()]);
  const tabs = [
    { key: "calendar", label: "Calendar", href: "/admin/occasions" },
    { key: "rush", label: "Rush hours", href: "/admin/occasions?tab=rush" },
    { key: "settings", label: "Switches", href: "/admin/occasions?tab=settings" },
  ];
  const today = dayAt(Date.now(), st.tz);
  return (
    <div>
      <PageHeader
        title="Occasions & rush hours"
        description="Festival and remembrance logos, banners and “did you know” cards, plus the lively highlight at busy times of day."
        actions={
          <>
            <Link href="/occasions/logos" target="_blank" className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line bg-white px-4 text-[13px] font-semibold hover:border-ink"><Eye className="size-4" /> All logos</Link>
            {canEdit && <Link href="/admin/occasions/new" className="inline-flex h-10 items-center gap-1.5 rounded-full bg-brand px-4 text-[13px] font-semibold text-white hover:bg-brand-600"><Plus className="size-4" /> Add occasion</Link>}
          </>
        }
      />
      <LinkTabs items={tabs} active={tab} />
      {tab === "calendar" && <Calendar today={today} canEdit={canEdit} />}
      {tab === "rush" && <Rush canEdit={canEdit} />}
      {tab === "settings" && (
        <Panel title="What shows, and where">
          {canEdit ? <SettingsForm s={st} /> : <p className="text-[13px] text-muted">You can view these switches but not change them.</p>}
          <p className="mt-4 max-w-2xl text-[12.5px] text-muted">
            Preview any day on the live site by adding <code className="rounded bg-mist px-1">?occasion=diwali</code> to a page address (use <code className="rounded bg-mist px-1">?occasion=off</code> to leave). Dates for festivals that follow the moon are
            estimates for Delhi and can be off by a day in other places; check each against a local calendar and edit here.
          </p>
        </Panel>
      )}
    </div>
  );
}

async function Calendar({ today, canEdit }: { today: string; canEdit: boolean }) {
  const { rows, dates } = await listOccasions();
  const y = Number(today.slice(0, 4));
  const list = rows
    .map((r) => {
      const inst = instancesOf(r, dates.get(r.id) ?? [], [y, y + 1]).filter((i) => i.end >= today);
      return { r, next: inst[0] ?? null };
    })
    .sort((a, b) => (a.next?.start ?? "9999") < (b.next?.start ?? "9999") ? -1 : 1);
  return (
    <Table head={<><th className={th}>Occasion</th><th className={th}>Next</th><th className={th}>Mood</th><th className={th}>Shows</th><th className={th}>Logo</th><th className={th} /></>}>
      {list.map(({ r, next }) => (
        <tr key={r.id} className={r.enabled ? "" : "opacity-60"}>
          <td className={td}>
            <Link href={`/admin/occasions/${r.id}`} className="font-semibold hover:text-brand">{r.name}</Link>
            <div className="text-[11.5px] text-faint">{r.region === "global" ? "Global" : "India"} · {r.category}</div>
          </td>
          <td className={td}>{next ? <>{fmtRange(next.start, next.end)}{next.start <= today && today <= next.end && <Badge tone="ok" className="ml-2">today</Badge>}</> : <span className="text-faint">No date</span>}</td>
          <td className={td}><Badge tone={TONE[r.tone]}>{r.tone}</Badge></td>
          <td className={`${td} text-[12px] text-muted`}>{[r.logo_on && "logo", r.banner_on && "banner", r.history_on && "history", r.app_on && "app"].filter(Boolean).join(" · ") || "nothing"}</td>
          <td className={td}><div className="w-40 overflow-hidden"><OccasionWordmark motif={r.motif} a={r.color_a} b={r.color_b} year={Number((next?.start ?? today).slice(0, 4))} still className="whitespace-nowrap text-[22px] sm:text-[22px]" /></div></td>
          <td className={`${td} text-right`}><div className="flex items-center justify-end gap-2">{canEdit && <ToggleOccasion id={r.id} on={r.enabled === 1} />}<Link href={`/admin/occasions/${r.id}`} className="text-[12px] font-semibold text-brand">Edit</Link></div></td>
        </tr>
      ))}
    </Table>
  );
}

async function Rush({ canEdit }: { canEdit: boolean }) {
  const list = await getRushWindows(false);
  return (
    <div className="space-y-4">
      <p className="max-w-3xl text-[13px] text-muted">
        In these windows (India time, checked in the visitor&apos;s browser so pages stay fast) the header gets a travelling light and a slim offer strip appears. They never show on solemn days. Only write offers that are true and live.
      </p>
      {list.map((w) => (
        <Panel key={w.id} title={`${w.label}  ·  ${hhmm(w.s)} to ${hhmm(w.e)}`} className={w.enabled ? "" : "opacity-70"}>
          {canEdit ? <RushForm w={w} /> : <p className="text-[13px] text-muted">{w.headline}</p>}
        </Panel>
      ))}
      {canEdit && <Panel title="Add a window"><RushForm /></Panel>}
    </div>
  );
}
