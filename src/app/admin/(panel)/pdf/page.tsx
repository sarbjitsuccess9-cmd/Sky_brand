import Link from "next/link";
import { Download, FileText, Palette, Type, Users } from "lucide-react";
import { can, requirePermission } from "@/features/admin/access";
import { flag } from "@/features/admin/flags";
import { LinkTabs, PageHeader, Panel, StatCard, Table, td, th } from "@/features/admin/components/AdminUI";
import { Badge } from "@/components/ui/Bits";
import { listFonts, listLimits, listStarters, stats } from "@/features/pdfdesigner/queries";
import { recentOwners, starterStats } from "@/features/pdfdesigner/admin/service";
import { FontToggle, LimitRow, StarterRow, SwitchForm } from "@/features/pdfdesigner/admin/Forms";
import { duplicateStarterAction, newStarterAction } from "@/features/pdfdesigner/admin/actions";
import { PAGE_PRESETS, sanitizeDoc } from "@/features/pdfdesigner/types";
import { FONTS } from "@/features/pdfdesigner/lib/fontDefs";

export const metadata = { title: "PDF designer" };
const TABS = ["overview", "starters", "fonts", "limits"] as const;
type Tab = (typeof TABS)[number];

export default async function AdminPdfPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePermission("pdf", "view");
  const sp = await searchParams;
  const tab: Tab = (TABS as readonly string[]).includes(sp.tab ?? "") ? (sp.tab as Tab) : "overview";
  const [canEdit, canDelete, on] = await Promise.all([can("pdf", "edit"), can("pdf", "delete"), flag("pdf_designer", true)]);
  return (
    <div>
      <PageHeader title="PDF designer" description="The visual PDF editor every Business Engine and Seller Hub account gets: starter templates, fonts, per-plan limits and the on/off switch." eyebrow="Content" actions={<SwitchForm on={on} canEdit={canEdit} />} />
      <LinkTabs active={tab} items={[{ key: "overview", label: "Overview", href: "/admin/pdf" }, { key: "starters", label: "Starter templates", href: "/admin/pdf?tab=starters" }, { key: "fonts", label: "Fonts", href: "/admin/pdf?tab=fonts" }, { key: "limits", label: "Plan limits", href: "/admin/pdf?tab=limits" }]} />
      {tab === "overview" && <Overview on={on} />}
      {tab === "starters" && <Starters canEdit={canEdit} canDelete={canDelete} />}
      {tab === "fonts" && <Fonts canEdit={canEdit} />}
      {tab === "limits" && <Limits canEdit={canEdit} />}
    </div>
  );
}

async function Overview({ on }: { on: boolean }) {
  const [s, owners] = await Promise.all([stats(), recentOwners()]);
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard label="Status" value={on ? "On" : "Off"} tone={on ? "ok" : "warn"} icon={<Palette className="size-4" />} />
        <StatCard label="Designs saved" value={s.templates} icon={<FileText className="size-4" />} />
        <StatCard label="Accounts using it" value={s.owners} icon={<Users className="size-4" />} />
        <StatCard label="PDFs made (30 days)" value={s.exports30} icon={<Download className="size-4" />} tone="dark" />
        <StatCard label="Pages made (30 days)" value={s.pages30} />
      </div>
      <Panel title="Most recent accounts">
        {owners.length === 0 ? <p className="text-sm text-muted">Nobody has saved a design yet.</p> : (
          <Table head={<><th className={th}>Account</th><th className={th}>Designs</th><th className={th}>Last edited</th></>}>
            {owners.map((o) => (
              <tr key={`${o.owner_role}-${o.owner_id}`}>
                <td className={td}><Badge tone="muted">{o.owner_role}</Badge> <span className="ml-1 tabular-nums">#{o.owner_id}</span></td>
                <td className={td}>{o.designs}</td>
                <td className={td}>{o.last_at}</td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
      <p className="text-[13px] text-muted">Everything runs in the visitor&apos;s browser (pdf-lib + pdf.js, served from this site). Files are stored privately; only the owner can open them.</p>
    </div>
  );
}

async function Starters({ canEdit, canDelete }: { canEdit: boolean; canDelete: boolean }) {
  const [list, uses] = await Promise.all([listStarters(false), starterStats()]);
  const useMap = new Map(uses.map((u) => [u.starter_id, u.n]));
  return (
    <div className="space-y-4">
      {canEdit && (
        <Panel title="New starter template">
          <form action={newStarterAction} className="flex flex-wrap items-end gap-2">
            <label className="block min-w-[200px] flex-1"><span className="mb-0.5 block text-[10.5px] font-semibold uppercase tracking-wide text-faint">Name</span><input name="title" required placeholder="Wedding invitation" className="h-9 w-full rounded-lg border border-line bg-white px-3 text-[13px]" /></label>
            <label className="block w-56"><span className="mb-0.5 block text-[10.5px] font-semibold uppercase tracking-wide text-faint">Page size</span><select name="size" className="h-9 w-full rounded-lg border border-line bg-white px-2 text-[13px]">{PAGE_PRESETS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}</select></label>
            <button className="h-9 rounded-full bg-brand px-4 text-[13px] font-semibold text-white hover:bg-brand-600">Create &amp; open designer</button>
          </form>
          <p className="mt-2 text-[12px] text-muted">New starters stay hidden until you tick “Show to users”. Starters contain text, shapes and logo placeholders — never uploaded pictures.</p>
        </Panel>
      )}
      <div className="space-y-3">
        {list.map((s) => {
          let pages = 0;
          try { pages = sanitizeDoc(JSON.parse(s.doc))?.pages.length ?? 0; } catch { /* broken JSON shows 0 */ }
          return (
            <div key={s.id} className="rounded-2xl border border-line bg-white p-3">
              <div className="mb-2 flex flex-wrap items-center gap-2 text-[12px] text-muted">
                <Badge tone={s.active ? "ok" : "muted"}>{s.active ? "Live" : "Hidden"}</Badge>
                <span>{s.kind === "presentation" ? "Slides" : "Document"} · {pages} page{pages === 1 ? "" : "s"} · used {useMap.get(s.id) ?? 0}×</span>
                {canEdit && <Link href={`/admin/pdf/starter/${s.id}`} data-testid={`edit-starter-${s.id}`} className="ml-auto rounded-full bg-ink px-3 py-1 text-[12px] font-semibold text-white hover:bg-night-3">Open in designer</Link>}
                {canEdit && <form action={duplicateStarterAction}><input type="hidden" name="id" value={s.id} /><button className="rounded-full border border-line px-3 py-1 text-[12px] font-semibold text-ink hover:border-ink">Duplicate</button></form>}
              </div>
              <StarterRow s={s} canEdit={canEdit} canDelete={canDelete} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

async function Fonts({ canEdit }: { canEdit: boolean }) {
  const rows = await listFonts(false);
  return (
    <Panel title="Fonts offered in the editor" action={<Type className="size-4 text-muted" />}>
      <Table head={<><th className={th}>Font</th><th className={th}>Group</th><th className={th}>Italic</th><th className={th}>Status</th><th className={th} /></>}>
        {rows.map((r) => {
          const d = FONTS.find((f) => f.key === r.font_key);
          return (
            <tr key={r.font_key}>
              <td className={td}><span style={{ fontFamily: d?.css ? `${d.css}, sans-serif` : undefined }} className="text-[15px] font-semibold">{r.label}</span></td>
              <td className={td}>{d?.group ?? "—"}</td>
              <td className={td}>{d?.italic ? "Yes" : "No"}</td>
              <td className={td}><Badge tone={r.active ? "ok" : "muted"}>{r.active ? "Shown" : "Hidden"}</Badge></td>
              <td className={td}><FontToggle fontKey={r.font_key} active={!!r.active} canEdit={canEdit} /></td>
            </tr>
          );
        })}
      </Table>
      <p className="mt-3 text-[12px] text-muted">Bundled, offline fonts (Latin, ₹ and Devanagari are supported). Hiding a font only removes it from the picker — designs that already use it keep working. New font files are added by a developer under <code>public/pdf-fonts</code> (<code>node scripts/pdf-assets.mjs</code>).</p>
    </Panel>
  );
}

async function Limits({ canEdit }: { canEdit: boolean }) {
  const rows = await listLimits();
  return (
    <div className="space-y-3">
      <p className="text-[13px] text-muted">Every plan can use the designer. These numbers decide how much. Entrepreneurs follow their plan; Seller Hub accounts use the “Seller Hub” row. The server enforces each limit when something is saved or uploaded.</p>
      {rows.map((r) => <LimitRow key={r.tier} row={r} canEdit={canEdit} />)}
    </div>
  );
}
