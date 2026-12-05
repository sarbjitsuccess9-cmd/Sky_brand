// Component plugin registry. Every payout component (binary, unilevel, spill, ...) is ONE plugin object registered here.
// See docs/modules/mlmbiz.md → "How to add a component plugin".
import type { Ctx, P } from "../core";
import type { ParamDef } from "../params";
import type { Component, ComponentType, Msg, Payout, Plan, TNode } from "../types";

/** Description of how a component works, for the UI to draw (no layout, just who/what/arrows). */
export type Diagram = {
  layout: "tree" | "line" | "levels" | "flow";
  nodes: { id: string; label: Msg; role?: "you" | "member" | "upline" | "pool" | "company" }[];
  edges: { from: string; to: string; label?: Msg }[];
};

export type Plugin = {
  type: ComponentType;
  label: Msg; // e.g. { k: "comp.binary" }
  paramDefs: ParamDef[]; // forms + defaults; use showIf to hide fields
  costWeight: number | ((p: P) => number); // ₹ the bill adds for using it
  /** 0 = runs first (opens qualification gates, e.g. binary legs), 1 = ordinary income (default). */
  phase?: 0 | 1;
  /** One paid event (a member joined / renewed / bought). Pay with credit(). */
  evaluate?: (c: Ctx, comp: Component, p: P, buyer: TNode) => void;
  /** Runs after every other component with what they paid (matching bonus). */
  after?: (c: Ctx, comp: Component, p: P, paid: Payout[]) => void;
  /** Cycle close: pools, slabs, flushes. */
  closeCycle?: (c: Ctx, comp: Component, p: P, o: { totalPV: number }) => void;
  describe: (plan: Plan, comp: Component, p: P) => Msg;
  /** A worked one-liner with real numbers (run the evaluator on a tiny tree); null = nothing to show. */
  example?: (plan: Plan, comp: Component, p: P) => Msg | null;
  diagram?: (plan: Plan, comp: Component, p: P) => Diagram;
};

export const PARAM_DEFS: Record<string, ParamDef[]> = {};
export const TYPE_LABEL: Record<string, string> = {};

const plugins = new Map<string, Plugin>();
export function register(pl: Plugin) {
  plugins.set(pl.type, pl);
  if (!PARAM_DEFS[pl.type]?.length) PARAM_DEFS[pl.type] = pl.paramDefs;
}
export const getPlugin = (type: string) => plugins.get(type);
export const allPlugins = () => [...plugins.values()];
export const isComponentType = (t: unknown): t is ComponentType => typeof t === "string" && plugins.has(t);
export const costOf = (type: string, p: P) => {
  const w = plugins.get(type)?.costWeight ?? 800;
  return typeof w === "function" ? w(p) : w;
};
