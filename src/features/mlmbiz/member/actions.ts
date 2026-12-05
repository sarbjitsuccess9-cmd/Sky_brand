"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { exec, one, query } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/password";
import { toNumber } from "@/lib/format";
import { M } from "../engine/messages/en";
import { createMember, placeMember, post, processOrder } from "../engine/persist";
import { getProgramBySlug, listOffers, listProgramProducts, planOf } from "../queries";
import { tx } from "../runtime";
import { endMemberSession, getMember, startMemberSession } from "./session";

export type FormState = { error?: string; ok?: string } | undefined;
const S = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

const joinSchema = z.object({
  name: z.string().min(2, "Tell us your name.").max(100),
  email: z.string().email("That email doesn't look right.").max(190),
  mobile: z.string().regex(/^[0-9+\s-]{10,15}$/, "Enter a 10-digit mobile number."),
  password: z.string().min(6, "Choose a password with at least 6 characters.").max(100),
  state: z.string().max(80).optional(),
  city: z.string().max(80).optional(),
});

export async function joinAction(slug: string, _p: FormState, fd: FormData): Promise<FormState> {
  const program = await getProgramBySlug(slug);
  if (!program || program.status !== "live") return { error: "This network isn't open for new members right now." };
  const parsed = joinSchema.safeParse({ name: S(fd, "name"), email: S(fd, "email"), mobile: S(fd, "mobile"), password: S(fd, "password"), state: S(fd, "state"), city: S(fd, "city") });
  if (!parsed.success) return { error: parsed.error.issues[0]!.message };
  const d = parsed.data;
  const plan = planOf(program);
  if (!plan) return { error: "This network isn't ready yet." };
  const count = await one<{ n: number }>("SELECT COUNT(*) AS n FROM mlmbiz_members WHERE program_id = ? AND is_root = 0", [program.id]);
  if (Number(count?.n) >= program.member_capacity) return { error: "This network has reached its member limit." };
  if (await one("SELECT id FROM mlmbiz_members WHERE program_id = ? AND email = ?", [program.id, d.email.toLowerCase()])) return { error: "You're already registered here — sign in instead." };
  const ref = S(fd, "ref").toUpperCase();
  const sponsor = ref ? await one<{ id: number }>("SELECT id FROM mlmbiz_members WHERE program_id = ? AND code = ? AND (is_root = 1 OR status = 'active')", [program.id, ref]) : null;
  if (ref && !sponsor) return { error: "That referral code wasn't found. Check it, or leave it blank to join under the brand." };
  const root = await one<{ id: number }>("SELECT id FROM mlmbiz_members WHERE program_id = ? AND is_root = 1", [program.id]);
  if (!root) return { error: "This network isn't ready yet." };
  const side = ["L", "R", "M"].includes(S(fd, "side")) ? (S(fd, "side") as "L" | "R" | "M") : null;
  const hash = await hashPassword(d.password);
  const run = () =>
    tx(async (q) => {
      const free = plan.offers?.find((o) => o.kind === "free_join"); // a free membership activates at sign-up
      const id = await createMember(q, { programId: program.id, name: d.name, email: d.email, mobile: d.mobile, passwordHash: hash, state: d.state || null, city: d.city || null, sponsorId: sponsor?.id ?? root.id, preferredSide: side, activated: Boolean(free), offerId: free?.id ?? null });
      if (plan.rules.placement === "auto") {
        const r = await placeMember(q, program.id, id);
        if (!r.ok) throw new Error(r.error);
      }
      return id;
    });
  let id: number;
  try {
    id = await run();
  } catch (e) {
    if ((e as { code?: string }).code === "ER_DUP_ENTRY") id = await run().catch(() => 0);
    else return { error: "We couldn't complete your sign-up. Please try again." };
    if (!id) return { error: "We couldn't complete your sign-up. Please try again." };
  }
  await startMemberSession(id, program.id);
  redirect(`/m/${slug}/panel`);
}

export async function memberLoginAction(slug: string, _p: FormState, fd: FormData): Promise<FormState> {
  const program = await getProgramBySlug(slug);
  if (!program) return { error: "Network not found." };
  const m = await one<{ id: number; password_hash: string | null; status: string }>("SELECT id, password_hash, status FROM mlmbiz_members WHERE program_id = ? AND email = ? AND is_root = 0", [program.id, S(fd, "email").toLowerCase()]);
  if (!m || !m.password_hash || !(await verifyPassword(S(fd, "password"), m.password_hash)) || m.status === "suspended") return { error: "Email or password isn't right." };
  await startMemberSession(m.id, program.id);
  redirect(`/m/${slug}/panel`);
}

export async function memberLogoutAction(slug: string) {
  await endMemberSession();
  redirect(`/m/${slug}`);
}

const done = (slug: string) => revalidatePath(`/m/${slug}`, "layout");

export async function placeAction(slug: string, memberId: number, parentId: number, side: "L" | "M" | "R" | null) {
  const program = await getProgramBySlug(slug);
  const me = program && (await getMember(program.id));
  if (!program || !me || program.status !== "live") return { ok: false, error: "Sign in again." };
  const target = await one<{ sponsor_id: number | null }>("SELECT sponsor_id FROM mlmbiz_members WHERE id = ? AND program_id = ?", [memberId, program.id]);
  if (!target || target.sponsor_id !== me.id) return { ok: false, error: "You can only place people you recruited." };
  const r = await tx((q) => placeMember(q, program.id, memberId, { parentId, side })).catch((e: { code?: string }) => ({ ok: false, error: e.code === "ER_DUP_ENTRY" ? "That slot was just taken." : "Couldn't place them." }));
  done(slug);
  return r;
}

export async function orderAction(slug: string, _p: FormState, fd: FormData): Promise<FormState> {
  const program = await getProgramBySlug(slug);
  const me = program && (await getMember(program.id));
  if (!program || !me) return { error: "Sign in to order." };
  if (program.status !== "live") return { error: "Ordering is paused right now." };
  const products = await listProgramProducts(program.id, true);
  const offers = await listOffers(program.id);
  const lines = products
    .map((p) => ({ p, qty: Math.max(0, Math.min(500, Math.floor(Number(S(fd, `qty_${p.id}`)) || 0))) }))
    .filter((l) => l.qty > 0);
  // Offers (joining packs, subscriptions, product offers) are bought one at a time: field offer_<code> = quantity.
  const bought = offers.map((o) => ({ o, qty: Math.max(0, Math.min(50, Math.floor(Number(S(fd, `offer_${o.code}`)) || 0))) })).filter((l) => l.qty > 0);
  if (!lines.length && !bought.length) return { error: "Choose at least one product." };
  const low = lines.find((l) => l.p.source === "b2b" && l.qty < l.p.moq);
  if (low) return { error: `${low.p.name} is sold in minimum quantities of ${low.p.moq}.` };
  const ship = S(fd, "ship_to").slice(0, 400);
  if (!ship) return { error: "Add a delivery address." };
  const amount = Math.round((lines.reduce((t, l) => t + toNumber(l.p.sell_price) * l.qty, 0) + bought.reduce((t, l) => t + Number(l.o.price) * l.qty, 0)) * 100) / 100;
  const pv = Math.round((lines.reduce((t, l) => t + toNumber(l.p.pv) * l.qty, 0) + bought.reduce((t, l) => t + Number(l.o.pv) * l.qty, 0)) * 100) / 100;
  const items = JSON.stringify([
    ...lines.map((l) => ({ productId: l.p.product_id, name: l.p.name, qty: l.qty, price: toNumber(l.p.sell_price), pv: toNumber(l.p.pv), source: l.p.source })),
    ...bought.map((l) => ({ offerCode: l.o.code, name: l.o.name, qty: l.qty, price: Number(l.o.price), pv: Number(l.o.pv), source: "offer" })),
  ]);
  const main = bought.find((l) => l.o.kind === "joining_pack") ?? bought[0];
  const offerCode = main?.o.code ?? null;
  const method = S(fd, "method") === "wallet" ? "wallet" : "cod";
  const code = `MB${program.id}-${Date.now().toString(36).toUpperCase()}`;
  const res = await tx(async (q) => {
    const act = (await q.q<{ activated: number }>("SELECT activated FROM mlmbiz_members WHERE id = ?", [me.id]))[0]?.activated === 1;
    const kind = !act ? "join" : main?.o.kind === "subscription" ? "renewal" : "product";
    const o = await q.x("INSERT INTO mlmbiz_orders (program_id, member_id, code, items, amount, pv, is_repurchase, payment_method, ship_to, offer_code, kind) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", [program.id, me.id, code, items, amount, pv, act ? 1 : 0, method, ship, offerCode, kind]);
    if (method === "wallet") {
      const w = (await q.q<{ balance: number }>("SELECT balance FROM mlmbiz_wallets WHERE member_id = ? FOR UPDATE", [me.id]))[0];
      if (!w || Number(w.balance) < amount) return { error: "Your wallet doesn't have enough balance for this order." };
      await post(q, { programId: program.id, memberId: me.id, kind: "wallet_spend", amount: -amount, orderId: o.insertId, key: `ws:${o.insertId}`, noteMsg: M("led.wallet_spend", { code }) });
      await q.x("UPDATE mlmbiz_orders SET payment_status = 'paid', paid_at = NOW() WHERE id = ?", [o.insertId]);
      await processOrder(q, o.insertId);
    }
    return { ok: method === "wallet" ? `Order ${code} placed and paid from your wallet.` : `Order ${code} placed. Pay ${program.name} (UPI / cash on delivery) — your volume counts once they confirm payment.` };
  });
  done(slug);
  return res;
}

export async function saveBankAction(slug: string, _p: FormState, fd: FormData): Promise<FormState> {
  const program = await getProgramBySlug(slug);
  const me = program && (await getMember(program.id));
  if (!program || !me) return { error: "Sign in again." };
  const bank = S(fd, "bank").slice(0, 400);
  if (bank.length < 6) return { error: "Add your UPI ID or bank account details." };
  await exec("UPDATE mlmbiz_members SET bank_snapshot = ? WHERE id = ?", [bank, me.id]);
  done(slug);
  return { ok: "Payout details saved." };
}

export async function withdrawAction(slug: string, _p: FormState, fd: FormData): Promise<FormState> {
  const program = await getProgramBySlug(slug);
  const me = program && (await getMember(program.id));
  if (!program || !me) return { error: "Sign in again." };
  const amount = Math.round(toNumber(S(fd, "amount")) * 100) / 100;
  if (!(amount >= Number(program.min_withdraw))) return { error: `The minimum withdrawal is ₹${Number(program.min_withdraw)}.` };
  const bank = me.bank_snapshot;
  if (!bank) return { error: "Save your payout details first." };
  const r = await tx(async (q) => {
    const w = (await q.q<{ balance: number }>("SELECT balance FROM mlmbiz_wallets WHERE member_id = ? FOR UPDATE", [me.id]))[0];
    if (!w || Number(w.balance) < amount) return { error: "That's more than your wallet balance." };
    const ins = await q.x("INSERT INTO mlmbiz_withdrawals (program_id, member_id, amount, bank_snapshot) VALUES (?, ?, ?, ?)", [program.id, me.id, amount, bank]);
    await post(q, { programId: program.id, memberId: me.id, kind: "withdrawal", amount: -amount, key: `wd:${ins.insertId}`, noteMsg: M("led.withdrawal", { id: ins.insertId }) });
    return { ok: `Withdrawal of ₹${amount} requested. ${program.name} will pay it out and confirm here.` };
  });
  done(slug);
  return r;
}
void query;
