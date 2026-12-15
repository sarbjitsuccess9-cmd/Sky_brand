import Link from "next/link";
import { Eye, IndianRupee, Megaphone, MousePointerClick, Plus, Wallet } from "lucide-react";
import { query } from "@/lib/db";
import { flag } from "@/features/admin/flags";
import { AreaBarChart } from "@/features/admin/components/Charts";
import { LinkTabs } from "@/features/admin/components/AdminUI";
import { AD_VIDEOS } from "@/features/seller/ads/queries";
import { myProducts } from "@/features/visibility/promo";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ensureAdvertiser, listLedger, receiptNumber, walletSummary } from "../core";
import { campaignsOf, getCampaign, listRefunds, listSlots, listTopups, series } from "../queries";
import { getAdSettings } from "../settings";
import { ctr, MODEL_LABEL, STATUS_LABEL, type CampaignRow } from "../types";
import { CampaignForm } from "./CampaignForm";
import { skinClass, type Skin } from "./skin";
import { BillingForm, CampaignActions, RefundForm, TopupBox } from "./PortalForms";
import { saveMyCampaignAction } from "../portal-actions";

const inr = (n: number) => `₹${Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const STATUS_TONE: Record<string, string> = {
  draft: "bg-mist text-muted", pending: "bg-warn/10 text-warn", approved: "bg-ok/10 text-ok", paused: "bg-warn/10 text-warn", rejected: "bg-sale/10 text-sale", ended: "bg-mist text-faint",
};
export const StatusChip = ({ s, live }: { s: string; live?: boolean }) => (
  <span className={cn("inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold", STATUS_TONE[s])}>{s === "approved" ? (live ? "Live" : "Scheduled") : STATUS_LABEL[s as keyof typeof STATUS_LABEL] ?? s}</span>
);
export const isLive = (c: Pick<CampaignRow, "status" | "start_date" | "end_date">) => c.status === "approved" && String(c.start_date).slice(0, 10) <= new Date().toLocaleDateString("en-CA") && (!c.end_date || String(c.end_date).slice(0, 10) >= new Date().toLocaleDateString("en-CA"));

function Sec({ skin, title, sub, action, children }: { skin: Skin; title: React.ReactNode; sub?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode }) {
  const k = skinClass(skin);
  return (
    <section className={cn("min-w-0", k.card)}>
      <header className="flex flex-wrap items-start justify-between gap-3 px-5 pt-4">
        <div className="min-w-0">
          <h2 className={cn("text-[15px] font-extrabold tracking-tight", k.strong)}>{title}</h2>
          {sub && <p className={cn("mt-0.5 text-[12.5px]", k.muted)}>{sub}</p>}
        </div>
        {action}
      </header>
      <div className="p-5 pt-3">{children}</div>
    </section>
  );
}
function Tile({ skin, label, value, hint, icon }: { skin: Skin; label: string; value: React.ReactNode; hint?: React.ReactNode; icon: React.ReactNode }) {
  const k = skinClass(skin);
  return (
    <div className={cn("p-4", k.card)}>
      <div className="flex items-start justify-between gap-2">
        <p className={cn("text-[11.5px] font-bold uppercase tracking-wider", k.muted)}>{label}</p>
        <span className="text-brand">{icon}</span>
      </div>
      <p className={cn("mt-1.5 text-[24px] font-extrabold tabular-nums leading-none", k.strong)}>{value}</p>
      {hint && <p className={cn("mt-1.5 text-[12px]", k.muted)}>{hint}</p>}
    </div>
  );
}

/**
 * The advertiser's own Sky Ads screen. Mounted by /engine/ads and /seller/ads/sky:
 *   <AdsPortal owner={{role, id}} skin="engine" base="/engine/ads" sp={await searchParams} />
 * Tabs: overview · campaigns · new / edit · wallet. Everything is scoped to the signed-in member's own advertiser account.
 */
export async function AdsPortal({ owner, skin, base, sp }: { owner: { role: "entrepreneur" | "vendor" | "retailer"; id: number }; skin: Skin; base: string; sp: Record<string, string | undefined> }) {
  const k = skinClass(skin);
  const [adv, selfServe, killed] = await Promise.all([ensureAdvertiser(owner), flag("ads_self_serve", true), flag("advertising", true)]);
  const tab = ["overview", "campaigns", "new", "edit", "wallet"].includes(sp.tab ?? "") ? (sp.tab as string) : "overview";
  const tabs = [
    { key: "overview", label: "Overview" },
    { key: "campaigns", label: "My ads" },
    { key: "new", label: "New ad" },
    { key: "wallet", label: "Wallet & receipts" },
  ];
  return (
    <div className="space-y-5">
      {!killed && <p className="rounded-xl border border-warn/30 bg-warn/10 p-3 text-[13px] font-medium text-warn">Advertising is switched off on Sky Brand for now — nothing is shown or charged. Your ads and wallet are safe.</p>}
      {adv.status !== "active" && <p className="rounded-xl border border-sale/30 bg-sale/10 p-3 text-[13px] font-medium text-sale">Your advertiser account is on hold. Please contact support.</p>}
      <LinkTabs active={tab === "edit" ? "new" : tab} items={tabs.map((t) => ({ ...t, href: t.key === "overview" ? base : `${base}?tab=${t.key}` }))} />
      {tab === "overview" && <Overview adv={adv} skin={skin} base={base} />}
      {tab === "campaigns" && <Campaigns advId={adv.id} skin={skin} base={base} />}
      {(tab === "new" || tab === "edit") && (selfServe ? <Editor owner={owner} adv={adv} skin={skin} base={base} id={tab === "edit" ? Number(sp.id) : 0} /> : <Sec skin={skin} title="Self-serve ads are paused"><p className={cn("text-[13.5px]", k.muted)}>Please write to our support team and we’ll set your campaign up for you.</p></Sec>)}
      {tab === "wallet" && <WalletTab adv={adv} skin={skin} base={base} owner={owner} />}
    </div>
  );
}

type Adv = Awaited<ReturnType<typeof ensureAdvertiser>>;

async function Overview({ adv, skin, base }: { adv: Adv; skin: Skin; base: string }) {
  const k = skinClass(skin);
  const [camps, days] = await Promise.all([campaignsOf(adv.id), series({ advertiserId: adv.id }, 14)]);
  const imp = camps.reduce((a, c) => a + c.impressions, 0);
  const clk = camps.reduce((a, c) => a + c.clicks, 0);
  const spend = camps.reduce((a, c) => a + c.spend, 0);
  const live = camps.filter(isLive).length;
  const waiting = camps.filter((c) => c.status === "pending").length;
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Tile skin={skin} label="Wallet" value={inr(adv.balance)} hint={adv.balance < 200 ? <span className="font-semibold text-warn">Running low — top up</span> : "ready to spend"} icon={<Wallet className="size-5" />} />
        <Tile skin={skin} label="Live ads" value={live} hint={waiting ? `${waiting} in review` : `${camps.length} in total`} icon={<Megaphone className="size-5" />} />
        <Tile skin={skin} label="Views" value={imp.toLocaleString("en-IN")} hint="all time" icon={<Eye className="size-5" />} />
        <Tile skin={skin} label="Clicks" value={clk.toLocaleString("en-IN")} hint={`${ctr(imp, clk).toFixed(1)}% click rate`} icon={<MousePointerClick className="size-5" />} />
        <Tile skin={skin} label="Spent" value={inr(spend)} hint={clk ? `${inr(spend / clk)} per click` : "all time"} icon={<IndianRupee className="size-5" />} />
      </div>
      <Sec skin={skin} title="Last 14 days" sub="Money spent (line) and clicks (bars)">
        {days.some((d) => d.spend || d.clicks) ? <AreaBarChart points={days.map((d) => ({ label: d.day.slice(5), line: d.spend, bar: d.clicks }))} line bars lineLabel="Spent (₹)" barLabel="Clicks" formatLine={(v) => `₹${Math.round(v)}`} /> : <p className={cn("py-8 text-center text-[13.5px]", k.muted)}>Your numbers show up here as soon as an ad runs.</p>}
      </Sec>
      {camps.length === 0 && (
        <Sec skin={skin} title="Start with one small ad" sub="Pick a place, write one line, set a budget — pay only for views or clicks.">
          <Link href={`${base}?tab=new`} className="inline-flex h-10 items-center gap-2 rounded-full bg-brand px-5 text-[13px] font-bold text-white hover:bg-brand-600"><Plus className="size-4" aria-hidden /> Create your first ad</Link>
          {adv.balance <= 0 && <p className={cn("mt-3 text-[12.5px]", k.muted)}>You’ll add money to your ad wallet first — from ₹500, refundable.</p>}
        </Sec>
      )}
    </>
  );
}

async function Campaigns({ advId, skin, base }: { advId: number; skin: Skin; base: string }) {
  const k = skinClass(skin);
  const camps = await campaignsOf(advId);
  return (
    <Sec skin={skin} title="My ads" sub="Edit an approved ad and it goes back for a quick review." action={<Link href={`${base}?tab=new`} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-brand px-4 text-[13px] font-bold text-white hover:bg-brand-600"><Plus className="size-4" aria-hidden /> New ad</Link>}>
      {camps.length === 0 ? (
        <p className={cn("py-8 text-center text-[13.5px]", k.muted)}>No ads yet.</p>
      ) : (
        <div className="-mx-5 overflow-x-auto px-5">
          <table className="w-full min-w-[760px] text-[13px]">
            <thead><tr className={cn("border-b border-line text-left text-[11px] font-semibold uppercase tracking-wider", k.muted)}><th className="py-2 pr-3">Ad</th><th className="py-2 pr-3">Where</th><th className="py-2 pr-3">Status</th><th className="py-2 pr-3 text-right">Views</th><th className="py-2 pr-3 text-right">Clicks</th><th className="py-2 pr-3">Spent</th><th className="py-2" /></tr></thead>
            <tbody>
              {camps.map((c) => (
                <tr key={c.id} className="border-b border-line/60 align-top last:border-0">
                  <td className="py-3 pr-3">
                    <p className={cn("font-bold", k.strong)}>{c.name}</p>
                    <p className={cn("text-[12px]", k.muted)}>{c.headline}</p>
                    {c.status === "rejected" && c.reject_reason && <p className="mt-1 max-w-[260px] rounded-lg bg-sale/10 p-2 text-[12px] text-sale">{c.reject_reason}</p>}
                    {c.status === "paused" && c.pause_reason === "balance" && <p className="mt-1 text-[12px] text-warn">Paused — your wallet ran out. <Link href={`${base}?tab=wallet`} className="font-semibold underline">Top up</Link></p>}
                    {c.status === "paused" && (c.pause_reason === "staff" || c.pause_reason === "fraud") && <p className="mt-1 text-[12px] text-warn">Paused by our team — please contact support.</p>}
                  </td>
                  <td className={cn("py-3 pr-3", k.muted)}><span className="block">{c.slot_label}</span><span className="text-[11.5px]">{formatDate(c.start_date)}{c.end_date ? ` → ${formatDate(c.end_date)}` : ""}</span></td>
                  <td className="py-3 pr-3"><StatusChip s={c.status} live={isLive(c)} /></td>
                  <td className="py-3 pr-3 text-right tabular-nums">{c.impressions.toLocaleString("en-IN")}</td>
                  <td className="py-3 pr-3 text-right tabular-nums">{c.clicks.toLocaleString("en-IN")}<span className={cn("block text-[11px]", k.muted)}>{ctr(c.impressions, c.clicks).toFixed(1)}%</span></td>
                  <td className="py-3 pr-3 tabular-nums"><span className={cn("font-semibold", k.strong)}>{inr(c.spend)}</span><span className={cn("block text-[11.5px]", k.muted)}>of {inr(c.budget_total)} · {inr(c.rate)} {MODEL_LABEL[c.price_model]}</span></td>
                  <td className="py-3"><CampaignActions id={c.id} status={c.status} pauseReason={c.pause_reason} editHref={`${base}?tab=edit&id=${c.id}`} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Sec>
  );
}

async function Editor({ owner, adv, skin, base, id }: { owner: { role: string; id: number }; adv: Adv; skin: Skin; base: string; id: number }) {
  const existing = id ? await getCampaign(id) : null;
  if (id && (!existing || existing.advertiser_id !== adv.id)) return <Sec skin={skin} title="Not found"><p className="text-[13.5px]">That ad isn’t yours or no longer exists.</p></Sec>;
  if (existing && existing.status === "pending") return <Sec skin={skin} title="In review"><p className="text-[13.5px]">This ad is being reviewed. Take it back to a draft from “My ads” if you want to change it.</p></Sec>;
  const [slots, products, cats, s] = await Promise.all([
    listSlots(true),
    myProducts({ role: owner.role as "entrepreneur" | "vendor" | "retailer", id: owner.id }).catch(() => []),
    query<{ id: number; name: string }>("SELECT id, name FROM category_list WHERE status = 1 AND delete_flag = 0 AND eb_vendor_id IS NULL ORDER BY sort_order, name"),
    getAdSettings(),
  ]);
  return (
    <Sec skin={skin} title={existing ? `Edit “${existing.name}”` : "Create an ad"} sub="Pick where it shows, write one honest line, set a budget. Our team checks every ad before it goes live.">
      {adv.balance <= 0 && <p className="mb-4 rounded-xl border border-warn/30 bg-warn/10 p-3 text-[13px] text-warn">Your wallet is empty. You can save a draft now, but add money in <Link href={`${base}?tab=wallet`} className="font-bold underline">Wallet</Link> before you send it for review.</p>}
      <CampaignForm skin={skin} action={saveMyCampaignAction} slots={slots} videos={AD_VIDEOS} products={products.map((p) => ({ id: p.id, name: p.name }))} categories={cats} canPromoteBrand initial={existing} balance={adv.balance} minBudget={s.min_campaign_budget} minDaily={s.min_daily_budget} next={`${base}?tab=campaigns`} />
    </Sec>
  );
}

async function WalletTab({ adv, skin, base, owner }: { adv: Adv; skin: Skin; base: string; owner: { role: string; id: number } }) {
  const k = skinClass(skin);
  const [led, topups, refunds, sum, s] = await Promise.all([listLedger(adv.id, 40), listTopups({ advertiser: adv.id, limit: 30 }), listRefunds({ advertiser: adv.id, limit: 10 }), walletSummary(adv.id), getAdSettings()]);
  const pending = topups.filter((t) => t.status === "pending_payment").map((t) => ({ id: t.id, amount: t.amount }));
  const receipts = topups.filter((t) => t.status === "paid");
  const receiptBase = base.startsWith("/engine") ? "/engine/ads/receipt" : "/seller/ads/sky/receipt";
  void owner;
  return (
    <>
      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <Sec skin={skin} title="Ad wallet" sub="Pre-paid. Ads spend from it and stop by themselves when it’s empty.">
          <p className={cn("text-[34px] font-extrabold tabular-nums leading-none", k.strong)}>{inr(adv.balance)}</p>
          <dl className={cn("mt-3 space-y-1 text-[12.5px]", k.muted)}>
            <div className="flex justify-between"><dt>Added so far</dt><dd className="tabular-nums">{inr(sum.topups)}</dd></div>
            <div className="flex justify-between"><dt>Spent on ads</dt><dd className="tabular-nums">{inr(sum.spend)}</dd></div>
            <div className="flex justify-between"><dt>Refunded</dt><dd className="tabular-nums">{inr(sum.refunds)}</dd></div>
          </dl>
        </Sec>
        <Sec skin={skin} title="Add money" sub={`GST ${s.gst_percent}% is added at checkout and shown on your receipt.`}>
          <TopupBox skin={skin} min={s.min_topup} max={s.max_topup} gst={s.gst_percent} presets={[1000, 2500, 5000, 10000]} pending={pending} />
        </Sec>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Sec skin={skin} title="Receipts" sub="One tax receipt for every top-up.">
          {receipts.length === 0 ? <p className={cn("text-[13px]", k.muted)}>Receipts appear here after your first top-up.</p> : (
            <ul className="divide-y divide-line">
              {receipts.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-3 py-2.5 text-[13px]">
                  <span><b className={k.strong}>{t.receipt_no ?? receiptNumber(t.id, t.created_at)}</b><span className={cn("block text-[12px]", k.muted)}>{formatDate(t.paid_at ?? t.created_at)} · {inr(t.amount)} + GST</span></span>
                  <Link href={`${receiptBase}/${t.id}`} className="text-[12.5px] font-semibold text-brand hover:underline">View / print</Link>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4 border-t border-line pt-4"><BillingForm skin={skin} name={adv.name} gstin={adv.gstin} /></div>
        </Sec>
        <Sec skin={skin} title="Unused balance" sub="Changed your mind? Ask for what’s left back — we review within two working days.">
          {refunds.length > 0 && (
            <ul className="mb-3 space-y-1.5 text-[13px]">
              {refunds.map((r) => <li key={r.id} className={cn("flex justify-between gap-2", k.muted)}><span>{formatDate(r.requested_at)} · {inr(r.amount)}</span><b className={r.status === "rejected" ? "text-sale" : r.status === "paid" ? "text-ok" : "text-warn"}>{r.status === "requested" ? "waiting" : r.status}</b></li>)}
            </ul>
          )}
          {adv.balance >= 100 ? <RefundForm skin={skin} balance={adv.balance} /> : <p className={cn("text-[13px]", k.muted)}>You can ask for a refund once the wallet holds ₹100 or more.</p>}
        </Sec>
      </div>
      <Sec skin={skin} title="Statement" sub="Money in and out, newest first. Ad spend is one line per ad per day.">
        <div className="-mx-5 overflow-x-auto px-5">
          <table className="w-full min-w-[520px] text-[13px]">
            <thead><tr className={cn("border-b border-line text-left text-[11px] font-semibold uppercase tracking-wider", k.muted)}><th className="py-2 pr-3">When</th><th className="py-2 pr-3">What</th><th className="py-2 text-right">Amount</th></tr></thead>
            <tbody>
              {led.map((l) => (
                <tr key={l.id} className="border-b border-line/60 last:border-0">
                  <td className={cn("py-2 pr-3 whitespace-nowrap", k.muted)}>{formatDate(l.updated_at)}</td>
                  <td className={cn("py-2 pr-3", k.strong)}>{l.kind === "spend" ? `Ad spend (campaign #${l.ref_key.split(":")[0]}, ${l.ref_key.split(":")[1] ?? ""})` : l.note || l.kind}</td>
                  <td className={cn("py-2 text-right font-semibold tabular-nums", l.amount < 0 ? "text-sale" : "text-ok")}>{l.amount < 0 ? "−" : "+"}{inr(Math.abs(l.amount))}</td>
                </tr>
              ))}
              {led.length === 0 && <tr><td colSpan={3} className={cn("py-6 text-center", k.muted)}>Nothing yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </Sec>
    </>
  );
}
