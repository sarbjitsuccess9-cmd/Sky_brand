import Link from "next/link";
import { Network } from "lucide-react";
import { ActionForm, SubmitButton } from "@/features/admin/components/ActionForm";
import { PageHeader, Panel, StatCard, Table, td, th } from "@/features/admin/components/AdminUI";
import { Badge } from "@/components/ui/Bits";
import { formatDate, formatINR } from "@/lib/format";
import { statusLabel } from "@/features/orders/status";
import { query } from "@/lib/db";
import { adminMlmOrders, adminNetworkStats, adminPendingProducts, adminWithdrawals, findMemberByCode, getMemberSummary, getTree, myLedger, type TreeNode } from "@/features/mlm/queries";
import { adjustWalletAction, confirmMlmOrderAction, reviewMlmProductAction, saveProductPayoutAction, savePlanAction, settleWithdrawalAction, updateServiceStepAction } from "@/features/mlm/adminActions";
import { loadPlan } from "@/features/mlm/plan";

export const metadata = { title: "MLM network" };

const input = "h-8 rounded-lg border border-line bg-white px-2 text-[12px] outline-none focus:border-brand";

export default async function AdminMlmPage({ searchParams }: { searchParams: Promise<{ member?: string }> }) {
  const { member } = await searchParams;
  const [plan, stats, withdrawals, products, orders, services] = await Promise.all([
    loadPlan(),
    adminNetworkStats(),
    adminWithdrawals(),
    adminPendingProducts(),
    adminMlmOrders(),
    query<{ id: number; order_id: number; code: string; item_name: string; step: string; status: string; note: string | null }>(
      `SELECT t.id, t.order_id, o.code, t.item_name, t.step, t.status, t.note FROM mlm_service_tracking t JOIN order_list o ON o.id = t.order_id
       WHERE t.status IN ('pending','in_progress') ORDER BY t.created_at LIMIT 100`,
    ),
  ]);
  const found = member ? await findMemberByCode(member) : null;
  const [summary, ledger, tree] = found ? await Promise.all([getMemberSummary(found.id), myLedger(found.id, 40), getTree(found.id, 2)]) : [null, [], null];

  return (
    <div className="space-y-6">
      <PageHeader title="MLM network" description="Withdrawals, MLM products from sellers, MLM orders (commission runs when an order is paid or confirmed), service progress and member lookup." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Members placed" value={stats?.members ?? 0} icon={<Network className="size-5" />} />
        <StatCard label="Matched (all time)" value={formatINR(Number(stats?.matched ?? 0))} tone="ok" />
        <StatCard label="Withdrawals waiting" value={stats?.pending ?? 0} hint={formatINR(Number(stats?.pending_amount ?? 0))} tone="warn" />
        <StatCard label="Paid out" value={formatINR(Number(stats?.paid_out ?? 0))} tone="dark" />
      </div>

      <div className="flex flex-wrap gap-2 text-[13px] font-semibold">
        <Link href="/admin/mlm/catalog" className="rounded-full bg-ink px-4 py-2 text-white">Services · franchise · inventory · requests</Link>
        <Link href="/admin/mlm/coupons" className="rounded-full bg-ink px-4 py-2 text-white">Coupons</Link>
      </div>

      <Panel title="Plan rules (shown to every member on /network)">
        <ActionForm action={savePlanAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-[12px] font-semibold text-muted">Plan name<input name="label" defaultValue={plan.label} className={`${input} mt-1 h-10 w-full`} /></label>
          <label className="text-[12px] font-semibold text-muted">Plan type
            <select name="plan_type" defaultValue={plan.plan_type} className={`${input} mt-1 h-10 w-full`}>
              <option value="binary">Binary — money legs</option>
              <option value="unilevel" disabled>Unilevel (reserved)</option>
              <option value="matrix" disabled>Matrix (reserved)</option>
              <option value="hybrid" disabled>Hybrid (reserved)</option>
            </select>
          </label>
          <label className="text-[12px] font-semibold text-muted">First pair ratio (1:N)<input name="first_pair_ratio" defaultValue={plan.first_pair_ratio} className={`${input} mt-1 h-10 w-full`} /></label>
          <label className="text-[12px] font-semibold text-muted">First pair pays on the money of its
            <select name="pay_on" defaultValue={plan.pay_on} className={`${input} mt-1 h-10 w-full`}><option value="small">small leg (the 1 of 1:2)</option><option value="large">large leg (the 2 of 1:2)</option></select>
          </label>
          <label className="text-[12px] font-semibold text-muted">Spill starts after N directs<input name="spill_after_directs" type="number" min={0} defaultValue={plan.spill_after_directs} className={`${input} mt-1 h-10 w-full`} /></label>
          <label className="text-[12px] font-semibold text-muted">Daily income cap ₹ (empty = unlimited)<input name="daily_cap" type="number" min={1} defaultValue={plan.daily_cap ?? ""} className={`${input} mt-1 h-10 w-full`} /></label>
          <label className="text-[12px] font-semibold text-muted">Over the cap
            <select name="cap_rule" defaultValue={plan.cap_rule} className={`${input} mt-1 h-10 w-full`}><option value="carry">Carry to the next day</option><option value="flush">Flush (lose it)</option></select>
          </label>
          <label className="text-[12px] font-semibold text-muted">Placement
            <select name="placement" defaultValue={plan.placement} className={`${input} mt-1 h-10 w-full`}><option value="auto">Automatic (outermost seat)</option><option value="manual">Manual (sponsor drags directs in)</option></select>
          </label>
          <div className="flex flex-col justify-end gap-1.5 text-[13px]">
            <label className="flex items-center gap-2"><input type="checkbox" name="direct_eligible" defaultChecked={plan.direct_eligible} className="size-4 accent-brand" /> Direct income paid</label>
            <label className="flex items-center gap-2"><input type="checkbox" name="spill_eligible" defaultChecked={plan.spill_eligible} className="size-4 accent-brand" /> Spill income paid</label>
            <label className="flex items-center gap-2"><input type="checkbox" name="personal_counts" defaultChecked={plan.personal_counts} className="size-4 accent-brand" /> “Buy for myself” counts for the team</label>
          </div>
          <label className="flex items-center gap-2 pt-5 text-[13px]"><input type="checkbox" name="leader_coupons" defaultChecked={plan.leader_coupons} className="size-4 accent-brand" /> Leaders may create team coupons</label>
          <label className="text-[12px] font-semibold text-muted">Leader coupon max %<input name="leader_coupon_max_percent" type="number" min={0} max={100} step="0.5" defaultValue={plan.leader_coupon_max_percent} className={`${input} mt-1 h-10 w-full`} /></label>
          <label className="text-[12px] font-semibold text-muted">Leader: active coupons at once<input name="leader_coupon_max_active" type="number" min={0} defaultValue={plan.leader_coupon_max_active} className={`${input} mt-1 h-10 w-full`} /></label>
          <label className="text-[12px] font-semibold text-muted">Team size to be a leader<input name="leader_min_team" type="number" min={0} defaultValue={plan.leader_min_team} className={`${input} mt-1 h-10 w-full`} /></label>
          <div className="sm:col-span-2 lg:col-span-4"><SubmitButton size="sm" variant="dark">Save plan rules</SubmitButton></div>
        </ActionForm>
      </Panel>

      <Panel title="Withdrawals">
        <Table head={<><th className={th}>Member</th><th className={th}>Amount</th><th className={th}>Pay to</th><th className={th}>Status</th><th className={`${th} text-right`}>Action</th></>}>
          {withdrawals.length === 0 && <tr><td colSpan={5} className={`${td} py-8 text-center text-muted`}>No withdrawal requests.</td></tr>}
          {withdrawals.map((w) => {
            let bank: Record<string, string | null> = {};
            try { bank = JSON.parse(w.bank_snapshot ?? "{}"); } catch {}
            const open = w.status === "requested" || w.status === "approved";
            return (
              <tr key={w.id}>
                <td className={td}><p className="font-semibold">{w.name}</p><p className="font-mono text-[11px] text-muted">{w.code} · #{w.id} · {formatDate(w.requested_at)}</p></td>
                <td className={`${td} font-semibold tabular-nums`}>{formatINR(w.amount)}</td>
                <td className={`${td} text-[12px]`}>{bank.upi ? <>UPI {bank.upi}<br /></> : null}{bank.account ? `${bank.bank ?? ""} ${bank.account} ${bank.ifsc ?? ""}` : null}</td>
                <td className={td}><Badge tone={w.status === "paid" ? "ok" : w.status === "rejected" ? "sale" : "warn"}>{w.status}</Badge>{w.reference && <p className="mt-1 font-mono text-[10px] text-faint">{w.reference}</p>}</td>
                <td className={`${td} text-right`}>
                  {open && (
                    <ActionForm action={settleWithdrawalAction} className="flex justify-end gap-1.5">
                      <input type="hidden" name="id" value={w.id} />
                      <input name="reference" placeholder="UTR (to mark paid)" className={`${input} w-32`} />
                      <input name="note" placeholder="Note (to reject)" className={`${input} w-28`} />
                      {w.status === "requested" && <SubmitButton size="xs" variant="outline" name="status" value="approved">Approve</SubmitButton>}
                      <SubmitButton size="xs" variant="ok" name="status" value="paid">Paid</SubmitButton>
                      <SubmitButton size="xs" variant="danger" name="status" value="rejected">Reject</SubmitButton>
                    </ActionForm>
                  )}
                </td>
              </tr>
            );
          })}
        </Table>
      </Panel>

      <Panel title="MLM orders">
        <Table head={<><th className={th}>Order</th><th className={th}>Member</th><th className={th}>Total</th><th className={th}>Status</th><th className={th}>Commission</th><th className={`${th} text-right`}>Action</th></>}>
          {orders.length === 0 && <tr><td colSpan={6} className={`${td} py-8 text-center text-muted`}>No MLM orders yet.</td></tr>}
          {orders.map((o) => (
            <tr key={o.id}>
              <td className={td}><p className="font-semibold">{o.code}</p><p className="text-[11px] text-muted">{o.kind === "mlm" ? "MLM" : "Repurchase"} · {o.deliverTo === "other" ? `for ${o.recipient}` : "self"} · {formatDate(o.createdAt)}</p></td>
              <td className={td}>{o.memberName}<p className="font-mono text-[11px] text-muted">{o.memberCode}</p></td>
              <td className={`${td} tabular-nums`}>{formatINR(o.total)}</td>
              <td className={td}>{statusLabel(o.status)}<p className="text-[11px] text-muted">{o.paymentMethod} · {o.paymentStatus}</p></td>
              <td className={td}>{o.commission > 0 ? <Badge tone={o.commissioned ? "ok" : "warn"}>{o.commissioned ? "Paid out" : `₹${o.commission} pending`}</Badge> : <span className="text-muted">—</span>}</td>
              <td className={`${td} text-right`}>
                {!o.commissioned && o.status < 5 && (
                  <ActionForm action={confirmMlmOrderAction}>
                    <input type="hidden" name="id" value={o.id} />
                    <SubmitButton size="xs" variant="ok">Payment received — confirm</SubmitButton>
                  </ActionForm>
                )}
              </td>
            </tr>
          ))}
        </Table>
      </Panel>

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="MLM products — payout values & approval">
          <div className="space-y-2">
            {products.length === 0 && <p className="py-6 text-center text-[13px] text-muted">No MLM products yet.</p>}
            {products.map((p) => (
              <div key={p.product_id} className="rounded-xl border border-line p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="min-w-0 truncate text-[13px] font-semibold">{p.name} <span className="font-normal text-muted">· {formatINR(Number(p.price))} · {p.listed_by_role}{p.listed_by_id ? ` #${p.listed_by_id}` : ""}</span></p>
                  <ActionForm action={reviewMlmProductAction} className="flex items-center gap-1.5">
                    <input type="hidden" name="id" value={p.product_id} />
                    {p.approved ? <Badge tone="ok">Live</Badge> : <Badge tone="warn">Waiting</Badge>}
                    {p.approved ? <SubmitButton size="xs" variant="ghost" name="approved" value="0">Hide</SubmitButton> : <SubmitButton size="xs" variant="ok" name="approved" value="1">Approve</SubmitButton>}
                  </ActionForm>
                </div>
                <ActionForm action={saveProductPayoutAction} className="mt-2 flex flex-wrap items-end gap-1.5 text-[11px] font-semibold text-muted">
                  <input type="hidden" name="id" value={p.product_id} />
                  <label>Binary ₹<input name="binary" type="number" step="0.01" defaultValue={Number(p.binary ?? 0)} className={`${input} block w-24`} /></label>
                  <label>Direct ₹<input name="direct" type="number" step="0.01" defaultValue={Number(p.direct ?? 0)} className={`${input} block w-24`} /></label>
                  <label>Spill ₹<input name="spill" type="number" step="0.01" defaultValue={Number(p.spill ?? 0)} className={`${input} block w-24`} /></label>
                  <label>Kind<select name="kind" defaultValue={p.mlm_kind ?? "single"} className={`${input} block`}>{["single", "combo", "kit", "service"].map((k) => <option key={k}>{k}</option>)}</select></label>
                  <SubmitButton size="xs" variant="dark">Save</SubmitButton>
                </ActionForm>
              </div>
            ))}
          </div>
        </Panel>
        <Panel title="Service progress">
          <div className="space-y-2">
            {services.length === 0 && <p className="py-6 text-center text-[13px] text-muted">No open service items.</p>}
            {services.map((sv) => (
              <ActionForm key={sv.id} action={updateServiceStepAction} className="rounded-xl border border-line p-3">
                <input type="hidden" name="id" value={sv.id} />
                <p className="text-[13px] font-semibold">{sv.item_name} <span className="font-mono text-[11px] text-muted">{sv.code}</span></p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <input name="step" defaultValue={sv.step} className={`${input} min-w-0 flex-1`} />
                  <select name="status" defaultValue={sv.status} className={input}>
                    {["pending", "in_progress", "done", "cancelled"].map((x) => <option key={x} value={x}>{x.replace("_", " ")}</option>)}
                  </select>
                  <input name="note" defaultValue={sv.note ?? ""} placeholder="Note for member" className={`${input} w-36`} />
                  <SubmitButton size="xs" variant="dark">Save</SubmitButton>
                </div>
              </ActionForm>
            ))}
          </div>
        </Panel>
      </div>

      <Panel title="Member lookup & wallet adjustment">
        <form className="flex gap-2">
          <input name="member" defaultValue={member ?? ""} placeholder="Member ID (MNET…) or email" className={`${input} h-10 w-72 text-[13px]`} />
          <button className="h-10 rounded-lg bg-ink px-4 text-[13px] font-semibold text-white">Find</button>
        </form>
        {member && !found && <p className="mt-3 text-[13px] text-sale">No member with that ID.</p>}
        {summary && (
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-line p-4 text-[13px]">
              <p className="font-display text-lg font-bold">{summary.name} <span className="font-mono text-[12px] text-muted">{summary.code}</span></p>
              <p className="text-muted">Sponsor {summary.sponsor?.code ?? "—"} · {summary.side ? `${summary.side === "L" ? "left" : "right"} side` : "root"} · KYC {summary.kyc ? "verified" : "pending"}</p>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                {[["Left", formatINR(summary.legs.leftTotal), `${summary.team.left} ppl`], ["Right", formatINR(summary.legs.rightTotal), `${summary.team.right} ppl`], ["Wallet", formatINR(summary.wallet.balance), `earned ${formatINR(summary.wallet.earned)}`]].map(([a, b, c]) => (
                  <div key={a} className="rounded-xl bg-mist p-2"><p className="text-[10px] uppercase text-muted">{a}</p><p className="font-bold">{b}</p><p className="text-[10px] text-faint">{c}</p></div>
                ))}
              </div>
              {tree && <TreeText node={tree} />}
              <ActionForm action={adjustWalletAction} className="mt-3 flex flex-wrap gap-1.5">
                <input type="hidden" name="code" value={summary.code} />
                <input name="amount" type="number" step="0.01" placeholder="± amount" className={`${input} w-28`} />
                <input name="note" placeholder="Reason (shown to member)" className={`${input} min-w-0 flex-1`} />
                <SubmitButton size="xs" variant="dark">Adjust wallet</SubmitButton>
              </ActionForm>
            </div>
            <div className="max-h-[360px] overflow-auto rounded-2xl border border-line">
              <table className="w-full text-[12px]">
                <tbody className="divide-y divide-line">
                  {ledger.map((l) => (
                    <tr key={l.id}><td className="px-3 py-2 text-muted">{formatDate(l.created_at)}</td><td className="px-3 py-2">{l.kind.replace("_", " ")}{l.leg ? ` · ${l.leg}` : ""}<p className="text-faint">{l.note}</p></td><td className="px-3 py-2 text-right font-semibold tabular-nums">{formatINR(l.amount)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        {!member && <p className="mt-3 text-[12px] text-muted">Tip: members see the full animated tree at <Link href="/network/tree" className="text-brand">/network/tree</Link>.</p>}
      </Panel>
    </div>
  );
}

function TreeText({ node }: { node: TreeNode }) {
  const line = (n: TreeNode | null) => (n ? `${n.name} (${n.code})` : "open seat");
  return (
    <div className="mt-3 rounded-xl bg-mist p-3 text-[12px]">
      <p className="font-semibold">Directly above them in the tree</p>
      <p>Left: {line(node.left)} · Right: {line(node.right)}</p>
    </div>
  );
}
