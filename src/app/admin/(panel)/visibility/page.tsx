import { BadgeCheck, Megaphone, Sparkles, Star } from "lucide-react";
import { query } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { PageHeader, Panel, LinkTabs, StatCard, Table, th, td } from "@/features/admin/components/AdminUI";
import { Badge } from "@/components/ui/Bits";
import { HighlightActions, HighlightForm, ModerateButtons, PolicyForm, PriceForm, QuickBrandSwitch, RecalcButton, SkyBoostSwitch } from "@/features/visibility/components/AdminForms";
import { LabelChip } from "@/features/visibility/components/Promoted";
import { listHighlights, listPromoPrices, listPromotions, targetOptions } from "@/features/visibility/queries";
import { getTieredListing } from "@/features/visibility/listing";
import { getRankSettings } from "@/features/visibility/settings";
import { KINDS, SLOTS, slotLabel, type Kind } from "@/features/visibility/types";
import { adminReviews, reviewCounts } from "@/features/reviews/queries";
import { Stars } from "@/features/reviews/components/Stars";
import type { ReviewStatus } from "@/features/reviews/types";

export const metadata = { title: "Visibility & ranking" };
type SP = { tab?: string; kind?: string; slot?: string; cat?: string; rs?: string };

function status(h: { is_active: number; starts_at: string | null; ends_at: string | null }) {
  const now = new Date().toISOString().slice(0, 19).replace("T", " ");
  if (!h.is_active) return <Badge tone="muted">Paused</Badge>;
  if (h.ends_at && h.ends_at < now) return <Badge tone="muted">Ended</Badge>;
  if (h.starts_at && h.starts_at > now) return <Badge tone="brand">Scheduled</Badge>;
  return <Badge tone="ok">Live</Badge>;
}

export default async function VisibilityPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const tab = ["highlights", "ranking", "preview", "reviews", "ads"].includes(sp.tab ?? "") ? sp.tab! : "highlights";
  const [settings, counts] = await Promise.all([getRankSettings(), reviewCounts()]);
  const tabs = [
    { key: "highlights", label: "Highlights" }, { key: "ranking", label: "Ranking policy" }, { key: "preview", label: "Order preview" },
    { key: "reviews", label: "Reviews", count: counts.pending + counts.reported }, { key: "ads", label: "Ads & prices" },
  ].map((t) => ({ ...t, href: `/admin/visibility?tab=${t.key}` }));

  return (
    <div>
      <PageHeader eyebrow="Growth" title="Visibility & ranking" description="Decide what shoppers see first: highlighted and sponsored, then most viewed and used, then top sellers, then new sellers. Plans, ratings and Sky Brand's own boost feed the order." />
      <LinkTabs items={tabs} active={tab} />
      {tab === "highlights" && <HighlightsTab settings={settings.skyBoostOn} />}
      {tab === "ranking" && <Panel title="Ranking policy"><PolicyForm s={settings} /><div className="mt-4"><RecalcButton /></div></Panel>}
      {tab === "preview" && <PreviewTab sp={sp} />}
      {tab === "reviews" && <ReviewsTab sp={sp} counts={counts} />}
      {tab === "ads" && <AdsTab />}
    </div>
  );
}

async function HighlightsTab({ settings: skyOn }: { settings: boolean }) {
  const [rows, options] = await Promise.all([listHighlights(), targetOptions()]);
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel><SkyBoostSwitch on={skyOn} /></Panel>
        <Panel><QuickBrandSwitch brands={options.brand} /></Panel>
      </div>
      <Panel title="Add a highlight"><HighlightForm options={options} /></Panel>
      <Panel title={`All highlights (${rows.length})`} bodyClass="p-0">
        <div className="overflow-x-auto">
          <Table head={<><th className={th}>Target</th><th className={th}>Where</th><th className={th}>Label</th><th className={th}>Strength</th><th className={th}>When</th><th className={th}>Reach</th><th className={th}>Status</th><th className={th} /></>}>
            {rows.map((h) => (
              <tr key={h.id} className="border-t border-line">
                <td className={td}><p className="font-semibold">{h.target_name ?? `#${h.target_id}`}</p><p className="text-[11px] text-faint">{h.target_type}{h.target_role ? ` · ${h.target_role}` : ""} · {h.source === "ad_campaign" ? "bought ad" : h.source}{h.note ? ` · ${h.note}` : ""}</p></td>
                <td className={td}><p className="text-[12.5px]">{h.scope === "global" ? "Everywhere" : `${h.scope}: ${h.scope_value}`}</p><p className="text-[11px] text-faint">{slotLabel(h.slot)}</p></td>
                <td className={td}><LabelChip label={h.label} className="!pointer-events-auto" /></td>
                <td className={td}>{h.weight}</td>
                <td className={`${td} text-[12px] text-muted`}>{h.starts_at ? formatDate(h.starts_at) : "now"} → {h.ends_at ? formatDate(h.ends_at) : "open"}</td>
                <td className={`${td} text-[12px]`}>{h.impressions.toLocaleString("en-IN")} seen · {h.clicks.toLocaleString("en-IN")} clicks</td>
                <td className={td}>{status(h)}</td>
                <td className={td}><HighlightActions id={h.id} active={!!h.is_active} editable={h.source === "admin"} /></td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={8} className="p-8 text-center text-[13px] text-muted">No highlights yet. Sky Brand&apos;s own listings still lead while the boost is on.</td></tr>}
          </Table>
        </div>
      </Panel>
    </div>
  );
}

async function PreviewTab({ sp }: { sp: SP }) {
  const kind = (KINDS.some((k) => k.value === sp.kind) ? sp.kind : "product") as Kind;
  const slot = sp.slot ?? (kind === "course" ? "course_rail" : kind === "webinar" ? "webinar_rail" : "home_rail");
  const cat = Number(sp.cat) > 0 ? Number(sp.cat) : null;
  const [sections, cats] = await Promise.all([
    getTieredListing({ kind, slot, category: cat }),
    query<{ id: number; name: string }>("SELECT id, name FROM category_list WHERE status = 1 AND delete_flag = 0 AND eb_vendor_id IS NULL ORDER BY sort_order, name"),
  ]);
  const sel = "h-9 rounded-full border border-line bg-white px-3 text-[13px]";
  return (
    <div className="space-y-4">
      <form className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="tab" value="preview" />
        <select name="kind" defaultValue={kind} className={sel}>{KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}</select>
        <select name="slot" defaultValue={slot} className={sel}>{SLOTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select>
        <select name="cat" defaultValue={cat ?? ""} className={sel}><option value="">All categories</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <button className="h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-white">Preview</button>
      </form>
      {sections.length === 0 && <Panel><p className="py-6 text-center text-[13px] text-muted">Nothing would show for this slot.</p></Panel>}
      {sections.map((s, n) => (
        <Panel key={s.key} title={`${n + 1}. ${s.title} (${s.items.length})`}>
          <ol className="grid gap-1.5 sm:grid-cols-2">
            {s.items.map((it, i) => (
              <li key={`${it.kind}${it.id}`} className="flex items-center gap-2 rounded-lg bg-mist px-3 py-2 text-[13px]">
                <span className="w-5 text-faint">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate font-medium">{it.product?.name ?? it.card?.title}</span>
                <span className="truncate text-[11px] text-muted">{it.product?.seller_name ?? it.card?.subtitle}</span>
                {it.label && <Badge tone={it.label === "Sponsored" ? "gold" : "brand"}>{it.label}{it.source === "plan" ? " · plan" : ""}</Badge>}
              </li>
            ))}
          </ol>
        </Panel>
      ))}
    </div>
  );
}

async function ReviewsTab({ sp, counts }: { sp: SP; counts: Awaited<ReturnType<typeof reviewCounts>> }) {
  const rs = (["pending", "reported", "published", "hidden"].includes(sp.rs ?? "") ? sp.rs : "pending") as ReviewStatus | "reported";
  const rows = await adminReviews(rs);
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Waiting for a look" value={counts.pending} icon={<Star className="size-4" />} />
        <StatCard label="Reported" value={counts.reported} icon={<Megaphone className="size-4" />} />
        <StatCard label="All reviews" value={counts.total} icon={<BadgeCheck className="size-4" />} />
      </div>
      <LinkTabs active={rs} items={(["pending", "reported", "published", "hidden"] as const).map((k) => ({ key: k, label: k[0]!.toUpperCase() + k.slice(1), href: `/admin/visibility?tab=reviews&rs=${k}` }))} />
      <div className="space-y-2.5">
        {rows.map((r) => (
          <div key={r.id} className="rounded-2xl border border-line bg-white p-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <Stars value={r.rating} /><b className="text-[13px]">{r.reviewer_name}</b>
              <Badge tone="muted">{r.target_type}: {r.target_name ?? `#${r.target_id}`}</Badge>
              {r.verified === 1 && <Badge tone="ok">Verified</Badge>}{r.report_count > 0 && <Badge tone="sale">{r.report_count} reports</Badge>}
              <span className="ml-auto text-[12px] text-faint">{formatDate(r.created_at)}</span>
            </div>
            {r.title && <p className="mt-2 text-[14px] font-semibold">{r.title}</p>}
            <p className="mt-1 whitespace-pre-line text-[13.5px] text-ink/80">{r.body}</p>
            <div className="mt-3"><ModerateButtons id={r.id} status={r.status} /></div>
          </div>
        ))}
        {!rows.length && <p className="rounded-2xl border border-dashed border-line p-8 text-center text-[13px] text-muted">Nothing here.</p>}
      </div>
    </div>
  );
}

async function AdsTab() {
  const [prices, promos] = await Promise.all([listPromoPrices(), listPromotions()]);
  return (
    <div className="space-y-4">
      <Panel title="Price list (₹ per day, before GST)"><div className="space-y-2">{prices.map((p) => <PriceForm key={p.slot} p={p} />)}</div>
        <p className="mt-3 text-[12px] text-muted">Location multipliers and free days per plan are in Ranking policy. Businesses buy these from Engine → Promote and Seller Hub → Promote.</p></Panel>
      <Panel title={`Ad campaigns bought (${promos.length})`} bodyClass="p-0">
        <div className="overflow-x-auto"><Table head={<><th className={th}>Business</th><th className={th}>Target</th><th className={th}>Slot</th><th className={th}>Days</th><th className={th}>Paid</th><th className={th}>Reach</th><th className={th}>Status</th></>}>
          {promos.map((p) => (
            <tr key={p.id} className="border-t border-line">
              <td className={td}>{p.owner_name ?? `${p.owner_role} #${p.owner_id}`}</td><td className={td}>{p.target_name ?? p.target_type}</td><td className={td}>{slotLabel(p.slot)}<p className="text-[11px] text-faint">{p.scope === "global" ? "Everywhere" : `${p.scope}: ${p.scope_value}`}</p></td>
              <td className={td}>{p.days}{p.free_days ? ` (${p.free_days} free)` : ""}</td><td className={td}>₹{p.amount.toLocaleString("en-IN")}</td>
              <td className={`${td} text-[12px]`}>{p.impressions} seen · {p.clicks} clicks</td>
              <td className={td}><Badge tone={p.status === "active" ? "ok" : p.status === "pending_payment" ? "gold" : "muted"}>{p.status.replace("_", " ")}</Badge></td>
            </tr>
          ))}
          {!promos.length && <tr><td colSpan={7} className="p-8 text-center text-[13px] text-muted">No campaigns yet.</td></tr>}
        </Table></div>
        <p className="flex items-center gap-1.5 p-3 text-[12px] text-muted"><Sparkles className="size-3.5" /> Offline payments: mark the payment paid in Support → Payments and the campaign goes live.</p>
      </Panel>
    </div>
  );
}
