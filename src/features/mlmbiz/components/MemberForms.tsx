"use client";

import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input, Select, Textarea } from "@/components/ui/Form";
import { formatINR } from "@/lib/format";
import { joinAction, memberLoginAction, orderAction, saveBankAction, withdrawAction, type FormState } from "../member/actions";

const Msg = ({ s }: { s: FormState }) => (s?.error ? <p role="alert" className="rounded-xl border border-sale/30 bg-sale/5 px-3.5 py-2.5 text-[13.5px] text-sale">{s.error}</p> : s?.ok ? <p className="rounded-xl border border-ok/30 bg-ok/5 px-3.5 py-2.5 text-[13.5px] text-ok">{s.ok}</p> : null);
const Lab = ({ t, children }: { t: string; children: React.ReactNode }) => <label className="block"><span className="mb-1.5 block text-[13px] font-semibold">{t}</span>{children}</label>;
const Go = ({ p, children }: { p: boolean; children: React.ReactNode }) => <Button type="submit" size="lg" disabled={p} className="w-full">{p && <Loader2 className="size-4 animate-spin" />}{children}</Button>;

export function JoinForm({ slug, refCode, sides, brand }: { slug: string; refCode: string; sides: ("L" | "M" | "R")[]; brand: string }) {
  const [s, act, p] = useActionState(joinAction.bind(null, slug), undefined);
  return (
    <form action={act} className="space-y-3.5">
      <Lab t="Your name"><Input name="name" required autoComplete="name" /></Lab>
      <div className="grid gap-3.5 sm:grid-cols-2">
        <Lab t="Email"><Input name="email" type="email" required autoComplete="email" /></Lab>
        <Lab t="Mobile"><Input name="mobile" type="tel" required autoComplete="tel" inputMode="tel" /></Lab>
      </div>
      <div className="grid gap-3.5 sm:grid-cols-2">
        <Lab t="State"><Input name="state" autoComplete="address-level1" /></Lab>
        <Lab t="City"><Input name="city" autoComplete="address-level2" /></Lab>
      </div>
      <Lab t="Create a password"><Input name="password" type="password" required minLength={6} autoComplete="new-password" /></Lab>
      <div className="grid gap-3.5 sm:grid-cols-2">
        <Lab t="Referral code (optional)"><Input name="ref" defaultValue={refCode} className="uppercase" placeholder={`Blank = under ${brand}`} /></Lab>
        {sides.length > 0 && (
          <Lab t="Preferred side">
            <Select name="side" defaultValue="">
              <option value="">Let the system choose</option>
              {sides.map((x) => <option key={x} value={x}>{x === "L" ? "Left" : x === "R" ? "Right" : "Middle"}</option>)}
            </Select>
          </Lab>
        )}
      </div>
      <Msg s={s} />
      <Go p={p}>Join {brand}</Go>
      <p className="text-[12px] text-muted">Joining is free. You earn only from genuine product purchases by you and your team — no income is guaranteed.</p>
    </form>
  );
}

export function LoginForm({ slug }: { slug: string }) {
  const [s, act, p] = useActionState(memberLoginAction.bind(null, slug), undefined);
  return (
    <form action={act} className="space-y-3.5">
      <Lab t="Email"><Input name="email" type="email" required autoComplete="email" /></Lab>
      <Lab t="Password"><Input name="password" type="password" required autoComplete="current-password" /></Lab>
      <Msg s={s} />
      <Go p={p}>Sign in</Go>
    </form>
  );
}

export type ShopItem = { id: number; name: string; image: string | null; price: number; pv: number; moq: number; source: string };
export function OrderForm({ slug, items, balance }: { slug: string; items: ShopItem[]; balance: number }) {
  const [s, act, p] = useActionState(orderAction.bind(null, slug), undefined);
  return (
    <form action={act} className="space-y-4">
      <ul className="divide-y divide-line rounded-2xl border border-line bg-white">
        {items.map((i) => (
          <li key={i.id} className="flex items-center gap-3 p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {i.image ? <img src={i.image} alt="" className="size-14 rounded-xl object-cover" /> : <span className="size-14 rounded-xl bg-mist" />}
            <span className="min-w-0 flex-1">
              <b className="block truncate text-[14px]">{i.name}</b>
              <span className="text-[12.5px] text-muted">{formatINR(i.price)} · {i.pv} PV{i.moq > 1 ? ` · min ${i.moq}` : ""}</span>
            </span>
            <Input name={`qty_${i.id}`} type="number" min={0} max={500} defaultValue={0} aria-label={`Quantity of ${i.name}`} className="h-11 w-20 text-center" />
          </li>
        ))}
      </ul>
      <Lab t="Delivery address"><Textarea name="ship_to" required rows={2} /></Lab>
      <Lab t="How will you pay?">
        <Select name="method" defaultValue="cod">
          <option value="cod">Pay the brand (UPI / cash on delivery)</option>
          <option value="wallet">Pay from my wallet ({formatINR(balance)} available)</option>
        </Select>
      </Lab>
      <Msg s={s} />
      <Go p={p}>Place order</Go>
    </form>
  );
}

export function WithdrawForms({ slug, bank, balance, min }: { slug: string; bank: string | null; balance: number; min: number }) {
  const [s1, a1, p1] = useActionState(saveBankAction.bind(null, slug), undefined);
  const [s2, a2, p2] = useActionState(withdrawAction.bind(null, slug), undefined);
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <form action={a1} className="space-y-3 rounded-2xl border border-line bg-white p-4">
        <h3 className="font-display text-[16px] font-bold">Where should we pay you?</h3>
        <Lab t="UPI ID or bank account"><Textarea name="bank" rows={2} defaultValue={bank ?? ""} placeholder="name@upi — or account no., IFSC, name" /></Lab>
        <Msg s={s1} />
        <Go p={p1}>Save details</Go>
      </form>
      <form action={a2} className="space-y-3 rounded-2xl border border-line bg-white p-4">
        <h3 className="font-display text-[16px] font-bold">Withdraw</h3>
        <Lab t={`Amount (₹) — min ${formatINR(min)}`}><Input name="amount" type="number" min={min} max={balance} step="1" defaultValue={Math.floor(balance) >= min ? Math.floor(balance) : ""} /></Lab>
        <Msg s={s2} />
        <Go p={p2}>Request withdrawal</Go>
      </form>
    </div>
  );
}
