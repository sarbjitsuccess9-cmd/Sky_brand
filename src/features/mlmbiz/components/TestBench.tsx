"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, Redo2, Sparkles, Trash2, TriangleAlert, Undo2, UserPlus, Users, XCircle } from "lucide-react";
import { Select } from "@/components/ui/Form";
import { cn } from "@/lib/utils";
import { matrixWidth, simulate, structureOf } from "../engine/evaluate";
import type { Plan, Side } from "../engine/types";
import { checkExpectation, hasCycleMode, compLabel, offerMeta, demoOffers, joinable, warningsFor, whyZero, type DemoOffer } from "../ui/bench";
import { Genealogy, Legend, type GNode } from "../ui/genealogy";
import { Hint, SustainMeter } from "../ui/kit";
import { NAMES, SLOTS, healthFromResult, inr } from "../ui/model";
import { useT } from "../i18n";
import { Num } from "./ParamEditor";

type BNode = GNode & { qty: number };
type Hist = { past: BNode[][]; cur: BNode[]; future: BNode[][] };
const SIDEWORD: Record<string, string> = { L: "left", R: "right", M: "middle" };

/** Live test bench: add demo members under whoever you like, pick what they buy, and see every payout instantly. */
export function TestBench({ plan, fallback }: { plan: Plan; fallback: DemoOffer[] }) {
  const { t, msg: rm } = useT();
  const cl = (c: Plan["components"][number]) => (c.type === "extra" ? compLabel(c) : rm({ k: `comp.${c.type}` }));
  const offers = useMemo(() => demoOffers(plan, fallback), [plan, fallback]);
  const buyable = useMemo(() => joinable(offers), [offers]);
  const sp = plan.structure;
  const st = structureOf(plan);
  // the plan file can say how many legs there are and how many members each leg takes (a number or "unlimited")
  const legs = sp?.legs === 1 ? 1 : sp?.legs === 3 ? 3 : sp?.legs === 2 ? 2 : sp?.legs === "none" ? 0 : null;
  const fixed = legs === 2 ? SLOTS.binary : legs === 3 ? SLOTS.trinary : legs === 1 || legs === 0 ? undefined : SLOTS[st];
  const capOf = (key: Side): number => { const w = sp?.legWidth?.[key === "L" ? 0 : key === "M" ? 1 : fixed && fixed.length === 3 ? 2 : 1]; return w === undefined ? 1 : w === "unlimited" ? 99999 : Number(w) || 1; };
  const lineW = legs === 1 ? (sp?.legWidth?.[0] === "unlimited" ? 99 : Number(sp?.legWidth?.[0] ?? 1) || 1) : null;
  const autoW = lineW ?? (st === "matrix" ? matrixWidth(plan) : st === "line" ? 1 : 3);
  const limit = lineW ?? (st === "matrix" ? matrixWidth(plan) : st === "line" ? 1 : 99);
  const money = plan.volume?.basis === "price" || plan.volume?.basis === "binaryValue";
  const view = { up: sp?.display?.orientation === "up", colors: sp?.display?.legColors, maxLevels: typeof sp?.visibility?.levelsDown === "number" ? sp.visibility.levelsDown : undefined, showNames: sp?.visibility?.showNames, showVolumes: sp?.visibility?.showVolumes, money };

  const mkNode = (id: number, o: DemoOffer, qty: number, parentId: number | null, sponsorId: number | null, side: Side | null, seq: number): BNode => ({
    id, parentId, sponsorId, side, seq, pv: o.pv * qty, repv: 0, name: NAMES[id - 1] ?? `M${id}`, offerId: o.id, label: qty > 1 ? `${o.name} x${qty}` : o.name, price: o.price * qty, qty, meta: offerMeta(o),
  });
  const [h, setH] = useState<Hist>(() => {
    const o = buyable[0]!;
    const root = mkNode(1, o, 1, null, null, null, 0);
    const a = mkNode(2, o, 1, 1, 1, fixed ? fixed[0]!.key : null, 1);
    const b = mkNode(3, o, 1, 1, 1, fixed ? fixed[1]!.key : null, 2);
    return { past: [], cur: [root, a, b], future: [] };
  });
  const nodes = h.cur;
  const commit = (cur: BNode[]) => setH((s) => ({ past: [...s.past.slice(-49), s.cur], cur, future: [] }));
  const undo = () => setH((s) => (s.past.length ? { past: s.past.slice(0, -1), cur: s.past[s.past.length - 1]!, future: [s.cur, ...s.future] } : s));
  const redo = () => setH((s) => (s.future.length ? { past: [...s.past, s.cur], cur: s.future[0]!, future: s.future.slice(1) } : s));

  const [parent, setParent] = useState<string>("auto");
  const [side, setSide] = useState<string>("auto");
  const [by, setBy] = useState<string>("same");
  const [offerId, setOfferId] = useState<string>(buyable[0]!.id);
  const [qty, setQty] = useState(1);
  const [sel, setSel] = useState<number | null>(1);
  const [fresh, setFresh] = useState<number | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [exp, setExp] = useState<{ id: number | null; v: number | null }>({ id: null, v: null });

  const res = useMemo(() => simulate(plan, nodes), [plan, nodes]);
  const health = useMemo(() => healthFromResult(plan, res), [plan, res]);
  const warns = useMemo(() => warningsFor(plan, res, nodes), [plan, res, nodes]);

  /** Finds a free spot. `from` starts the search under one member; `want` forces a side. */
  const spot = (list: BNode[], from: number | null, want: Side | null, sponsorId: number | null = null): { parentId: number; side: Side | null } | string => {
    const kids = (id: number) => list.filter((n) => n.parentId === id);
    // Extreme placement (default): straight down the chosen side — left of left of left… — until a slot is free.
    if (fixed && plan.rules.placeBy !== "breadth" && (want || from == null || sponsorId != null)) {
      let cur = from ?? sponsorId ?? 1;
      const count = (id: number, sd: Side) => { let c = 0; const walk = (x: number) => kids(x).forEach((k) => { if (k.side === sd) c++; walk(k.id); }); walk(id); return c; };
      const sd: Side = want ?? (count(cur, "L") <= count(cur, "R") ? "L" : "R");
      for (let guard = 0; guard < 5000; guard++) {
        const next = kids(cur).find((k) => k.side === sd);
        if (!next) return { parentId: cur, side: sd };
        cur = next.id;
      }
    }
    if (from == null && want && fixed) {
      // no member chosen but a side is: go down that side until a spot is free (the second "left" joins under the first)
      let cur = 1;
      for (let guard = 0; guard < 5000; guard++) {
        const same = kids(cur).filter((k) => k.side === want).sort((x, y) => x.seq - y.seq);
        if (same.length < capOf(want)) return { parentId: cur, side: want };
        cur = same[0]!.id;
      }
    }
    if (from != null && want && fixed) return kids(from).filter((k) => k.side === want).length >= capOf(want) ? "That leg is full. Pick another side or leave it on Auto." : { parentId: from, side: want };
    if (from != null && !fixed && kids(from).length >= limit) return "That member's row is full. Pick another member.";
    if (from != null && !fixed && parent !== "auto") return { parentId: from, side: null };
    const queue = [from ?? 1];
    for (let guard = 0; queue.length && guard < 5000; guard++) {
      const id = queue.shift()!;
      const k = kids(id).sort((a, b) => a.seq - b.seq);
      if (fixed) {
        const free = fixed.find((f) => k.filter((c) => c.side === f.key).length < capOf(f.key));
        if (free) return { parentId: id, side: free.key };
      } else if (k.length < autoW) return { parentId: id, side: null };
      queue.push(...k.map((c) => c.id));
    }
    return "No free spot was found.";
  };

  const addOne = (list: BNode[], o: DemoOffer, q: number, p: number | null, s: Side | null, sponsor: number | null): BNode[] | string => {
    const r = spot(list, p, s, sponsor);
    if (typeof r === "string") return r;
    const id = Math.max(...list.map((n) => n.id)) + 1;
    return [...list, mkNode(id, o, q, r.parentId, sponsor ?? r.parentId, r.side, Math.max(...list.map((n) => n.seq)) + 1)];
  };
  const theOffer = buyable.find((o) => o.id === offerId) ?? buyable[0]!;
  const pid = parent === "auto" ? null : Number(parent);
  const run = (next: BNode[] | string) => { if (typeof next === "string") return setMsg(next); setMsg(null); commit(next); setFresh(next[next.length - 1]!.id); };

  const addMember = () => run(addOne(nodes, theOffer, Math.max(1, qty), pid, side === "auto" || !fixed ? null : (side as Side), by === "same" ? null : Number(by)));
  const addPair = () => {
    let cur: BNode[] | string = nodes;
    for (let i = 0; i < 2 && typeof cur !== "string"; i++) cur = addOne(cur, theOffer, Math.max(1, qty), pid, fixed ? fixed[i]!.key : null, null);
    run(cur);
  };
  const addTen = () => {
    let cur: BNode[] | string = nodes;
    for (let i = 0; i < 10 && typeof cur !== "string"; i++) cur = addOne(cur, buyable[i % buyable.length]!, 1, null, null, null);
    run(cur);
  };
  const renew = () => {
    const who = sel ?? nodes[nodes.length - 1]!.id;
    const o = offers.find((x) => x.kind === "subscription") ?? theOffer;
    commit(nodes.map((n) => (n.id === who ? { ...n, repv: (n.repv ?? 0) + o.pv } : n)));
    setMsg(`${nodes.find((n) => n.id === who)?.name} renewed ${o.name} (${o.pv.toLocaleString("en-IN")} points).`);
  };
  const subtree = (id: number): number[] => [id, ...nodes.filter((n) => n.parentId === id).flatMap((k) => subtree(k.id))];
  const remove = (id: number) => { const gone = new Set(subtree(id)); commit(nodes.filter((n) => !gone.has(n.id)).map((n) => (n.sponsorId != null && gone.has(n.sponsorId) ? { ...n, sponsorId: n.parentId } : n))); setSel(1); };

  const selected = nodes.find((n) => n.id === sel) ?? nodes[0]!;
  const sm = res.members[selected.id];
  const myPayouts = res.payouts.filter((p) => p.memberId === selected.id && p.amount !== 0);
  const byComp = plan.components.filter((c) => c.type !== "rank_cap").map((c) => ({ c, lines: myPayouts.filter((p) => p.component === c.id) })).filter((x) => x.lines.length);
  const rankPay = myPayouts.filter((p) => !plan.components.some((c) => c.id === p.component));
  const expId = exp.id ?? selected.id;
  const chk = exp.v != null && res.members[expId] ? checkExpectation(plan, res.members[expId]!, exp.v) : null;
  const nm = (id: number) => nodes.find((n) => n.id === id)?.name ?? `#${id}`;

  const btn = "inline-flex h-11 items-center gap-1.5 rounded-full border-2 border-line bg-white px-4 text-[13.5px] font-bold hover:border-ink disabled:opacity-40";
  return (
    <div className="space-y-5">
      <div className="rounded-3xl border-2 border-brand/30 bg-gradient-to-br from-brand/5 to-white p-4">
        <p className="mb-3 flex items-center gap-2 font-display text-lg font-extrabold"><UserPlus className="size-5 text-brand" /> {t("b.add")}</p>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <label className="text-[12.5px] font-bold">{t("b.under")}
            <Select className="mt-1" value={parent} onChange={(e) => setParent(e.target.value)}>
              <option value="auto">{t("b.autoSpot")}</option>
              {nodes.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
            </Select>
          </label>
          <label className="text-[12.5px] font-bold">{t("b.side")}
            <Select className="mt-1" value={side} disabled={!fixed} onChange={(e) => setSide(e.target.value)}>
              <option value="auto">{fixed ? t("b.auto") : t("b.noSide")}</option>
              {fixed?.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
            </Select>
          </label>
          <label className="text-[12.5px] font-bold">{t("b.buys")}
            <Select className="mt-1" value={offerId} onChange={(e) => setOfferId(e.target.value)}>
              {buyable.map((o) => <option key={o.id} value={o.id}>{o.name} · {inr(o.price)} · {o.pv.toLocaleString("en-IN")} pts</option>)}
            </Select>
          </label>
          <label className="text-[12.5px] font-bold">{t("b.qty")}
            <Num className="mt-1" value={qty} min={1} max={50} onChange={setQty} />
          </label>
          <label className="text-[12.5px] font-bold">{t("b.by")}
            <Select className="mt-1" value={by} onChange={(e) => setBy(e.target.value)}>
              <option value="same">{t("b.above")}</option>
              {nodes.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
            </Select>
          </label>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button type="button" onClick={addMember} className="inline-flex h-12 items-center gap-2 rounded-full bg-brand px-6 text-[14.5px] font-bold text-white shadow-glow hover:bg-brand-600"><UserPlus className="size-4" /> {t("b.addBtn")}</button>
          <button type="button" onClick={addPair} className={btn}><Users className="size-4" /> {fixed ? t("b.pair") : t("b.two")}</button>
          <button type="button" onClick={addTen} className={btn}><Sparkles className="size-4" /> {t("b.ten")}</button>
          <button type="button" onClick={renew} className={btn}>{t("b.renew")}</button>
          <button type="button" onClick={undo} disabled={!h.past.length} className={btn}><Undo2 className="size-4" /> {t("b.undo")}</button>
          <button type="button" onClick={redo} disabled={!h.future.length} className={btn}><Redo2 className="size-4" /> {t("b.redo")}</button>
          <button type="button" onClick={() => { commit([nodes[0]!]); setSel(1); }} className={btn}><Trash2 className="size-4" /> {t("b.clear")}</button>
        </div>
        {msg && <p role="status" className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-[13px] font-semibold text-amber-900">{msg}</p>}
        <Hint>Pick who the new member is placed under, what they buy, and how many. The tree below updates at once: every card shows what they bought, what they earn and the points they are saving. Tap a card to see every rupee explained.</Hint>
      </div>

      <Legend />
      <div className="grid gap-4 xl:grid-cols-[1fr_380px]">
        <div className="min-w-0 space-y-4">
          <Genealogy view={view} nodes={nodes} members={res.members} showCycles={hasCycleMode(plan)} selected={selected.id} onSelect={(id) => { setSel(id); setParent(String(id)); }} fresh={fresh} />
          <div className="overflow-hidden rounded-3xl border-2 border-line bg-white">
            <p className="bg-ink px-4 py-2.5 text-[13px] font-extrabold text-white">{t("b.results", { n: nodes.length })}</p>
            <div className="max-h-72 overflow-auto">
              <table className="w-full min-w-[480px] text-left text-[13.5px]">
                <thead className="sticky top-0 bg-mist text-[11.5px] uppercase tracking-wide text-muted"><tr><th className="px-3 py-2">{t("b.member")}</th><th className="px-3 py-2">{t("b.bought")}</th><th className="px-3 py-2 text-right">{t("b.lr")}</th><th className="px-3 py-2 text-right">{t("b.saved")}</th><th className="px-3 py-2 text-right">{t("b.earned")}</th></tr></thead>
                <tbody>
                  {Object.values(res.members).sort((a, b) => b.total - a.total).map((m) => {
                    const n = nodes.find((x) => x.id === m.id);
                    return (
                      <tr key={m.id} onClick={() => setSel(m.id)} className={cn("cursor-pointer border-t border-line hover:bg-mist", m.id === selected.id && "bg-brand/5")}>
                        <td className="px-3 py-2 font-bold">{m.name}</td>
                        <td className="px-3 py-2 text-muted">{n?.label} {n?.price ? inr(n.price) : ""}</td>
                        <td className="px-3 py-2 text-right text-muted">{m.tL || m.tR ? <><b className="text-sky-600">{m.tL.toLocaleString("en-IN")}</b> / <b className="text-orange-600">{m.tR.toLocaleString("en-IN")}</b></> : "-"}</td>
                        <td className="px-3 py-2 text-right text-muted">{(m.L + m.M + m.R).toLocaleString("en-IN")}</td>
                        <td className={cn("px-3 py-2 text-right font-display font-extrabold", m.total > 0 ? "text-emerald-700" : "text-faint")}>{inr(m.total)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <aside className="space-y-3 xl:sticky xl:top-24 xl:max-h-[calc(100vh-7rem)] xl:self-start xl:overflow-y-auto xl:pr-1">
          <div className="rounded-2xl border-2 border-line bg-white p-4">
            <div className="flex items-baseline justify-between"><span className="text-[13px] font-semibold text-muted">{t("b.sales")}</span><b className="font-display text-xl">{res.sales.toLocaleString("en-IN")} <span className="text-[12px] font-semibold text-muted">pts</span></b></div>
            <div className="mt-1 flex items-baseline justify-between"><span className="text-[13px] font-semibold text-muted">{t("b.paid")}</span><b className="font-display text-xl text-emerald-700">{inr(res.totalPaid)}</b></div>
            <div className="mt-2 flex h-4 overflow-hidden rounded-full bg-mist"><div className="bg-sky-500" style={{ width: `${Math.max(0, 100 - Math.min(100, res.pct))}%` }} title="Kept by you" /><div className="bg-emerald-500" style={{ width: `${Math.min(100, res.pct)}%` }} title="Paid to members" /></div>
            <p className="mt-1 text-[11.5px] text-muted">{t("b.keep")}</p>
          </div>
          <SustainMeter h={health} />

          <div className="overflow-hidden rounded-3xl border-2 border-brand/30 bg-white">
            <p className="bg-gradient-to-r from-brand to-brand-600 px-4 py-2.5 font-display text-[15px] font-extrabold text-white">{t("b.explained", { name: selected.name })}</p>
            <div className="space-y-2.5 p-3.5 text-[13.5px]">
              <p>Bought <b>{selected.label ?? "nothing"}</b>{selected.price ? ` for ${inr(selected.price)}` : ""} ({selected.pv.toLocaleString("en-IN")} points{(selected.repv ?? 0) > 0 ? `, plus ${(selected.repv ?? 0).toLocaleString("en-IN")} repeat` : ""}).
                {selected.parentId != null && <> Placed under <b>{nm(selected.parentId)}</b>{selected.side ? ` on the ${SIDEWORD[selected.side]}` : ""}, invited by <b>{nm(selected.sponsorId ?? selected.parentId)}</b>.</>}</p>
              {sm && (
                <div className="flex flex-wrap gap-1.5 text-[11.5px] font-bold">
                  <span className={cn("rounded-full px-2 py-0.5", sm.active ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800")}>{sm.active ? "active" : "not active"}</span>
                  <span className="rounded-full bg-mist px-2 py-0.5">{sm.directs} directs</span>
                  {sm.rankNo > 0 && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-900">rank {sm.rankNo}</span>}
                  {sm.cycles > 0 && <span className="rounded-full bg-violet-100 px-2 py-0.5 text-violet-800">{sm.cycles} cycles</span>}
                  {(sm.L > 0 || sm.R > 0 || sm.M > 0) && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-900">carry L {sm.L} / R {sm.R}</span>}
                  {sm.flushed > 0 && <span className="rounded-full bg-rose-100 px-2 py-0.5 text-rose-800">{sm.flushed} expired</span>}
                </div>
              )}
              {byComp.map(({ c, lines }) => (
                <div key={c.id} className="rounded-2xl bg-mist p-2.5">
                  <p className="flex justify-between font-bold"><span>{cl(c)}</span><span className="text-emerald-700">{inr(lines.reduce((t, p) => t + p.amount, 0))}</span></p>
                  <ul className="mt-1 space-y-1">
                    {lines.slice(0, 12).map((p) => (
                      <li key={p.key} className="flex justify-between gap-2 text-[12.5px] text-muted"><span>{rm(p.noteMsg)}</span><b className="shrink-0 text-ink">{inr(p.amount)}</b></li>
                    ))}
                    {lines.length > 12 && <li className="text-[12px] text-muted">...and {lines.length - 12} more lines</li>}
                  </ul>
                </div>
              ))}
              {rankPay.map((p) => <p key={p.key} className="flex justify-between rounded-2xl bg-amber-50 p-2.5 text-[12.5px]"><span>{rm(p.noteMsg)}</span><b>{inr(p.amount)}</b></p>)}
              {!myPayouts.length && sm && (
                <div className="rounded-2xl bg-rose-50 p-2.5 text-[12.5px] text-rose-900">
                  <b>{t("b.zero")}</b>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4">{whyZero(plan, sm, nodes.some((n) => n.parentId === selected.id)).map((r) => <li key={r}>{r}</li>)}</ul>
                </div>
              )}
              <div className="flex flex-wrap gap-2 pt-1">
                <button type="button" onClick={renew} className="h-10 rounded-full bg-mist px-3.5 text-[12.5px] font-bold">{t("b.reorder")}</button>
                {selected.id !== 1 && <button type="button" onClick={() => remove(selected.id)} className="h-10 rounded-full bg-rose-50 px-3.5 text-[12.5px] font-bold text-rose-700">{t("b.remove", { name: selected.name })}</button>}
              </div>
            </div>
          </div>
        </aside>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-3xl border-2 border-violet-300 bg-violet-50/50 p-4">
          <p className="font-display text-lg font-extrabold">{t("b.right")}</p>
          <p className="mb-3 text-[13px] text-muted">{t("b.rightSub")}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-[12.5px] font-bold">{t("b.member")}
              <Select className="mt-1" value={String(expId)} onChange={(e) => setExp((x) => ({ ...x, id: Number(e.target.value) }))}>{nodes.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}</Select>
            </label>
            <label className="text-[12.5px] font-bold">{t("b.expect")}
              <Num className="mt-1" value={exp.v ?? 0} min={0} step={50} onChange={(v) => setExp((x) => ({ ...x, v }))} suffix="₹" />
            </label>
          </div>
          {chk && (
            <div className={cn("mt-3 rounded-2xl border-2 p-3 text-[13.5px]", chk.ok ? "border-emerald-300 bg-emerald-50" : "border-rose-300 bg-rose-50")}>
              <p className="flex items-center gap-2 font-bold">
                {chk.ok ? <><CheckCircle2 className="size-5 text-emerald-600" /> {t("b.match", { name: nm(expId), amt: inr(res.members[expId]!.total) })}</> : <><XCircle className="size-5 text-rose-600" /> {t("b.differs", { diff: inr(Math.abs(chk.diff)), name: nm(expId), amt: inr(res.members[expId]!.total), exp: inr(exp.v ?? 0) })}</>}
              </p>
              {chk.hints.length > 0 && <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[13px]">{chk.hints.map((t) => <li key={t}>{t}</li>)}</ul>}
            </div>
          )}
          {exp.v == null && <p className="mt-3 text-[12.5px] text-muted">{t("b.typeNum")}</p>}
        </div>
        <div className="rounded-3xl border-2 border-line bg-white p-4">
          <p className="mb-2 font-display text-lg font-extrabold">{t("b.checks")}</p>
          <ul className="space-y-1.5">
            {warns.map((w, i) => (
              <li key={i} className={cn("flex gap-2 rounded-xl px-3 py-2 text-[13px]", w.level === "warn" ? "bg-rose-50 text-rose-900" : w.level === "ok" ? "bg-emerald-50 text-emerald-900" : "bg-sky-50 text-sky-900")}>
                {w.level === "warn" ? <TriangleAlert className="mt-0.5 size-4 shrink-0" /> : w.level === "ok" ? <CheckCircle2 className="mt-0.5 size-4 shrink-0" /> : <Sparkles className="mt-0.5 size-4 shrink-0" />}{w.text}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
