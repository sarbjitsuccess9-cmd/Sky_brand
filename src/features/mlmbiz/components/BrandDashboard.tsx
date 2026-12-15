import Link from "next/link";
import { ExternalLink, Truck } from "lucide-react";
import { Badge, EmptyState } from "@/components/ui/Bits";
import { PageHeader, Panel, td, th } from "@/features/engine/shared/ui";
import { CallbackButton, LiveChatButton } from "@/features/support/components/SupportActions";
import { formatDate, formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";
import { placeMemberBrandAction } from "../actions";
import { describePlan } from "../engine/describe";
import { matrixWidth, structureOf } from "../engine/evaluate";
import { listB2BProducts, listMembers, listOrders, listProgramProducts, listWithdrawals, planOf, programStats, type Program } from "../queries";
import { CopyLink, OrderButtons, PauseButton, PriceAdd, RemoveProduct, WithdrawButtons } from "./BrandActions";
import { TeamTree } from "./TeamTree";

const TABS = [["overview", "Overview"], ["members", "Members & team"], ["orders", "Orders"], ["payouts", "Payouts"], ["products", "Repurchase products"], ["suppliers", "Suppliers"], ["plan", "Plan & help"]] as const;

export async function BrandDashboard({ program, uid, tab }: { program: Program; uid: number; tab: string }) {
  const plan = planOf(program)!;
  const [stats] = await Promise.all([programStats(program.id)]);
  const memberUrl = `/m/${program.slug}`;
  const t = TABS.some(([k]) => k === tab) ? tab : "overview";
  return (
    <>
      <PageHeader
        eyebrow="Grow · NICI engine"
        title={program.name}
        description={program.status === "paused" ? "Paused — members can sign in but can't join or order." : "Your network is live. Members, orders and payouts all land here."}
        actions={
          <>
            <Badge tone={program.status === "live" ? "ok" : "warn"}>{program.status}</Badge>
            <Link href={memberUrl} target="_blank" className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3.5 text-[12.5px] font-semibold hover:border-ink"><ExternalLink className="size-3.5" /> Member site</Link>
            <CopyLink text={memberUrl} label="Copy join link" />
          </>
        }
      />
      <nav className="no-scrollbar mb-5 flex gap-1.5 overflow-x-auto" aria-label="MLM sections">
        {TABS.map(([k, l]) => (
          <Link key={k} href={`/engine/mlm?tab=${k}`} className={cn("flex h-10 shrink-0 items-center rounded-full border px-4 text-[13.5px] font-semibold", t === k ? "border-ink bg-ink text-white" : "border-line bg-white hover:border-ink")}>
            {l}
            {k === "payouts" && stats.pending_wd > 0 && <span className="ml-1.5 rounded-full bg-sale px-1.5 text-[11px] text-white">{stats.pending_wd}</span>}
            {k === "members" && stats.waiting > 0 && <span className="ml-1.5 rounded-full bg-brand px-1.5 text-[11px] text-white">{stats.waiting}</span>}
          </Link>
        ))}
      </nav>

      {t === "overview" && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[["Members", stats.members], ["Waiting to be placed", stats.waiting], ["Paid sales", formatINR(stats.sales)], ["Commission paid out", formatINR(stats.paid_out)], ["Member wallets", formatINR(stats.wallet)], ["Orders", stats.orders], ["Payout vs sales", stats.sales > 0 ? `${Math.round((stats.paid_out / stats.sales) * 100)}%` : "—"], ["Withdrawals waiting", stats.pending_wd]].map(([l, v]) => (
              <div key={String(l)} className="rounded-2xl border border-line bg-white p-4"><p className="text-[12.5px] text-muted">{l}</p><p className="mt-1 font-display text-2xl font-bold">{v}</p></div>
            ))}
          </div>
          <Panel title="Your plan in plain words"><p className="text-[14px] leading-relaxed">{describePlan(plan)}</p></Panel>
          <Panel title="Share your network" description="Anyone who joins with your code lands directly under you.">
            <div className="flex flex-wrap items-center gap-3 text-[14px]">
              <code className="rounded-lg bg-mist px-3 py-2 font-mono text-[13px]">/m/{program.slug}</code>
              <CopyLink text={memberUrl} label="Copy link" />
              <PauseButton paused={program.status === "paused"} />
            </div>
          </Panel>
        </div>
      )}

      {t === "members" && <MembersTab program={program} />}
      {t === "orders" && <OrdersTab programId={program.id} />}
      {t === "payouts" && <PayoutsTab programId={program.id} cycle={plan.rules.cycle} />}
      {t === "products" && <ProductsTab program={program} uid={uid} />}
      {t === "suppliers" && <SuppliersTab programId={program.id} />}
      {t === "plan" && (
        <div className="space-y-5">
          <Panel title="Your plan" description="Locked while live so every member's income rules stay fair.">
            <p className="text-[14px] leading-relaxed">{describePlan(plan)}</p>
            <p className="mt-3 text-[13px] text-muted">Cycle: {plan.rules.cycle}. Our team closes caps, flush and pools on that schedule{program.features?.includes("auto_cycle") ? " (included in your plan)" : ""}.</p>
          </Panel>
          <Panel title="Your NICI support team" description="A dedicated desk for network-business owners: plan changes, compliance, payouts, member questions.">
            <div className="flex flex-wrap gap-2"><CallbackButton topic="mlm-business" context={`Programme ${program.id} ${program.name}`} label="Get a call" /><LiveChatButton topic="mlm-business" context={`Programme ${program.id} ${program.name}`} label="Chat with the NICI desk" /></div>
          </Panel>
        </div>
      )}
    </>
  );
}

async function MembersTab({ program }: { program: Program }) {
  const plan = planOf(program)!;
  const members = await listMembers(program.id);
  const root = members.find((m) => m.is_root);
  if (!root) return <EmptyState title="No team yet" body="Share your join link — your first members appear here." />;
  const view = members.map((m) => ({ id: m.id, name: m.is_root ? "You (brand)" : m.name, parentId: m.parent_id, side: m.side, status: m.status, sub: m.is_root ? "Top of the tree" : `${m.status === "waiting" ? "Waiting" : `PV ${Number(m.pv_cycle).toLocaleString("en-IN")}`}${m.city ? ` · ${m.city}` : ""}` }));
  return (
    <div className="space-y-5">
      <TeamTree nodes={view} rootId={root.id} structure={structureOf(plan)} width={matrixWidth(plan)} placeableIds={members.filter((m) => m.status === "waiting").map((m) => m.id)} allowedParentIds="all" place={placeMemberBrandAction} />
      <Panel title={`Everyone (${members.length - 1})`} bodyClass="p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-[13.5px]">
            <thead><tr><th className={th}>Member</th><th className={th}>Code</th><th className={th}>Status</th><th className={th}>Left / right</th><th className={th}>Carry</th><th className={th}>Earned</th><th className={th}>Wallet</th><th className={th}>Joined</th></tr></thead>
            <tbody>
              {members.filter((m) => !m.is_root).map((m) => (
                <tr key={m.id} className="border-t border-line">
                  <td className={td}><b>{m.name}</b><span className="block text-[12px] text-muted">{m.email}{m.mobile ? ` · ${m.mobile}` : ""}</span></td>
                  <td className={cn(td, "font-mono text-[12.5px]")}>{m.code}</td>
                  <td className={td}><Badge tone={m.status === "active" ? "ok" : "warn"}>{m.status}</Badge></td>
                  <td className={td}>{Number(m.left_total).toLocaleString("en-IN")} / {Number(m.right_total).toLocaleString("en-IN")}</td>
                  <td className={td}>{Number(m.left_carry)} / {Number(m.right_carry)}</td>
                  <td className={td}>{formatINR(m.total_earned)}</td>
                  <td className={td}>{formatINR(m.balance)}</td>
                  <td className={td}>{formatDate(m.joined_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

async function OrdersTab({ programId }: { programId: number }) {
  const orders = await listOrders(programId);
  if (!orders.length) return <EmptyState title="No member orders yet" body="When members order from your list, the order lands here with its payment and shipping steps." />;
  return (
    <Panel bodyClass="p-0">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] text-left text-[13.5px]">
          <thead><tr><th className={th}>Order</th><th className={th}>Member</th><th className={th}>Items</th><th className={th}>Total</th><th className={th}>PV</th><th className={th}>Payment</th><th className={th}>Commission</th><th className={th}>Action</th></tr></thead>
          <tbody>
            {orders.map((o) => {
              const items = (JSON.parse(o.items || "[]") as { name: string; qty: number; source: string }[]);
              return (
                <tr key={o.id} className="border-t border-line align-top">
                  <td className={td}><b>{o.code}</b><span className="block text-[12px] text-muted">{formatDate(o.created_at)}</span></td>
                  <td className={td}>{o.member_name}</td>
                  <td className={td}>{items.map((i) => `${i.name} ×${i.qty}`).join(", ")}{items.some((i) => i.source === "b2b") && <Badge tone="brand" className="ml-1.5">B2B stock</Badge>}{o.ship_to && <span className="block text-[12px] text-muted">{o.ship_to}</span>}</td>
                  <td className={td}>{formatINR(o.amount)}</td>
                  <td className={td}>{Number(o.pv).toLocaleString("en-IN")}</td>
                  <td className={td}><Badge tone={o.payment_status === "paid" ? "ok" : "warn"}>{o.payment_status}</Badge><span className="block text-[12px] capitalize text-muted">{o.payment_method} · {o.status}</span></td>
                  <td className={td}>{o.commission_run_at ? formatINR(o.commission_total) : o.payment_status === "paid" ? <span className="text-[12px] text-muted">Waiting for placement</span> : "—"}</td>
                  <td className={td}><OrderButtons id={o.id} paid={o.payment_status === "paid"} status={o.status} cancelled={o.status === "cancelled"} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

async function PayoutsTab({ programId, cycle }: { programId: number; cycle: string }) {
  const w = await listWithdrawals(programId);
  return (
    <div className="space-y-5">
      <Panel title="Withdrawal requests" description="Members ask to cash out their wallet. Approve, pay them (UPI / bank) and add the reference. Rejecting returns the money to their wallet.">
        {!w.length ? <p className="text-[14px] text-muted">No requests yet.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-[13.5px]">
              <thead><tr><th className={th}>Member</th><th className={th}>Amount</th><th className={th}>Pay to</th><th className={th}>Status</th><th className={th}>Action</th></tr></thead>
              <tbody>
                {w.map((x) => (
                  <tr key={x.id} className="border-t border-line align-top">
                    <td className={td}><b>{x.member_name}</b><span className="block text-[12px] text-muted">{formatDate(x.requested_at)}</span></td>
                    <td className={td}><b>{formatINR(x.amount)}</b></td>
                    <td className={td}>{x.bank_snapshot || "—"}</td>
                    <td className={td}><Badge tone={x.status === "paid" ? "ok" : x.status === "rejected" ? "sale" : "warn"}>{x.status}</Badge>{x.reference && <span className="block text-[12px] text-muted">{x.reference}</span>}</td>
                    <td className={td}><WithdrawButtons id={x.id} status={x.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      <Panel title="Closing the cycle" description={`Your cycle is ${cycle}. Caps, flush-out, global pools and rank updates run when the cycle closes.`}>
        <p className="text-[14px] text-muted">Our team runs the close for you on the Sky platform (or on request). Commissions on orders are credited instantly as orders are paid — only pools, flush and rank changes wait for the close.</p>
      </Panel>
    </div>
  );
}

async function ProductsTab({ program, uid }: { program: Program; uid: number }) {
  const [mine, b2b] = await Promise.all([listProgramProducts(program.id, true), listB2BProducts(uid, program.id)]);
  return (
    <div className="space-y-5">
      <Panel title="Your repurchase list" description="What members can buy from you. Prices are what members pay you; PV is what the plan counts.">
        {!mine.length ? <p className="text-[14px] text-muted">Nothing here yet — add your own products or B2B stock below.</p> : (
          <ul className="divide-y divide-line">
            {mine.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-3 py-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {p.image_path ? <img src={p.image_path} alt="" className="size-12 rounded-lg object-cover" /> : <span className="size-12 rounded-lg bg-mist" />}
                <span className="min-w-0 flex-1"><b className="block truncate text-[14px]">{p.name}</b><span className="text-[12.5px] text-muted">{formatINR(p.sell_price)} · {Number(p.pv)} PV · {p.source === "b2b" ? `B2B stock from ${p.seller}, MOQ ${p.moq}` : "Your product"}</span></span>
                <RemoveProduct id={p.id} />
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel title="B2B products from Sky sellers" description="Stock you can buy in bulk (minimum order quantities apply) and resell to your network.">
        {!b2b.length ? <p className="text-[14px] text-muted">No B2B products are listed right now.</p> : (
          <ul className="divide-y divide-line">
            {b2b.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-3 py-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {p.image_path ? <img src={p.image_path} alt="" className="size-12 rounded-lg object-cover" /> : <span className="size-12 rounded-lg bg-mist" />}
                <span className="min-w-0 flex-1"><b className="block truncate text-[14px]">{p.name}</b><span className="text-[12.5px] text-muted">{p.seller} · wholesale {formatINR(p.price)} · MOQ {p.moq}</span></span>
                {p.added ? <Badge tone="ok">In your list</Badge> : <PriceAdd productId={p.id} price={Math.round(Number(p.price) * 1.25)} />}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

async function SuppliersTab({ programId }: { programId: number }) {
  const prods = await listProgramProducts(programId, true);
  const sellers = [...new Set(prods.filter((p) => p.source === "b2b").map((p) => p.seller))];
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Panel title="Your suppliers & purchase orders" description="Everyone who makes or ships for you.">
        <Link href="/engine/suppliers" className="inline-flex h-11 items-center gap-2 rounded-full bg-brand px-5 text-[14px] font-semibold text-white"><Truck className="size-4" /> Open suppliers</Link>
      </Panel>
      <Panel title="Supply & stock" description="Plan stock for member orders.">
        <Link href="/engine/supply" className="inline-flex h-11 items-center gap-2 rounded-full border border-line px-5 text-[14px] font-semibold hover:border-ink">Open supply</Link>
      </Panel>
      <Panel title="Sellers behind your B2B stock" className="sm:col-span-2">
        {sellers.length ? <p className="text-[14px]">{sellers.join(" · ")}</p> : <p className="text-[14px] text-muted">Add B2B products in the Repurchase products tab and their sellers show up here.</p>}
      </Panel>
    </div>
  );
}
