// The Sky MLM rule, as a pure function (no imports, so it can be tested on its own).
// 1:1 matching: a member's left and right legs collect commission from every purchase made below them on that side.
// Whatever can be paired is paid: payout = min(left, right). The rest stays as carry on the stronger side, unlimited.
//   left 800 / right 900 → pays 800, carries right 100 · next left +100 → pays 100, carries 0/0.
export type Legs = { left: number; right: number };

const r2 = (n: number) => Math.round(n * 100) / 100;

export function applyLegCredit(carry: Legs, leg: "L" | "R", amount: number): { carry: Legs; payout: number } {
  const left = r2(carry.left + (leg === "L" ? amount : 0));
  const right = r2(carry.right + (leg === "R" ? amount : 0));
  const payout = r2(Math.min(left, right));
  return { carry: { left: r2(left - payout), right: r2(right - payout) }, payout };
}
