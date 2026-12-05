import Link from "next/link";
import { Badge } from "@/components/ui/Bits";
import { CopyLink } from "@/features/mlmbiz/components/BrandActions";
import { OrderForm, WithdrawForms } from "@/features/mlmbiz/components/MemberForms";
import { serverT } from "@/features/mlmbiz/i18n/server";
import { TeamTree } from "@/features/mlmbiz/components/TeamTree";
import { describePlan } from "@/features/mlmbiz/engine/describe";
import { matrixWidth, structureOf } from "@/features/mlmbiz/engine/evaluate";
import { getProgramBySlug, listOrders, listProgramProducts, listWithdrawals, memberLedger, planOf } from "@/features/mlmbiz/queries";
import { placeAction } from "@/features/mlmbiz/member/actions";
import { requireMember } from "@/features/mlmbiz/member/session";
import { query, one } from "@/lib/db";
import { formatDate, formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata = { title: "My panel" };
const TABS = [["overview", "Overview"], ["team", "My team"], ["shop", "Repurchase"], ["orders", "Orders"], ["wallet", "Wallet"]] as const;

export default async function MemberPanel({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { slug } = await params;
  const { tab: t0 } = await searchParams;
  const { t: tt } = await serverT();
  const program = (await getProgramBySlug(slug))!;
  const me = await requireMember(slug, program.id);
  const plan = planOf(program)!;
  const tab = TABS.some(([k]) => k === t0) ? t0! : "overview";
  const [wallet, vol] = await Promise.all([
    one<{ balance: number; total_earned: number; withdrawn: number }>("SELECT balance, total_earned, withdrawn FROM mlmbiz_wallets WHERE member_id = ?", [me.id]),
    one<{ left_total: number; right_total: number; mid_total: number; left_carry: number; right_carry: number; mid_carry: number; matched_total: number }>("SELECT * FROM mlmbiz_volume WHERE member_id = ?", [me.id]),
  ]);
  const balance = Number(wallet?.balance ?? 0);
  const active = Number(me.pv_cycle) >= plan.rules.activePV;
  const st = structureOf(plan);
  const link = `/m/${slug}?ref=${me.code}`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow text-brand">Member panel</p>
          <h1 className="font-display text-3xl font-bold tracking-tight">Hi {me.name.split(" ")[0]}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2"><Badge tone={me.status === "active" ? "ok" : "warn"}>{me.status === "waiting" ? "Waiting to be placed" : "In the team"}</Badge><CopyLink text={link} label={`Share my link · ${me.code}`} /></div>
      </div>
      <nav className="no-scrollbar flex gap-1.5 overflow-x-auto">
        {TABS.map(([k]) => <Link key={k} href={`/m/${slug}/panel?tab=${k}`} className={cn("flex h-11 shrink-0 items-center rounded-full border px-4 text-[14px] font-semibold", tab === k ? "border-ink bg-ink text-white" : "border-line bg-white")}>{tt(`m.tab.${k}`)}</Link>)}
      </nav>

      {tab === "overview" && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[["Wallet balance", formatINR(balance)], ["Total earned", formatINR(wallet?.total_earned ?? 0)], ["My PV this cycle", Number(me.pv_cycle).toLocaleString("en-IN")], ["Status this cycle", active ? "Active" : `Needs ${Math.max(0, plan.rules.activePV - Number(me.pv_cycle))} PV`]].map(([l, v]) => (
              <div key={l} className="rounded-2xl border border-line bg-white p-4"><p className="text-[12.5px] text-muted">{l}</p><p className="mt-1 font-display text-2xl font-bold">{v}</p></div>
            ))}
          </div>
          {(st === "binary" || st === "trinary") && (
            <div className="rounded-2xl border border-line bg-white p-4">
              <p className="eyebrow mb-2 text-muted">Your legs</p>
              <div className={cn("grid gap-3 text-[14px]", st === "binary" ? "grid-cols-2" : "grid-cols-3")}>
                {([["Left", vol?.left_total, vol?.left_carry], ...(st === "trinary" ? [["Middle", vol?.mid_total, vol?.mid_carry]] : []), ["Right", vol?.right_total, vol?.right_carry]] as [string, number, number][]).map(([l, t, c]) => (
                  <div key={l} className="rounded-xl bg-mist p-3"><p className="text-[12.5px] text-muted">{l} volume</p><b className="font-display text-xl">{Number(t ?? 0).toLocaleString("en-IN")}</b><p className="text-[12.5px] text-muted">carry {Number(c ?? 0).toLocaleString("en-IN")}</p></div>
                ))}
              </div>
              <p className="mt-2 text-[12.5px] text-muted">Matched so far: {Number(vol?.matched_total ?? 0).toLocaleString("en-IN")} PV</p>
            </div>
          )}
          <div className="rounded-2xl border border-line bg-white p-4"><p className="eyebrow mb-2 text-muted">How the plan pays</p><p className="text-[14px] leading-relaxed">{describePlan(plan)}</p></div>
        </>
      )}

      {tab === "team" && <TeamTab slug={slug} programId={program.id} meId={me.id} st={st} width={matrixWidth(plan)} place={placeAction.bind(null, slug)} />}

      {tab === "shop" && (
        <>
          <p className="text-[14px] text-muted">Repeat orders keep you active and count toward your team&apos;s volume.</p>
          {(await listProgramProducts(program.id, true)).length === 0 ? <p className="rounded-2xl border border-dashed border-line p-6 text-[14px] text-muted">{program.name} hasn&apos;t listed products yet.</p> : (
            <OrderForm slug={slug} balance={balance} items={(await listProgramProducts(program.id, true)).map((p) => ({ id: p.id, name: p.name, image: p.image_path, price: Number(p.sell_price), pv: Number(p.pv), moq: p.moq, source: p.source }))} />
          )}
        </>
      )}

      {tab === "orders" && <MyOrders programId={program.id} memberId={me.id} />}

      {tab === "wallet" && (
        <>
          <WithdrawForms slug={slug} bank={me.bank_snapshot} balance={balance} min={Number(program.min_withdraw)} />
          <Ledger memberId={me.id} programId={program.id} />
        </>
      )}
    </div>
  );
}

async function TeamTab({ slug, programId, meId, st, width, place }: { slug: string; programId: number; meId: number; st: string; width: number; place: (m: number, p: number, s: "L" | "M" | "R" | null) => Promise<{ ok?: boolean; error?: string }> }) {
  void slug;
  const [down, waiting] = await Promise.all([
    query<{ id: number; name: string; parent_id: number | null; side: "L" | "M" | "R" | null; status: string; city: string | null; pv_cycle: number }>("SELECT m.id, m.name, m.parent_id, m.side, m.status, m.city, m.pv_cycle FROM mlmbiz_members m JOIN mlmbiz_closure c ON c.descendant_id = m.id WHERE c.ancestor_id = ? AND m.program_id = ?", [meId, programId]),
    query<{ id: number; name: string; parent_id: number | null; side: "L" | "M" | "R" | null; status: string; city: string | null; pv_cycle: number }>("SELECT id, name, parent_id, side, status, city, pv_cycle FROM mlmbiz_members WHERE program_id = ? AND sponsor_id = ? AND status = 'waiting'", [programId, meId]),
  ]);
  const nodes = [...down, ...waiting].map((m) => ({ id: m.id, name: m.id === meId ? "You" : m.name, parentId: m.id === meId ? null : m.parent_id, side: m.side, status: m.status, sub: m.status === "waiting" ? "Waiting for you" : `PV ${Number(m.pv_cycle).toLocaleString("en-IN")}${m.city ? ` · ${m.city}` : ""}` }));
  return (
    <>
      <p className="text-[14px] text-muted">{waiting.length ? "People you recruited are waiting. Drag each one into a free slot in your team." : `${down.length - 1} people in your team. Share your link to grow it.`}</p>
      <TeamTree nodes={nodes} rootId={meId} structure={st} width={width} placeableIds={waiting.map((w) => w.id)} allowedParentIds={down.map((d) => d.id)} place={place} />
    </>
  );
}

async function MyOrders({ programId, memberId }: { programId: number; memberId: number }) {
  const [orders, w] = await Promise.all([listOrders(programId, memberId, 50), listWithdrawals(programId, memberId)]);
  return (
    <div className="space-y-5">
      {!orders.length ? <p className="rounded-2xl border border-dashed border-line p-6 text-[14px] text-muted">No orders yet.</p> : (
        <ul className="divide-y divide-line rounded-2xl border border-line bg-white">
          {orders.map((o) => (
            <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 p-3.5 text-[14px]">
              <span><b>{o.code}</b><span className="block text-[12.5px] text-muted">{formatDate(o.created_at)} · {(JSON.parse(o.items) as { name: string; qty: number }[]).map((i) => `${i.name} ×${i.qty}`).join(", ")}</span></span>
              <span className="text-right"><b>{formatINR(o.amount)}</b><span className="block text-[12.5px] capitalize text-muted">{o.payment_status} · {o.status}</span></span>
            </li>
          ))}
        </ul>
      )}
      {w.length > 0 && <p className="text-[13px] text-muted">{w.length} withdrawal request(s) — see the Wallet tab.</p>}
    </div>
  );
}

async function Ledger({ memberId, programId }: { memberId: number; programId: number }) {
  const [rows, w] = await Promise.all([memberLedger(memberId, 40), listWithdrawals(programId, memberId)]);
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <div className="rounded-2xl border border-line bg-white p-4">
        <h3 className="mb-2 font-display text-[16px] font-bold">Recent earnings & spends</h3>
        {!rows.length ? <p className="text-[14px] text-muted">Nothing yet.</p> : <ul className="divide-y divide-line">{rows.map((r) => <li key={r.id} className="flex justify-between gap-3 py-2 text-[13.5px]"><span><span className="block">{r.note ?? r.kind}</span><span className="text-[12px] text-muted">{formatDate(r.created_at)}</span></span><b className={Number(r.amount) < 0 ? "text-sale" : "text-ok"}>{formatINR(r.amount)}</b></li>)}</ul>}
      </div>
      <div className="rounded-2xl border border-line bg-white p-4">
        <h3 className="mb-2 font-display text-[16px] font-bold">Withdrawals</h3>
        {!w.length ? <p className="text-[14px] text-muted">None yet.</p> : <ul className="divide-y divide-line">{w.map((x) => <li key={x.id} className="flex justify-between py-2 text-[13.5px]"><span>{formatDate(x.requested_at)}</span><span><b>{formatINR(x.amount)}</b> <Badge tone={x.status === "paid" ? "ok" : x.status === "rejected" ? "sale" : "warn"}>{x.status}</Badge></span></li>)}</ul>}
      </div>
    </div>
  );
}
