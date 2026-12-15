import { ActionForm, ConfirmButton, SubmitButton } from "@/features/admin/components/ActionForm";
import { KINDS, KIND_LABEL, SCOPES, SCOPE_LABEL, csv, type CouponRow } from "../types";
import { assignCouponAction, bulkGenerateAction, createLinkAction, deleteCouponAction, extendGrantAction, extendPlanAction, grantNowAction, lapseNowAction, removeClaimAction, restorePlanAction, revokeGrantAction, runExpiryNowAction, saveCouponAction, saveExpirySettingsAction, setCouponStatusAction, setLinkStatusAction } from "./actions";

// Admin forms (server-rendered markup around the client ActionForm). Plain native controls: they work at 390px and without extra JS.
export const inp = "h-10 w-full rounded-xl border border-line bg-white px-3 text-[13.5px] outline-none placeholder:text-faint focus:border-brand focus:ring-4 focus:ring-brand/10";
export const lbl = "block text-[11px] font-semibold uppercase tracking-wider text-faint";
const chk = "flex items-center gap-2 text-[13px]";
type Plan = { plan_id: string; plan_name: string };
const local = (v: string | null | undefined) => (v ? v.replace(" ", "T").slice(0, 16) : "");

function Check({ name, value, label, on }: { name: string; value: string; label: string; on?: boolean }) {
  return (
    <label className={chk}>
      <input type="checkbox" name={name} value={value} defaultChecked={on} className="size-4 rounded border-line accent-[var(--color-brand,#1463ff)]" /> {label}
    </label>
  );
}

export function CouponForm({ c, plans, bulk }: { c?: CouponRow; plans: Plan[]; bulk?: boolean }) {
  const scopes = c ? csv(c.scopes) : ["plan_purchase", "renewal"];
  const pl = csv(c?.plan_ids);
  const ut = csv(c?.user_types);
  const f = (n: keyof CouponRow) => (c ? (c[n] ?? "") : "") as string | number;
  return (
    <ActionForm action={bulk ? bulkGenerateAction : saveCouponAction} className="space-y-5" resetOnSuccess={!c}>
      {c && <input type="hidden" name="id" value={c.id} />}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {bulk ? (
          <>
            <label className={lbl}>Batch name<input name="batch_name" placeholder="Diwali agents" className={`${inp} mt-1`} /></label>
            <label className={lbl}>Code prefix<input name="prefix" placeholder="DIWALI" maxLength={12} className={`${inp} mt-1 uppercase`} /></label>
            <label className={lbl}>How many codes (max 500)<input name="count" type="number" min={1} max={500} defaultValue={50} className={`${inp} mt-1`} /></label>
          </>
        ) : (
          <label className={lbl}>Code<input name="code" required defaultValue={c?.code} placeholder="WELCOME20" maxLength={40} className={`${inp} mt-1 uppercase`} /></label>
        )}
        <label className={lbl}>Name (what people see)<input name="title" required defaultValue={c?.title} placeholder="20% off your first plan" className={`${inp} mt-1`} /></label>
        <label className={lbl}>Note for the team<input name="description" defaultValue={c?.description ?? ""} className={`${inp} mt-1`} /></label>
      </section>

      <section className="rounded-2xl border border-line p-4">
        <p className="text-[13px] font-semibold">What it does</p>
        <div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className={lbl}>Type
            <select name="kind" defaultValue={c?.kind ?? "percent"} className={`${inp} mt-1`}>{KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select>
          </label>
          <label className={lbl}>Value (% / ₹ / days)<input name="value" type="number" step="0.01" min={0} defaultValue={c ? Number(c.value) : 10} className={`${inp} mt-1`} /></label>
          <label className={lbl}>Max discount ₹ (percent only)<input name="max_discount" type="number" min={0} defaultValue={f("max_discount")} placeholder="no cap" className={`${inp} mt-1`} /></label>
          <label className={lbl}>Minimum amount ₹<input name="min_amount" type="number" min={0} defaultValue={c ? Number(c.min_amount) : 0} className={`${inp} mt-1`} /></label>
          <label className={lbl}>Upgrade to (upgrade type)
            <select name="upgrade_plan" defaultValue={c?.upgrade_plan ?? ""} className={`${inp} mt-1`}><option value="">—</option>{plans.map((p) => <option key={p.plan_id} value={p.plan_id}>{p.plan_name}</option>)}</select>
          </label>
        </div>
        <p className="mt-2 text-[12px] text-muted">Free days add days to the end of the plan the buyer pays for. A free upgrade charges the plan they chose but gives them the higher plan.</p>
      </section>

      <section className="rounded-2xl border border-line p-4">
        <p className="text-[13px] font-semibold">Where it works</p>
        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">{SCOPES.map((s) => <Check key={s} name="scopes" value={s} label={SCOPE_LABEL[s]} on={scopes.includes(s)} />)}</div>
        <p className="mt-4 text-[13px] font-semibold">Who it is for <span className="font-normal text-muted">— leave empty for everyone</span></p>
        <div className="mt-2 grid gap-3 lg:grid-cols-2">
          <div>
            <span className={lbl}>Plans (plan purchases / renewals)</span>
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1.5">{plans.map((p) => <Check key={p.plan_id} name="plan_ids" value={p.plan_id} label={p.plan_name} on={pl.includes(p.plan_id)} />)}</div>
          </div>
          <div>
            <span className={lbl}>Kind of account</span>
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1.5">{["customer", "entrepreneur", "network", "vendor", "retailer"].map((r) => <Check key={r} name="user_types" value={r} label={r === "entrepreneur" ? "Business owner" : r === "customer" ? "Shopper" : r[0]!.toUpperCase() + r.slice(1)} on={ut.includes(r)} />)}</div>
          </div>
          <label className={lbl}>Shop categories (ids, comma separated)<input name="category_ids" defaultValue={c?.category_ids ?? ""} placeholder="9, 10" className={`${inp} mt-1`} /></label>
          <label className={lbl}>Shop products (ids)<input name="product_ids" defaultValue={c?.product_ids ?? ""} placeholder="101, 102" className={`${inp} mt-1`} /></label>
          <label className={lbl}>States (comma separated)<input name="states" defaultValue={c?.states ?? ""} placeholder="Maharashtra, Karnataka" className={`${inp} mt-1`} /></label>
          <div className="flex flex-col justify-end gap-2">
            <Check name="first_purchase_only" value="1" label="First purchase only" on={!!c?.first_purchase_only} />
            <Check name="claim_required" value="1" label="Only people it was given to (private)" on={!!c?.claim_required} />
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-line p-4">
        <p className="text-[13px] font-semibold">Limits &amp; timing</p>
        <div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className={lbl}>Total uses<input name="usage_limit" type="number" min={1} defaultValue={f("usage_limit")} placeholder="unlimited" className={`${inp} mt-1`} /></label>
          <label className={lbl}>Uses per person (0 = any)<input name="per_user_limit" type="number" min={0} defaultValue={c ? Number(c.per_user_limit) : 1} className={`${inp} mt-1`} /></label>
          <label className={lbl}>Starts<input name="starts_at" type="datetime-local" defaultValue={local(c?.starts_at)} className={`${inp} mt-1`} /></label>
          <label className={lbl}>Ends<input name="expires_at" type="datetime-local" defaultValue={local(c?.expires_at)} className={`${inp} mt-1`} /></label>
        </div>
      </section>

      <section className="rounded-2xl border border-line p-4">
        <p className="text-[13px] font-semibold">Stacking, campaign &amp; referral</p>
        <div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex flex-col justify-end gap-2">
            <Check name="stackable" value="1" label="Can be combined with another code" on={!!c?.stackable} />
            <Check name="auto_apply" value="1" label="Auto-apply (campaign — no code needed)" on={!!c?.auto_apply} />
          </div>
          <label className={lbl}>Stack group (same group = no stacking)<input name="stack_group" defaultValue={c?.stack_group ?? ""} className={`${inp} mt-1`} /></label>
          <label className={lbl}>Priority (lower first)<input name="priority" type="number" defaultValue={c?.priority ?? 100} className={`${inp} mt-1`} /></label>
          <label className={lbl}>Status
            <select name="status" defaultValue={c?.status ?? "active"} className={`${inp} mt-1`}><option value="active">Active</option><option value="paused">Paused</option><option value="archived">Archived</option></select>
          </label>
          <label className={lbl}>Campaign (A/B group)<input name="campaign" defaultValue={c?.campaign ?? ""} placeholder="diwali-2026" className={`${inp} mt-1`} /></label>
          <label className={lbl}>Variant<input name="variant" defaultValue={c?.variant ?? ""} placeholder="A" maxLength={20} className={`${inp} mt-1`} /></label>
          <label className={lbl}>Referral owner
            <select name="owner_role" defaultValue={c?.owner_role ?? ""} className={`${inp} mt-1`}><option value="">None</option><option value="entrepreneur">Business owner</option><option value="customer">Shopper</option><option value="network">Network member</option><option value="franchise">Franchise</option></select>
          </label>
          <label className={lbl}>Owner id<input name="owner_id" type="number" min={1} defaultValue={f("owner_id")} className={`${inp} mt-1`} /></label>
          <label className={lbl}>Owner commission %<input name="owner_percent" type="number" step="0.5" min={0} max={50} defaultValue={f("owner_percent")} className={`${inp} mt-1`} /></label>
        </div>
      </section>
      <SubmitButton>{bulk ? "Create the codes" : c ? "Save coupon" : "Create coupon"}</SubmitButton>
    </ActionForm>
  );
}

export function CouponStatusButtons({ c, canDelete }: { c: Pick<CouponRow, "id" | "status">; canDelete: boolean }) {
  return (
    <div className="flex flex-wrap gap-2">
      {c.status !== "active" && <ActionForm action={setCouponStatusAction}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="status" value="active" /><SubmitButton variant="ok" size="sm">Activate</SubmitButton></ActionForm>}
      {c.status === "active" && <ActionForm action={setCouponStatusAction}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="status" value="paused" /><SubmitButton variant="outline" size="sm">Pause</SubmitButton></ActionForm>}
      {canDelete && <ActionForm action={deleteCouponAction}><input type="hidden" name="id" value={c.id} /><ConfirmButton>Delete</ConfirmButton></ActionForm>}
    </div>
  );
}

export function AssignForm({ id }: { id: number }) {
  return (
    <ActionForm action={assignCouponAction} className="space-y-2" resetOnSuccess>
      <input type="hidden" name="id" value={id} />
      <label className={lbl}>Give this coupon to (e-mail, mobile or id — one per line)<textarea name="who" rows={3} className={`${inp} mt-1 h-auto py-2`} placeholder={"meera@halodecor.in\n9876543210"} /></label>
      <div className="flex flex-wrap items-center gap-2">
        <select name="role" className={`${inp} w-auto`}><option value="entrepreneur">Business owners</option><option value="customer">Shoppers</option></select>
        <SubmitButton size="sm">Give coupon</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function RemoveClaim({ id, couponId }: { id: number; couponId: number }) {
  return <ActionForm action={removeClaimAction}><input type="hidden" name="id" value={id} /><input type="hidden" name="coupon_id" value={couponId} /><SubmitButton variant="ghost" size="xs">Remove</SubmitButton></ActionForm>;
}

export function LinkForm({ plans }: { plans: Plan[] }) {
  return (
    <ActionForm action={createLinkAction} className="space-y-4" resetOnSuccess>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className={lbl}>Name of the link<input name="label" required placeholder="Ignite for Meera — 60 days" className={`${inp} mt-1`} /></label>
        <label className={lbl}>What it gives
          <select name="kind" defaultValue="grant" className={`${inp} mt-1`}>
            <option value="grant">A plan for a number of days</option>
            <option value="free_months">First N months free (any plan)</option>
            <option value="coupon">A coupon to claim</option>
          </select>
        </label>
        <label className={lbl}>Custom link name (optional)<input name="token" placeholder="meera-ignite" className={`${inp} mt-1`} /></label>
      </div>
      <div className="grid gap-3 rounded-2xl border border-line p-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className={lbl}>Plan (grant) / locked plan (free months)
          <select name="grant_plan" className={`${inp} mt-1`}><option value="">Member chooses (free months)</option>{plans.map((p) => <option key={p.plan_id} value={p.plan_id}>{p.plan_name}</option>)}</select>
        </label>
        <label className={lbl}>Days of access (grant)<input name="grant_days" type="number" min={1} max={730} placeholder="60" className={`${inp} mt-1`} /></label>
        <label className={lbl}>Free months<input name="free_months" type="number" min={1} max={24} placeholder="2" className={`${inp} mt-1`} /></label>
        <label className={lbl}>When a grant ends
          <select name="after_action" className={`${inp} mt-1`}><option value="ask_pay">Ask them to pay (grace, then downgrade)</option><option value="revert">Go back to their old plan</option></select>
        </label>
        <label className={lbl}>Coupon code (coupon links)<input name="coupon_code" placeholder="WELCOME20" className={`${inp} mt-1 uppercase`} /></label>
        <label className={lbl}>Coupon link is for
          <select name="target_role" className={`${inp} mt-1`}><option value="entrepreneur">Business owners</option><option value="customer">Shoppers</option></select>
        </label>
      </div>
      <div className="grid gap-3 rounded-2xl border border-line p-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className={lbl}>Who can use it
          <select name="audience" defaultValue="anyone" className={`${inp} mt-1`}><option value="anyone">Anyone with the link</option><option value="user">One specific person</option><option value="segment">A segment</option></select>
        </label>
        <label className={lbl}>The person (e-mail, mobile or id)<input name="target" placeholder="meera@halodecor.in" className={`${inp} mt-1`} /></label>
        <label className={lbl}>Segment: current plans<input name="seg_plans" placeholder="spark,ignite" className={`${inp} mt-1`} /></label>
        <label className={lbl}>Segment: states<input name="seg_states" placeholder="Maharashtra" className={`${inp} mt-1`} /></label>
        <label className={lbl}>Segment: joined in the last N days<input name="seg_joined_days" type="number" min={1} className={`${inp} mt-1`} /></label>
        <label className={lbl}>Total uses (1 = one-off)<input name="uses_limit" type="number" min={1} placeholder="unlimited" className={`${inp} mt-1`} /></label>
        <label className={lbl}>Starts<input name="starts_at" type="datetime-local" className={`${inp} mt-1`} /></label>
        <label className={lbl}>Ends<input name="expires_at" type="datetime-local" className={`${inp} mt-1`} /></label>
      </div>
      <label className={lbl}>Note<input name="note" className={`${inp} mt-1`} /></label>
      <SubmitButton>Create link</SubmitButton>
    </ActionForm>
  );
}

export function LinkStatusButtons({ id, status }: { id: number; status: string }) {
  const b = (s: string, label: string, v: "ok" | "outline" | "danger") => (
    <ActionForm action={setLinkStatusAction}><input type="hidden" name="id" value={id} /><input type="hidden" name="status" value={s} /><SubmitButton variant={v} size="xs">{label}</SubmitButton></ActionForm>
  );
  return <div className="flex gap-1.5">{status !== "active" && b("active", "Activate", "ok")}{status === "active" && b("paused", "Pause", "outline")}{status !== "revoked" && b("revoked", "Revoke", "danger")}</div>;
}

export function GrantForm({ plans }: { plans: Plan[] }) {
  return (
    <ActionForm action={grantNowAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" resetOnSuccess>
      <label className={lbl}>Business (e-mail, mobile or id)<input name="who" required className={`${inp} mt-1`} /></label>
      <label className={lbl}>Plan<select name="plan" className={`${inp} mt-1`}>{plans.map((p) => <option key={p.plan_id} value={p.plan_id}>{p.plan_name}</option>)}</select></label>
      <label className={lbl}>Type<select name="kind" className={`${inp} mt-1`}><option value="grant">Plan for N days</option><option value="free_months">First N months free</option></select></label>
      <label className={lbl}>Days<input name="days" type="number" min={1} max={730} defaultValue={30} className={`${inp} mt-1`} /></label>
      <label className={lbl}>Months (free months)<input name="months" type="number" min={1} max={24} defaultValue={2} className={`${inp} mt-1`} /></label>
      <label className={lbl}>When it ends<select name="after_action" className={`${inp} mt-1`}><option value="ask_pay">Ask them to pay</option><option value="revert">Go back to old plan</option></select></label>
      <label className={`${lbl} lg:col-span-2`}>Note<input name="note" className={`${inp} mt-1`} /></label>
      <div className="sm:col-span-2 lg:col-span-4"><SubmitButton>Grant plan</SubmitButton></div>
    </ActionForm>
  );
}

export function GrantRowActions({ id }: { id: number }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <ActionForm action={extendGrantAction} className="flex items-center gap-1"><input type="hidden" name="id" value={id} /><input name="days" type="number" min={1} defaultValue={7} aria-label="Days to add" className="h-7 w-16 rounded-lg border border-line px-2 text-[12px]" /><SubmitButton size="xs" variant="outline">+ days</SubmitButton></ActionForm>
      <ActionForm action={revokeGrantAction}><input type="hidden" name="id" value={id} /><ConfirmButton>Revoke</ConfirmButton></ActionForm>
    </div>
  );
}

export function ExpiryRowActions({ id, lapsed, prevPlan }: { id: number; lapsed: boolean; prevPlan: string | null }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {!lapsed && <ActionForm action={extendPlanAction} className="flex items-center gap-1"><input type="hidden" name="id" value={id} /><input name="days" type="number" min={1} defaultValue={7} aria-label="Days to add" className="h-7 w-14 rounded-lg border border-line px-2 text-[12px]" /><SubmitButton size="xs" variant="outline">Extend</SubmitButton></ActionForm>}
      {lapsed && <ActionForm action={restorePlanAction} className="flex items-center gap-1"><input type="hidden" name="id" value={id} /><input name="days" type="number" min={1} defaultValue={30} aria-label="Days" className="h-7 w-14 rounded-lg border border-line px-2 text-[12px]" /><SubmitButton size="xs" variant="ok">Restore {prevPlan ?? ""}</SubmitButton></ActionForm>}
      {!lapsed && <ActionForm action={lapseNowAction}><input type="hidden" name="id" value={id} /><ConfirmButton confirmLabel="Sure? Downgrade now">Downgrade now</ConfirmButton></ActionForm>}
    </div>
  );
}

export function ExpirySettingsForm({ grace, banner, to, rate, plans }: { grace: number; banner: number; to: string; rate: number; plans: Plan[] }) {
  return (
    <ActionForm action={saveExpirySettingsAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      <label className={lbl}>Grace days after the end<input name="plan_grace_days" type="number" min={0} max={60} defaultValue={grace} className={`${inp} mt-1`} /></label>
      <label className={lbl}>Downgrade to<select name="plan_downgrade_to" defaultValue={to} className={`${inp} mt-1`}>{plans.map((p) => <option key={p.plan_id} value={p.plan_id}>{p.plan_name}</option>)}</select></label>
      <label className={lbl}>Banner from N days before<input name="plan_banner_days" type="number" min={1} max={60} defaultValue={banner} className={`${inp} mt-1`} /></label>
      <label className={lbl}>Coupon tries / 10 min<input name="coupon_rate_limit" type="number" min={3} max={200} defaultValue={rate} className={`${inp} mt-1`} /></label>
      <div className="flex items-end"><SubmitButton>Save settings</SubmitButton></div>
    </ActionForm>
  );
}

export function RunNowForm() {
  return <ActionForm action={runExpiryNowAction}><SubmitButton variant="dark" size="sm">Run the expiry job now</SubmitButton></ActionForm>;
}
