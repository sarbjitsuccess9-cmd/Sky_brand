// Variable lookup for plan expressions (see expr.ts → EXPR_VARS): turns an event + tree + state into values.
import type { Value } from "./expr";
import type { Event, Plan, State, TNode } from "./types";
import type { Tree } from "./evaluate";

export type ExprEnv = { plan: Plan; tree?: Tree; state: State; ev: Event };
export function makeGet(env: ExprEnv, o: { earner?: TNode; buyer?: TNode; level?: number }): (name: string) => Value | undefined {
  const { plan, ev, state } = env;
  const offer = ev.offerId ? plan.offers?.find((x) => x.id === ev.offerId) : undefined;
  const buyer = o.buyer;
  const m = o.earner ?? buyer;
  const sm = m ? state[m.id] : undefined;
  const idx = buyer?.directIndex ?? (buyer && m && env.tree ? env.tree.sponsorKids(m.id).findIndex((k) => k.id === buyer.id) + 1 : 0);
  return (name) => {
    switch (name) {
      case "order.price": return ev.amount ?? ev.pv;
      case "order.pv": return ev.pv;
      case "order.bv": return ev.bv ?? offer?.binaryValue ?? 0;
      case "order.first": return ev.first;
      case "order.kind": return ev.kind ?? (ev.first ? "join" : "product");
      case "product.id": return offer?.id ?? "";
      case "product.price": return offer?.price ?? 0;
      case "product.pv": return offer?.pv ?? 0;
      case "product.binaryValue": return offer?.binaryValue ?? 0;
      case "product.directIncome": return offer?.payouts.directBonus ?? 0;
      case "product.spillIncome": return offer?.payouts.spillPayout ?? 0;
      case "member.directs": return m?.directs ?? 0;
      case "member.directsLeft": return m?.legDirects.L ?? 0;
      case "member.directsRight": return m?.legDirects.R ?? 0;
      case "member.directsMiddle": return m?.legDirects.M ?? 0;
      case "member.rank": return m?.rankNo ?? 0;
      case "member.active": return m?.active ?? false;
      case "member.pairs": return sm?.cycles ?? 0;
      case "member.pairMade": return !!sm && (sm.cycles > 0 || sm.matched > 0);
      case "member.pv": return m?.pvCycle ?? 0;
      case "member.groupPv": return m?.gpv ?? 0;
      case "member.activeMonths": return m?.activeMonths ?? 0;
      case "buyer.directIndex": case "directIndex": return idx;
      case "buyer.rank": return buyer?.rankNo ?? 0;
      case "buyer.directs": return buyer?.directs ?? 0;
      case "buyer.isDirect": return !!buyer && !!m && buyer.sponsorId === m.id;
      case "leg.left.value": return sm?.L ?? 0;
      case "leg.right.value": return sm?.R ?? 0;
      case "leg.middle.value": return sm?.M ?? 0;
      case "leg.left.total": return sm?.tL ?? 0;
      case "leg.right.total": return sm?.tR ?? 0;
      case "leg.middle.total": return sm?.tM ?? 0;
      case "level": return o.level ?? 0;
      default: return undefined;
    }
  };
}
