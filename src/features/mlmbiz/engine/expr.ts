// A tiny, SAFE expression language for plan conditions and amounts. No eval, no function definitions, no loops:
//   numbers, 'strings', [lists], + - * / %, comparisons (== != < <= > >=), and/or/not (&& || !), `x in [a, b]`,
//   functions min max floor ceil round abs if(cond, a, b), and variables like order.price, product.binaryValue, member.directs.
// Bounded: source ≤ 400 chars, nesting ≤ 24, ≤ 160 nodes, ≤ 2,000 evaluation steps. Errors carry a position and a message key.
import type { Msg } from "./types";

export type Value = number | boolean | string | (number | string)[];
export type Ast =
  | { t: "num"; v: number } | { t: "str"; v: string } | { t: "var"; name: string } | { t: "list"; items: Ast[] }
  | { t: "un"; op: "-" | "not"; a: Ast } | { t: "bin"; op: string; a: Ast; b: Ast } | { t: "call"; fn: string; args: Ast[] };
export class ExprError extends Error {
  msg: Msg;
  pos: number;
  constructor(msg: Msg, pos: number) { super(msg.k); this.msg = msg; this.pos = pos; }
}

/** Variables an expression may use (the documented context). Roots: order, product, member, buyer, leg, plus level / directIndex. */
export const EXPR_VARS = [
  "order.price", "order.pv", "order.bv", "order.first", "order.kind",
  "product.id", "product.price", "product.pv", "product.binaryValue", "product.directIncome", "product.spillIncome",
  "member.directs", "member.directsLeft", "member.directsRight", "member.directsMiddle", "member.rank", "member.active", "member.pairs", "member.pv", "member.groupPv", "member.activeMonths", "member.pairMade",
  "buyer.directIndex", "buyer.rank", "buyer.isDirect", "buyer.directs",
  "leg.left.value", "leg.right.value", "leg.middle.value", "leg.left.total", "leg.right.total", "leg.middle.total",
  "level", "directIndex",
] as const;
const VARS = new Set<string>(EXPR_VARS);
const FNS: Record<string, { min: number; max: number }> = { min: { min: 1, max: 8 }, max: { min: 1, max: 8 }, floor: { min: 1, max: 1 }, ceil: { min: 1, max: 1 }, round: { min: 1, max: 2 }, abs: { min: 1, max: 1 }, if: { min: 3, max: 3 } };
const MAX_LEN = 400, MAX_DEPTH = 24, MAX_NODES = 160, MAX_STEPS = 2000;

type Tok = { k: "num" | "str" | "id" | "op" | "end"; v: string; pos: number };
function lex(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i]!;
    if (/\s/.test(ch)) { i++; continue; }
    const rest = src.slice(i);
    let m: RegExpMatchArray | null;
    if ((m = rest.match(/^\d+(\.\d+)?/))) { out.push({ k: "num", v: m[0], pos: i }); i += m[0].length; continue; }
    if ((m = rest.match(/^[A-Za-z_][A-Za-z0-9_.]*/))) { out.push({ k: "id", v: m[0], pos: i }); i += m[0].length; continue; }
    if (ch === "'" || ch === '"') {
      const end = src.indexOf(ch, i + 1);
      if (end < 0) throw new ExprError({ k: "expr.err.unterminated" }, i);
      out.push({ k: "str", v: src.slice(i + 1, end), pos: i });
      i = end + 1;
      continue;
    }
    if ((m = rest.match(/^(==|!=|<=|>=|&&|\|\|)/))) { out.push({ k: "op", v: m[0], pos: i }); i += 2; continue; }
    if ("+-*/%()<>,![]".includes(ch)) { out.push({ k: "op", v: ch, pos: i }); i++; continue; }
    throw new ExprError({ k: "expr.err.char", p: { ch } }, i);
  }
  out.push({ k: "end", v: "", pos: src.length });
  return out;
}

export function parseExpr(src: string): Ast {
  if (src.length > MAX_LEN) throw new ExprError({ k: "expr.err.long", p: { max: MAX_LEN } }, MAX_LEN);
  const toks = lex(src);
  let i = 0, nodes = 0;
  const peek = () => toks[i]!;
  const isOp = (v: string) => peek().k === "op" && peek().v === v;
  const isWord = (v: string) => peek().k === "id" && peek().v === v;
  const node = <T extends Ast>(a: T): T => { if (++nodes > MAX_NODES) throw new ExprError({ k: "expr.err.big", p: { max: MAX_NODES } }, peek().pos); return a; };
  const expect = (v: string) => { if (!isOp(v)) throw new ExprError({ k: "expr.err.expected", p: { what: v } }, peek().pos); i++; };
  const bin = (next: () => Ast, ops: string[], words: string[], d: number): Ast => {
    let a = next();
    for (;;) {
      const t = peek();
      const op = t.k === "op" && ops.includes(t.v) ? t.v : t.k === "id" && words.includes(t.v) ? t.v : null;
      if (!op) return a;
      i++;
      a = node({ t: "bin", op: op === "&&" ? "and" : op === "||" ? "or" : op, a, b: next() });
      if (d > MAX_DEPTH) throw new ExprError({ k: "expr.err.deep" }, t.pos);
    }
  };
  const or = (d: number): Ast => bin(() => and(d + 1), ["||"], ["or"], d);
  const and = (d: number): Ast => bin(() => not(d + 1), ["&&"], ["and"], d);
  const not = (d: number): Ast => {
    if (d > MAX_DEPTH) throw new ExprError({ k: "expr.err.deep" }, peek().pos);
    if (isOp("!") || isWord("not")) { i++; return node({ t: "un", op: "not", a: not(d + 1) }); }
    return cmp(d + 1);
  };
  const cmp = (d: number): Ast => bin(() => add(d + 1), ["==", "!=", "<", "<=", ">", ">="], ["in"], d);
  const add = (d: number): Ast => bin(() => mul(d + 1), ["+", "-"], [], d);
  const mul = (d: number): Ast => bin(() => unary(d + 1), ["*", "/", "%"], [], d);
  const unary = (d: number): Ast => {
    if (d > MAX_DEPTH) throw new ExprError({ k: "expr.err.deep" }, peek().pos);
    if (isOp("-")) { i++; return node({ t: "un", op: "-", a: unary(d + 1) }); }
    return primary(d + 1);
  };
  const primary = (d: number): Ast => {
    const t = peek();
    if (d > MAX_DEPTH) throw new ExprError({ k: "expr.err.deep" }, t.pos);
    if (t.k === "num") { i++; return node({ t: "num", v: Number(t.v) }); }
    if (t.k === "str") { i++; return node({ t: "str", v: t.v }); }
    if (isOp("(")) { i++; const e = or(d + 1); expect(")"); return e; }
    if (isOp("[")) {
      i++;
      const items: Ast[] = [];
      while (!isOp("]")) { items.push(or(d + 1)); if (isOp(",")) i++; else break; }
      expect("]");
      return node({ t: "list", items });
    }
    if (t.k === "id") {
      i++;
      if (isOp("(")) {
        const spec = FNS[t.v];
        if (!spec) throw new ExprError({ k: "expr.err.fn", p: { fn: t.v, list: Object.keys(FNS).join(", ") } }, t.pos);
        i++;
        const args: Ast[] = [];
        while (!isOp(")")) { args.push(or(d + 1)); if (isOp(",")) i++; else break; }
        expect(")");
        if (args.length < spec.min || args.length > spec.max) throw new ExprError({ k: "expr.err.args", p: { fn: t.v, min: spec.min, max: spec.max } }, t.pos);
        return node({ t: "call", fn: t.v, args });
      }
      if (t.v === "true" || t.v === "false") return node({ t: "num", v: t.v === "true" ? 1 : 0 });
      if (!VARS.has(t.v)) throw new ExprError({ k: "expr.err.var", p: { name: t.v, near: closest(t.v) } }, t.pos);
      return node({ t: "var", name: t.v });
    }
    throw new ExprError({ k: "expr.err.unexpected", p: { what: t.k === "end" ? "…" : t.v } }, t.pos);
  };
  const ast = or(0);
  if (peek().k !== "end") throw new ExprError({ k: "expr.err.unexpected", p: { what: peek().v } }, peek().pos);
  return ast;
}

const closest = (name: string): string => {
  let best = "order.price", score = 99;
  for (const v of EXPR_VARS) {
    const d = lev(name, v);
    if (d < score) { score = d; best = v; }
  }
  return best;
};
function lev(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)] as number[]);
  for (let j = 1; j <= b.length; j++) dp[0]![j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) dp[i]![j] = Math.min(dp[i - 1]![j]! + 1, dp[i]![j - 1]! + 1, dp[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length]![b.length]!;
}

const cache = new Map<string, Ast>();
/** Parse once, reuse. Throws ExprError. */
export function compileExpr(src: string): Ast {
  let a = cache.get(src);
  if (!a) { a = parseExpr(src); if (cache.size > 500) cache.clear(); cache.set(src, a); }
  return a;
}
/** For validators: null when fine, else the error with its position. */
export function checkExpr(src: string): ExprError | null {
  try { parseExpr(src); return null; } catch (e) { return e instanceof ExprError ? e : new ExprError({ k: "expr.err.unexpected", p: { what: "?" } }, 0); }
}

const truthy = (v: Value) => (typeof v === "number" ? v !== 0 : typeof v === "boolean" ? v : typeof v === "string" ? v !== "" : v.length > 0);
const toNum = (v: Value): number => (typeof v === "number" ? v : typeof v === "boolean" ? (v ? 1 : 0) : Number(v) || 0);

/** Evaluates with a variable lookup. Unknown values read as 0. Throws ExprError("expr.err.steps") when the step budget is exceeded. */
export function evalExpr(ast: Ast, get: (name: string) => Value | undefined): Value {
  let steps = 0;
  const ev = (a: Ast): Value => {
    if (++steps > MAX_STEPS) throw new ExprError({ k: "expr.err.steps" }, 0);
    switch (a.t) {
      case "num": return a.v;
      case "str": return a.v;
      case "var": return get(a.name) ?? 0;
      case "list": return a.items.map((x) => ev(x) as number | string);
      case "un": return a.op === "-" ? -toNum(ev(a.a)) : !truthy(ev(a.a));
      case "call": {
        const v = a.args.map((x) => ev(x));
        if (a.fn === "if") return truthy(v[0]!) ? v[1]! : v[2]!;
        const n = v.map(toNum);
        switch (a.fn) {
          case "min": return Math.min(...n);
          case "max": return Math.max(...n);
          case "floor": return Math.floor(n[0]!);
          case "ceil": return Math.ceil(n[0]!);
          case "abs": return Math.abs(n[0]!);
          default: { const f = 10 ** (n[1] ?? 0); return Math.round(n[0]! * f) / f; }
        }
      }
      case "bin": {
        if (a.op === "and") return truthy(ev(a.a)) && truthy(ev(a.b));
        if (a.op === "or") return truthy(ev(a.a)) || truthy(ev(a.b));
        const x = ev(a.a), y = ev(a.b);
        if (a.op === "in") return Array.isArray(y) ? y.some((e) => e === x || (typeof e === "number" && typeof x === "number" && e === x)) : x === y;
        if (a.op === "==") return x === y || (typeof x !== "object" && typeof y !== "object" && toNum(x) === toNum(y) && typeof x !== "string" && typeof y !== "string");
        if (a.op === "!=") return !(x === y || (typeof x !== "string" && typeof y !== "string" && toNum(x) === toNum(y)));
        const p = toNum(x), q = toNum(y);
        switch (a.op) {
          case "+": return p + q;
          case "-": return p - q;
          case "*": return p * q;
          case "/": return q === 0 ? 0 : p / q;
          case "%": return q === 0 ? 0 : p % q;
          case "<": return p < q;
          case "<=": return p <= q;
          case ">": return p > q;
          default: return p >= q;
        }
      }
    }
  };
  return ev(ast);
}
export const exprNumber = (v: Value) => toNum(v);
export const exprTruthy = truthy;
