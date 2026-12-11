"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */

// Form editor for a SkyPlan file: structure, volume, products and payout rules. Every change rewrites the JSON text, so the form,
// the raw JSON editor and the preview are always the same plan.
import { Plus, Trash2 } from "lucide-react";
import { Input, Select } from "@/components/ui/Form";
import { LiquidToggle } from "@/components/ui/LiquidGlass";
import { cn } from "@/lib/utils";
import type { SkyPlan } from "../engine/planfile";
import { useT } from "../i18n";
import { Num } from "./ParamEditor";

type O = Record<string, any>;
const EVENTS = ["join", "order", "renewal", "repeat", "cycle_close", "rank_up", "milestone"];
const clean = (o: O) => { for (const k of Object.keys(o)) if (o[k] === undefined || (typeof o[k] === "object" && o[k] !== null && !Array.isArray(o[k]) && !Object.keys(o[k]).length)) delete o[k]; return o; };

function Box({ title, children, tone = "border-line" }: { title: string; children: React.ReactNode; tone?: string }) {
  return <section className={cn("rounded-3xl border-2 bg-white p-4", tone)}><h4 className="mb-3 font-display text-[16px] font-extrabold">{title}</h4>{children}</section>;
}
const L = ({ t, children }: { t: string; children: React.ReactNode }) => <label className="block text-[12.5px] font-bold">{t}<div className="mt-1 font-normal">{children}</div></label>;
const Tog = ({ v, on, label }: { v: boolean; on: (b: boolean) => void; label: string }) => <div className="flex min-h-11 items-center justify-between gap-3 rounded-xl bg-mist px-3 text-[13px] font-bold">{label}<LiquidToggle checked={v} onChange={on} label={label} /></div>;

/** "unlimited" or a whole number (legs, depth). */
function Cap({ v, on }: { v: unknown; on: (v: number | "unlimited") => void }) {
  const { t } = useT();
  const inf = v === "unlimited";
  return (
    <div className="flex items-center gap-2">
      <Num className="w-[90px]" value={inf ? 99 : Number(v) || 1} min={1} max={9999} onChange={on} />
      <button type="button" onClick={() => on(inf ? 3 : "unlimited")} className={cn("h-11 rounded-full border-2 px-3 text-[12.5px] font-bold", inf ? "border-brand bg-brand text-white" : "border-line")}>∞ {t("sk.unlimited")}</button>
    </div>
  );
}

export function PlanFileEditor({ file, apply }: { file: SkyPlan; apply: (fn: (f: O) => void) => void }) {
  const { t } = useT();
  const f = file as O;
  const st: O = f.structure ?? {};
  const vol: O = f.volume ?? {};
  const legs = st.legs ?? 2;
  const nLegs = legs === "none" ? 0 : Number(legs);
  const offers: O[] = f.offers ?? [];
  const rules: O[] = f.rules ?? [];
  const set = (path: string[], v: unknown) => apply((x) => { let o = x; path.slice(0, -1).forEach((k) => (o = o[k] ??= {})); const last = path[path.length - 1]!; if (v === undefined || v === "") delete o[last]; else o[last] = v; });
  const ruleSet = (i: number, fn: (r: O) => void) => apply((x) => { x.rules ??= []; fn(x.rules[i]); });
  const whoKind = (w: any) => (typeof w === "string" ? w : w.line ? "line" : w.leg ? "leg" : "rank");
  const num = (v: unknown) => Number(v) || 0;

  return (
    <div className="space-y-4">
      <Box title={t("sk.f.name")}><Input value={f.name ?? ""} maxLength={120} onChange={(e) => set(["name"], e.target.value)} /></Box>

      <Box title={t("sk.f.structure")} tone="border-sky-200">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <L t={t("sk.legs")}>
            <Select value={String(legs)} onChange={(e) => set(["structure", "legs"], e.target.value === "none" ? "none" : Number(e.target.value))}>
              <option value="none">{t("sk.legs.none")}</option><option value="1">{t("sk.legs.1")}</option><option value="2">{t("sk.legs.2")}</option><option value="3">{t("sk.legs.3")}</option>
            </Select>
          </L>
          {Array.from({ length: nLegs }, (_, i) => (
            <L key={i} t={t("sk.legWidth", { n: i + 1 })}><Cap v={st.legWidth?.[i] ?? 1} on={(v) => apply((x) => { const w = [...(x.structure?.legWidth ?? Array(nLegs).fill(1))]; while (w.length < nLegs) w.push(1); w[i] = v; (x.structure ??= {}).legWidth = w; })} /></L>
          ))}
          <L t={t("sk.depth")}><Cap v={st.maxDepth ?? "unlimited"} on={(v) => set(["structure", "maxDepth"], v)} /></L>
          <L t={t("sk.placement")}>
            <Select value={st.placement ?? "breadth"} onChange={(e) => set(["structure", "placement"], e.target.value)}>
              {["breadth", "extreme", "balance", "manual", "custom"].map((p) => <option key={p} value={p}>{t(`sk.pl.${p}`)}</option>)}
            </Select>
          </L>
          <L t={t("sk.overflow")}>
            <Select value={st.overflow ?? "spill"} onChange={(e) => set(["structure", "overflow"], e.target.value)}><option value="spill">{t("sk.of.spill")}</option><option value="reject">{t("sk.of.reject")}</option></Select>
          </L>
        </div>
        <h5 className="mb-2 mt-4 text-[13px] font-extrabold">{t("sk.look")}</h5>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <L t={t("sk.orientation")}>
            <Select value={st.display?.orientation ?? "down"} onChange={(e) => set(["structure", "display", "orientation"], e.target.value)}><option value="down">{t("sk.or.down")}</option><option value="up">{t("sk.or.up")}</option></Select>
          </L>
          <L t={t("sk.levelsDown")}>
            <div className="flex items-center gap-2"><Num className="w-[90px]" value={typeof st.visibility?.levelsDown === "number" ? st.visibility.levelsDown : 0} min={0} max={99} onChange={(v) => set(["structure", "visibility", "levelsDown"], v)} />
              <button type="button" onClick={() => set(["structure", "visibility", "levelsDown"], "all")} className={cn("h-11 rounded-full border-2 px-3 text-[12.5px] font-bold", (st.visibility?.levelsDown ?? "all") === "all" ? "border-brand bg-brand text-white" : "border-line")}>{t("sk.all")}</button></div>
          </L>
          <div className="space-y-2">
            <Tog v={st.visibility?.showNames !== false} on={(b) => set(["structure", "visibility", "showNames"], b)} label={t("sk.showNames")} />
            <Tog v={st.visibility?.showVolumes !== false} on={(b) => set(["structure", "visibility", "showVolumes"], b)} label={t("sk.showVolumes")} />
          </div>
          {Array.from({ length: Math.min(3, Math.max(nLegs, 2)) }, (_, i) => (
            <L key={i} t={t("sk.legColor", { n: i + 1 })}>
              <input type="color" value={st.display?.legColors?.[i] ?? ["#0ea5e9", "#f97316", "#8b5cf6"][i]} onChange={(e) => apply((x) => { const c = [...(x.structure?.display?.legColors ?? ["#0ea5e9", "#f97316", "#8b5cf6"])]; c[i] = e.target.value; ((x.structure ??= {}).display ??= {}).legColors = c.slice(0, 3); })} className="h-11 w-full rounded-xl border border-line bg-white p-1" />
            </L>
          ))}
        </div>
      </Box>

      <Box title={t("sk.f.volume")} tone="border-orange-200">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <L t={t("sk.basis")}>
            <Select value={vol.basis ?? "pv"} onChange={(e) => set(["volume", "basis"], e.target.value)}>{["pv", "price", "binaryValue", "count", "expr"].map((b) => <option key={b} value={b}>{t(`sk.basis.${b}`)}</option>)}</Select>
          </L>
          {vol.basis === "expr" && <L t={t("sk.expr")}><Input value={vol.expr ?? ""} onChange={(e) => set(["volume", "expr"], e.target.value)} /></L>}
          <L t={t("sk.pairRatios")}><Input value={(vol.pairRatios ?? []).join(", ")} placeholder="1:2, 1:1" onChange={(e) => set(["volume", "pairRatios"], e.target.value.split(",").map((x) => x.trim()).filter(Boolean))} /></L>
          <L t={t("sk.firstDouble")}>
            <Select value={vol.firstPairDouble ?? ""} onChange={(e) => set(["volume", "firstPairDouble"], e.target.value)}><option value="">-</option><option value="stronger">{t("sk.fd.stronger")}</option><option value="weaker">{t("sk.fd.weaker")}</option></Select>
          </L>
          <L t={t("sk.payPct")}><Num value={num(vol.pay?.pct)} min={0} max={100} step={0.5} suffix="%" onChange={(v) => set(["volume", "pay", "pct"], v)} /></L>
          <L t={t("sk.payFixed")}><Num value={num(vol.pay?.fixed)} min={0} step={10} suffix="₹" onChange={(v) => set(["volume", "pay", "fixed"], v || undefined)} /></L>
          <L t={t("sk.carry")}>
            <Select value={vol.carry ?? "forever"} onChange={(e) => set(["volume", "carry"], e.target.value)}><option value="forever">{t("sk.carry.forever")}</option><option value="limited">{t("sk.carry.limited")}</option><option value="none">{t("sk.carry.none")}</option></Select>
          </L>
          {Array.from({ length: Math.max(nLegs, 2) }, (_, i) => (
            <L key={i} t={t("sk.legMin", { n: i + 1 })}><Num value={num(vol.legMin?.[i])} min={0} step={100} onChange={(v) => apply((x) => { const m = [...(x.volume?.legMin ?? [])]; while (m.length < Math.max(nLegs, 2)) m.push(0); m[i] = v; (x.volume ??= {}).legMin = m; })} /></L>
          ))}
          <L t={t("sk.reqLeft")}><Num value={num(vol.requireDirects?.left)} min={0} max={100} onChange={(v) => set(["volume", "requireDirects", "left"], v)} /></L>
          <L t={t("sk.reqRight")}><Num value={num(vol.requireDirects?.right)} min={0} max={100} onChange={(v) => set(["volume", "requireDirects", "right"], v)} /></L>
        </div>
      </Box>

      <Box title={t("sk.f.offers")} tone="border-emerald-200">
        <div className="space-y-3">
          {offers.map((o, i) => (
            <div key={i} className="rounded-2xl border-2 border-emerald-100 bg-emerald-50/40 p-3">
              <div className="mb-2 flex items-center gap-2">
                <Input className="max-w-[240px] font-bold" value={o.name} maxLength={120} onChange={(e) => apply((x) => { x.offers[i].name = e.target.value; })} />
                <span className="text-[12px] text-muted">id</span>
                <Input className="w-[110px]" value={o.id} maxLength={40} onChange={(e) => apply((x) => { const old = x.offers[i].id; x.offers[i].id = e.target.value; for (const r of x.rules ?? []) { if (r.products) r.products = r.products.map((p: string) => (p === old ? e.target.value : p)); if (r.amount?.table && old in r.amount.table) { r.amount.table[e.target.value] = r.amount.table[old]; delete r.amount.table[old]; } } })} />
                <button type="button" aria-label={t("rc.remove")} onClick={() => apply((x) => x.offers.splice(i, 1))} className="ml-auto grid size-10 place-items-center rounded-full text-muted hover:bg-white hover:text-sale"><Trash2 className="size-4" /></button>
              </div>
              <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-4">
                {([["price", "sk.o.price", 50], ["pv", "sk.o.pv", 50], ["binaryValue", "sk.o.binary", 50], ["directIncome", "sk.o.direct", 10], ["spillIncome", "sk.o.spill", 10], ["pairPayout", "sk.o.pair", 10], ["repurchasePct", "sk.o.repeat", 0.5]] as const).map(([k, lab, step]) => (
                  <L key={k} t={t(lab)}><Num value={num(o[k])} min={0} step={step} suffix={k === "repurchasePct" ? "%" : "₹"} onChange={(v) => apply((x) => { if (v === 0 && k !== "price") delete x.offers[i][k]; else x.offers[i][k] = v; })} /></L>
                ))}
                <L t={t("sk.o.kind")}>
                  <Select value={o.kind ?? "product"} onChange={(e) => apply((x) => { x.offers[i].kind = e.target.value; })}>{["joining_pack", "subscription", "product", "free_join"].map((k) => <option key={k} value={k}>{k.replace("_", " ")}</option>)}</Select>
                </L>
                <L t={t("sk.o.levels")}><Input value={(o.levelPcts ?? []).join(", ")} placeholder="10, 5, 3" onChange={(e) => apply((x) => { const l = e.target.value.split(",").map((y) => Number(y.trim())).filter((y) => Number.isFinite(y)); if (l.length) x.offers[i].levelPcts = l; else delete x.offers[i].levelPcts; })} /></L>
              </div>
            </div>
          ))}
          <button type="button" onClick={() => apply((x) => { (x.offers ??= []).push({ id: `p${(x.offers.length ?? 0) + 1}`, name: `Product ${(x.offers.length ?? 0) + 1}`, kind: "product", price: 1000, pv: 1000 }); })} className="inline-flex h-11 items-center gap-1.5 rounded-full border-2 border-dashed border-brand/60 px-4 text-[13px] font-bold text-brand"><Plus className="size-4" /> {t("sk.o.add")}</button>
        </div>
      </Box>

      <Box title={t("sk.f.rules")} tone="border-violet-200">
        <p className="mb-3 text-[12.5px] text-muted">{t("sk.rulesHelp")}</p>
        <div className="space-y-3">
          {rules.map((r, i) => {
            const am: O = r.amount ?? {};
            const mode = am.levels ? "levels" : am.table ? "table" : am.pct !== undefined && am.fixed === undefined ? "pct" : "fixed";
            const wk = whoKind(r.who);
            return (
              <div key={i} className="rounded-2xl border-2 border-violet-100 bg-violet-50/40 p-3">
                <div className="mb-2 flex items-center gap-2">
                  <span className="grid size-8 place-items-center rounded-full bg-violet-500 text-[12px] font-extrabold text-white">{i + 1}</span>
                  <Input className="max-w-[260px] font-bold" value={r.name ?? ""} placeholder={r.id} onChange={(e) => ruleSet(i, (y) => { y.name = e.target.value; })} />
                  <button type="button" aria-label={t("rc.remove")} onClick={() => apply((x) => x.rules.splice(i, 1))} className="ml-auto grid size-10 place-items-center rounded-full text-muted hover:bg-white hover:text-sale"><Trash2 className="size-4" /></button>
                </div>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  <L t={t("sk.r.on")}><Select value={r.on} onChange={(e) => ruleSet(i, (y) => { y.on = e.target.value; })}>{EVENTS.map((ev) => <option key={ev} value={ev}>{t(`sk.on.${ev}`)}</option>)}</Select></L>
                  <L t={t("sk.r.who")}>
                    <Select value={wk} onChange={(e) => ruleSet(i, (y) => { const k = e.target.value; y.who = k === "line" ? { line: "sponsor", levels: 3 } : k === "leg" ? { leg: "left" } : k === "rank" ? { rank: 1 } : k; })}>
                      {["sponsor", "self", "buyer", "placement_parent", "line", "leg", "rank"].map((w) => <option key={w} value={w}>{t(`sk.who.${w}`)}</option>)}
                    </Select>
                  </L>
                  {wk === "line" && <>
                    <L t={t("sk.r.line")}><Select value={r.who.line} onChange={(e) => ruleSet(i, (y) => { y.who.line = e.target.value; })}><option value="sponsor">{t("sk.line.sponsor")}</option><option value="placement">{t("sk.line.placement")}</option></Select></L>
                    <L t={t("sk.r.levels")}><Cap v={r.who.levels ?? 1} on={(v) => ruleSet(i, (y) => { y.who.levels = v === "unlimited" ? "all" : v; })} /></L>
                  </>}
                  {wk === "leg" && <L t={t("sk.r.leg")}><Select value={r.who.leg} onChange={(e) => ruleSet(i, (y) => { y.who.leg = e.target.value; })}><option value="left">{t("leg.left")}</option><option value="middle">{t("sk.mid")}</option><option value="right">{t("leg.right")}</option></Select></L>}
                  {wk === "rank" && <L t={t("sk.r.rank")}><Num value={r.who.rank} min={1} max={12} onChange={(v) => ruleSet(i, (y) => { y.who.rank = v; })} /></L>}
                  <L t={t("sk.r.amount")}>
                    <Select value={mode} onChange={(e) => ruleSet(i, (y) => { const m = e.target.value; y.amount = m === "levels" ? { levels: [{ pct: 10 }, { pct: 5 }, { pct: 3 }], of: am.of ?? "price" } : m === "table" ? { table: Object.fromEntries(offers.map((o2) => [o2.id, 100])) } : m === "pct" ? { pct: 5, of: am.of ?? "price" } : { fixed: 100 }; })}>
                      <option value="fixed">{t("sk.am.fixed")}</option><option value="pct">{t("sk.am.pct")}</option><option value="table">{t("sk.am.table")}</option><option value="levels">{t("sk.am.levels")}</option>
                    </Select>
                  </L>
                  {mode === "fixed" && <L t="₹"><Num value={num(am.fixed)} min={0} step={10} suffix="₹" onChange={(v) => ruleSet(i, (y) => { y.amount = { fixed: v }; })} /></L>}
                  {mode === "pct" && <><L t="%"><Num value={num(am.pct)} min={0} max={1000} step={0.5} suffix="%" onChange={(v) => ruleSet(i, (y) => { y.amount.pct = v; })} /></L><L t={t("sk.am.of")}><Input value={am.of ?? "price"} onChange={(e) => ruleSet(i, (y) => { y.amount.of = e.target.value; })} /></L></>}
                </div>
                {mode === "table" && (
                  <div className="mt-2 overflow-x-auto rounded-xl bg-white p-2"><table className="w-full text-[13px]"><tbody>
                    {offers.map((o2) => <tr key={o2.id}><td className="py-1 pr-3 font-semibold">{o2.name}</td><td className="w-[130px] py-1"><Num value={num(am.table?.[o2.id])} min={0} step={10} suffix="₹" onChange={(v) => ruleSet(i, (y) => { y.amount.table[o2.id] = v; })} /></td></tr>)}
                  </tbody></table></div>
                )}
                {mode === "levels" && (
                  <div className="mt-2 space-y-1.5 rounded-xl bg-white p-2">
                    {(am.levels ?? []).map((lv: O, j: number) => (
                      <div key={j} className="flex items-center gap-2">
                        <span className="grid h-10 min-w-[72px] place-items-center rounded-xl bg-violet-500 text-[12px] font-extrabold text-white">{t("rc.level", { n: j + 1 })}</span>
                        <div className="inline-flex rounded-full bg-mist p-0.5">{(["pct", "fixed"] as const).map((k) => <button key={k} type="button" onClick={() => ruleSet(i, (y) => { y.amount.levels[j] = { [k]: lv.pct ?? lv.fixed ?? 0 }; })} className={cn("h-9 min-w-10 rounded-full px-3 text-[14px] font-extrabold", (k === "pct" ? lv.pct !== undefined : lv.fixed !== undefined) ? "bg-brand text-white" : "text-muted")}>{k === "pct" ? "%" : "₹"}</button>)}</div>
                        <Num className="w-[110px]" value={num(lv.pct ?? lv.fixed)} min={0} step={0.5} onChange={(v) => ruleSet(i, (y) => { y.amount.levels[j] = lv.fixed !== undefined ? { fixed: v } : { pct: v }; })} />
                        <button type="button" aria-label={t("rc.remove")} onClick={() => ruleSet(i, (y) => y.amount.levels.splice(j, 1))} className="grid size-9 place-items-center rounded-full text-muted hover:text-sale"><Trash2 className="size-4" /></button>
                      </div>
                    ))}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button type="button" onClick={() => ruleSet(i, (y) => y.amount.levels.push({ ...(y.amount.levels.at(-1) ?? { pct: 1 }) }))} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-brand px-4 text-[13px] font-bold text-white"><Plus className="size-4" /> {t("rc.addLevel")}</button>
                      <Tog v={!!am.repeatLast} on={(b) => ruleSet(i, (y) => { y.amount.repeatLast = b || undefined; })} label={t("rc.unlimited")} />
                      <L t={t("sk.am.of")}><Input value={am.of ?? "price"} onChange={(e) => ruleSet(i, (y) => { y.amount.of = e.target.value; })} /></L>
                    </div>
                  </div>
                )}
                <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  <L t={t("sk.r.if")}><Input value={r.if ?? ""} placeholder="buyer.directIndex >= 3" onChange={(e) => ruleSet(i, (y) => { if (e.target.value) y.if = e.target.value; else delete y.if; })} /></L>
                  <L t={t("rc.gate")}>
                    <Select value={r.gate?.requires ?? "none"} onChange={(e) => ruleSet(i, (y) => { if (e.target.value === "none") delete y.gate; else y.gate = { ...(y.gate ?? {}), requires: e.target.value, hold: y.gate?.hold ?? true }; })}>
                      <option value="none">{t("rc.gate.none")}</option><option value="pair_made">{t("rc.gate.pair")}</option><option value="legs_directs">{t("rc.gate.legs", { n: r.gate?.directs ?? 1 })}</option><option value="rank">{t("rc.gate.rank", { n: r.gate?.rank ?? 1 })}</option>
                    </Select>
                  </L>
                  <Tog v={!!r.directOnly} on={(b) => ruleSet(i, (y) => { y.directOnly = b || undefined; })} label={t("sk.r.directOnly")} />
                  <L t={t("sk.r.after")}><Num value={num(r.nthDirect?.atLeast)} min={0} max={99} onChange={(v) => ruleSet(i, (y) => { if (v) y.nthDirect = { ...(y.nthDirect ?? {}), atLeast: v }; else if (y.nthDirect) { delete y.nthDirect.atLeast; if (!Object.keys(y.nthDirect).length) delete y.nthDirect; } })} /></L>
                </div>
                {offers.length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span className="text-[12px] font-bold text-muted">{t("sk.r.products")}</span>
                    {offers.map((o2) => { const on = !r.products || r.products.includes(o2.id); return <button key={o2.id} type="button" onClick={() => ruleSet(i, (y) => { const cur: string[] = y.products ?? offers.map((p) => p.id); const next = on ? cur.filter((p) => p !== o2.id) : [...cur, o2.id]; if (next.length === offers.length || !next.length) delete y.products; else y.products = next; })} className={cn("h-9 rounded-full border-2 px-3 text-[12.5px] font-bold", on ? "border-violet-500 bg-violet-500 text-white" : "border-line text-muted")}>{o2.name}</button>; })}
                  </div>
                )}
              </div>
            );
          })}
          <button type="button" onClick={() => apply((x) => { (x.rules ??= []).push({ id: `rule${x.rules.length + 1}`, name: "New rule", on: "join", who: "sponsor", amount: { fixed: 100 } }); })} className="inline-flex h-11 items-center gap-1.5 rounded-full border-2 border-dashed border-brand/60 px-4 text-[13px] font-bold text-brand"><Plus className="size-4" /> {t("sk.r.add")}</button>
        </div>
      </Box>
    </div>
  );
}
export { clean };
