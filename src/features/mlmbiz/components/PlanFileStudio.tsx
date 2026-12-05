"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */

// "Upload your own structure": download the annotated template, upload or edit a SkyPlan file, see exactly what it does
// (summary, structure, money table, rules, worked example, test bench), edit it as a form or raw JSON, export it, or use it.
import { useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Download, FileUp, Redo2, Undo2, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import { describePlanMsgs } from "../engine/describe";
import { fromPlan, parsePlanFile, SKYPLAN_EXAMPLES, skyPlanTemplateText, type SkyPlan } from "../engine/planfile";
import type { Plan } from "../engine/types";
import { useT } from "../i18n";
import { inr } from "../ui/model";
import { defaultIntake, intakeFromPlan, storyOffer } from "../ui/model";
import { Examples } from "./Examples";
import { PlanFileEditor } from "./PlanFileEditor";
import { StoryCard } from "./Story";
import { TestBench } from "./TestBench";

type Hist = { past: string[]; cur: string; future: string[] };
const download = (name: string, text: string) => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "plan";

/** The structure drawn from the file: legs, how many each leg takes, depth, placement, orientation. */
function StructureView({ file }: { file: SkyPlan }) {
  const { t } = useT();
  const st: any = file.structure ?? { legs: 2 };
  const legs = st.legs === "none" ? 0 : Number(st.legs ?? 2);
  const colors: string[] = st.display?.legColors ?? ["#0ea5e9", "#f97316", "#8b5cf6"];
  const up = st.display?.orientation === "up";
  const cap = (i: number) => { const w = st.legWidth?.[i] ?? 1; return w === "unlimited" ? Infinity : Number(w); };
  const depth = st.maxDepth ?? "unlimited";
  const W = Math.max(1, legs) * 180;
  const rootY = up ? 150 : 30, kidY = up ? 60 : 120;
  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-3xl border-2 border-line bg-sky-50/50 p-3">
        <svg viewBox={`0 0 ${W} 190`} className="mx-auto h-[210px] min-w-[300px]" style={{ width: Math.min(W, 640) }} role="img" aria-label={t("sk.structure")}>
          <circle cx={W / 2} cy={rootY} r="18" fill="#1463ff" /><text x={W / 2} y={rootY + 4} textAnchor="middle" fontSize="11" fontWeight="800" fill="#fff">{t("rc.root").slice(0, 6)}</text>
          {legs === 0 && <text x={W / 2} y={kidY + 4} textAnchor="middle" fontSize="12" fontWeight="700" fill="#5b6476">{t("sk.noTree")}</text>}
          {Array.from({ length: legs }, (_, i) => {
            const cx = (W / legs) * (i + 0.5);
            const c = cap(i);
            const shown = Math.min(Number.isFinite(c) ? c : 4, 4);
            const col = colors[i] ?? "#94a3b8";
            return (
              <g key={i}>
                <line x1={W / 2} y1={rootY} x2={cx} y2={kidY} stroke={col} strokeWidth="3" />
                {Array.from({ length: shown }, (_, j) => <circle key={j} cx={cx + (j - (shown - 1) / 2) * 30} cy={kidY} r="11" fill={col} stroke="#fff" strokeWidth="2" />)}
                <text x={cx} y={up ? kidY - 22 : kidY + 30} textAnchor="middle" fontSize="11" fontWeight="800" fill={col}>{Number.isFinite(c) ? t("sk.cap", { n: c }) : `∞ ${t("sk.unlimited")}`}</text>
                <text x={cx} y={up ? kidY - 38 : kidY + 46} textAnchor="middle" fontSize="10" fill="#5b6476">{t("sk.legWord", { n: i + 1 })}</text>
                {depth !== 1 && <text x={cx} y={up ? 14 : 176} textAnchor="middle" fontSize="16" fill={col}>⋮</text>}
              </g>
            );
          })}
        </svg>
      </div>
      <div className="flex flex-wrap gap-1.5 text-[12.5px] font-bold">
        {[
          t("sk.legs." + (legs === 0 ? "none" : legs)),
          t("sk.depthIs", { d: depth === "unlimited" ? "∞" : depth }),
          t("sk.placementIs", { p: t(`sk.pl.${st.placement ?? "breadth"}`) }),
          t("sk.overflowIs", { o: t(`sk.of.${st.overflow ?? "spill"}`) }),
          t("sk.orientationIs", { o: t(up ? "sk.or.up" : "sk.or.down") }),
          t("sk.seeLevels", { n: st.visibility?.levelsDown === undefined || st.visibility.levelsDown === "all" ? "∞" : st.visibility.levelsDown }),
          st.visibility?.showNames === false ? t("sk.namesHidden") : t("sk.namesShown"),
          st.visibility?.showVolumes === false ? t("sk.volHidden") : t("sk.volShown"),
        ].map((x) => <span key={x} className="rounded-full bg-mist px-3 py-1">{x}</span>)}
      </div>
    </div>
  );
}

/** Who gets what, when, how much: per product and per rule. */
function MoneyView({ file }: { file: SkyPlan }) {
  const { t } = useT();
  const f: any = file;
  const offers: any[] = f.offers ?? [];
  const who = (w: any): string => {
    if (typeof w === "string") return t(`sk.who.${w}`);
    if (w.line) return `${t(`sk.line.${w.line}`)}${w.levels !== undefined ? `: ${w.levels === "all" ? t("sk.all") : Array.isArray(w.levels) ? `${w.levels[0]}-${w.levels[1]}` : `1-${w.levels}`}` : ""}${w.nth ? ` #${w.nth}` : ""}`;
    if (w.leg) return `${t("sk.who.leg")}: ${w.leg}`;
    return `${t("sk.who.rank")} ${w.rank}`;
  };
  const amount = (a: any): string => {
    if (a.levels) return a.levels.map((l: any, i: number) => `L${i + 1} ${l.pct !== undefined ? `${l.pct}%` : inr(l.fixed ?? 0)}`).join(" · ") + (a.repeatLast ? " ∞" : "");
    if (a.table) return Object.entries(a.table).map(([k, v]) => `${offers.find((o) => o.id === k)?.name ?? k}: ${inr(Number(v))}`).join(" · ");
    if (a.expr) return a.expr;
    return a.pct !== undefined ? `${a.pct}%${a.of ? ` ${t("sk.am.of").toLowerCase()} ${a.of}` : ""}` : inr(a.fixed ?? 0);
  };
  const th = "px-3 py-2 text-left text-[11.5px] uppercase tracking-wide text-muted";
  return (
    <div className="space-y-4">
      {offers.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border-2 border-line">
          <p className="bg-ink px-3 py-2 text-[13px] font-extrabold text-white">{t("sk.money.products")}</p>
          <table className="w-full min-w-[560px] text-[13.5px]">
            <thead className="bg-mist"><tr><th className={th}>{t("sk.o.name")}</th><th className={th}>{t("sk.o.price")}</th><th className={th}>{t("sk.o.binary")}</th><th className={th}>{t("sk.o.direct")}</th><th className={th}>{t("sk.o.spill")}</th><th className={th}>{t("sk.o.pair")}</th><th className={th}>{t("sk.o.repeat")}</th></tr></thead>
            <tbody>{offers.map((o) => (
              <tr key={o.id} className="border-t border-line"><td className="px-3 py-2 font-bold">{o.name}</td><td className="px-3 py-2">{inr(o.price)}</td><td className="px-3 py-2">{o.binaryValue ? inr(o.binaryValue) : "-"}</td><td className="px-3 py-2">{o.directIncome ? inr(o.directIncome) : "-"}</td><td className="px-3 py-2">{o.spillIncome ? inr(o.spillIncome) : "-"}</td><td className="px-3 py-2">{o.pairPayout ? inr(o.pairPayout) : "-"}</td><td className="px-3 py-2">{o.repurchasePct ? `${o.repurchasePct}%` : o.levelPcts ? o.levelPcts.map((x: number) => `${x}%`).join(" / ") : "-"}</td></tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {f.volume && (
        <div className="rounded-2xl border-2 border-orange-200 bg-orange-50/50 p-3 text-[13.5px]">
          <b>{t("sk.f.volume")}</b>: {t(`sk.basis.${f.volume.basis}`)}
          {f.volume.pairRatios ? ` · ${f.volume.pairRatios.join(" → ")}` : ""}{f.volume.pay?.pct !== undefined ? ` · ${f.volume.pay.pct}%` : ""}{f.volume.pay?.fixed ? ` · ${inr(f.volume.pay.fixed)}` : ""} · {t(`sk.carry.${f.volume.carry ?? "forever"}`)}
        </div>
      )}
      <div className="overflow-x-auto rounded-2xl border-2 border-line">
        <p className="bg-violet-600 px-3 py-2 text-[13px] font-extrabold text-white">{t("sk.money.rules")}</p>
        <table className="w-full min-w-[640px] text-[13.5px]">
          <thead className="bg-mist"><tr><th className={th}>{t("sk.r.name")}</th><th className={th}>{t("sk.r.on")}</th><th className={th}>{t("sk.r.who")}</th><th className={th}>{t("sk.r.amount")}</th><th className={th}>{t("sk.r.cond")}</th></tr></thead>
          <tbody>
            {(f.rules ?? []).map((r: any) => {
              const cond = [r.if, r.gate?.requires && r.gate.requires !== "none" ? t(`rc.gate.${r.gate.requires === "pair_made" ? "pair" : r.gate.requires === "legs_directs" ? "legs" : "rank"}`, { n: r.gate.directs ?? r.gate.rank ?? 1 }) : "", r.directOnly ? t("sk.r.directOnly") : "", r.nthDirect?.atLeast ? t("sk.afterN", { n: r.nthDirect.atLeast }) : "", r.products ? r.products.join(", ") : ""].filter(Boolean).join(" · ");
              return <tr key={r.id} className="border-t border-line align-top"><td className="px-3 py-2 font-bold">{r.name ?? r.id}</td><td className="px-3 py-2">{t(`sk.on.${r.on}`)}</td><td className="px-3 py-2">{who(r.who)}</td><td className="px-3 py-2 font-semibold text-emerald-700">{amount(r.amount)}</td><td className="px-3 py-2 text-muted">{cond || "-"}</td></tr>;
            })}
            {(f.payouts ?? []).map((p: any) => <tr key={p.id ?? p.use} className="border-t border-line"><td className="px-3 py-2 font-bold">{p.name ?? p.id ?? p.use}</td><td className="px-3 py-2" colSpan={4}>{t("sk.builtin", { use: p.use })}</td></tr>)}
            {!(f.rules?.length || f.payouts?.length) && <tr><td className="px-3 py-3 text-muted" colSpan={5}>{t("sk.noRules")}</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function PlanFileStudio({ onUse, currentPlan, useLabel }: { onUse?: (plan: Plan) => void; currentPlan?: Plan | null; useLabel?: string }) {
  const { t, msg } = useT();
  const first = SKYPLAN_EXAMPLES[0]!;
  const [h, setH] = useState<Hist>({ past: [], cur: JSON.stringify(first.file, null, 2), future: [] });
  const [view, setView] = useState<"form" | "json">("form");
  const [tab, setTab] = useState<"summary" | "structure" | "money" | "example" | "bench">("summary");
  const [note, setNote] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const lastAt = useRef(0);
  const good = useRef<SkyPlan>(first.file);

  const res = useMemo(() => parsePlanFile(h.cur), [h.cur]);
  if (res.ok) good.current = res.file;
  const file = res.ok ? res.file : good.current;
  const plan = res.ok ? res.plan : null;

  const put = (text: string, merge = false) => {
    const now = Date.now();
    const m = merge && now - lastAt.current < 900;
    lastAt.current = now;
    setH((s) => (text === s.cur ? s : { past: m ? s.past : [...s.past.slice(-79), s.cur], cur: text, future: [] }));
  };
  const apply = (fn: (f: any) => void) => { const c = structuredClone(file) as any; fn(c); put(JSON.stringify(c, null, 2), true); };
  const undo = () => setH((s) => (s.past.length ? { past: s.past.slice(0, -1), cur: s.past.at(-1)!, future: [s.cur, ...s.future] } : s));
  const redo = () => setH((s) => (s.future.length ? { past: [...s.past, s.cur], cur: s.future[0]!, future: s.future.slice(1) } : s));
  const load = async (f: File) => {
    setNote(null);
    if (/\.ya?ml$/i.test(f.name)) return setNote(t("sk.yaml"));
    if (f.size > 1_000_000) return setNote(t("sk.big"));
    put(await f.text());
  };

  const intake = useMemo(() => (plan ? intakeFromPlan(plan, 250) ?? defaultIntake(250) : defaultIntake(250)), [plan]);
  const offer = useMemo(() => storyOffer(intake), [intake]);
  const benchKey = `${(file.offers ?? []).map((o) => o.id).join(",")}|${file.structure?.legs}|${JSON.stringify(file.structure?.legWidth)}`;
  const issues = res.ok ? res.warnings : res.issues;
  const btn = "inline-flex min-h-11 items-center gap-1.5 rounded-full border-2 border-line bg-white px-4 text-[13.5px] font-bold hover:border-ink disabled:opacity-40";

  return (
    <div className="space-y-5">
      <div className="rounded-3xl border-2 border-brand/30 bg-gradient-to-br from-brand/5 to-white p-4">
        <h3 className="font-display text-xl font-extrabold">{t("sk.title")}</h3>
        <p className="mb-3 max-w-3xl text-[13.5px] text-muted">{t("sk.sub")}</p>
        <div
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) void load(f); }}
          className={cn("flex flex-wrap items-center gap-2 rounded-2xl border-2 border-dashed p-3 transition", drag ? "border-brand bg-brand/10" : "border-line bg-white")}
        >
          <button type="button" className={btn} onClick={() => download("skyplan-template.json", skyPlanTemplateText())}><Download className="size-4" /> {t("sk.dl")}</button>
          <label className={cn(btn, "cursor-pointer")}><FileUp className="size-4" /> {t("sk.upload")}<input type="file" accept=".json,.yaml,.yml,application/json" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void load(f); e.target.value = ""; }} /></label>
          {currentPlan && currentPlan.components.length > 0 && <button type="button" className={btn} onClick={() => put(JSON.stringify(fromPlan(currentPlan), null, 2))}><Wand2 className="size-4" /> {t("sk.fromCurrent")}</button>}
          <span className="text-[12.5px] text-muted">{t("sk.drop")}</span>
        </div>
        {note && <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-[13px] font-semibold text-amber-900">{note}</p>}
        <p className="mb-1.5 mt-3 text-[12.5px] font-bold text-muted">{t("sk.examples")}</p>
        <div className="flex flex-wrap gap-1.5">
          {SKYPLAN_EXAMPLES.map((e) => <button key={e.id} type="button" title={e.title} onClick={() => put(JSON.stringify(e.file, null, 2))} className="h-10 rounded-full border-2 border-line bg-white px-3.5 text-[12.5px] font-bold hover:border-brand hover:text-brand">{e.title.split(":")[0]}</button>)}
          <button type="button" onClick={() => download("skyplan-examples.json", JSON.stringify(SKYPLAN_EXAMPLES.map((e) => e.file), null, 2))} className="h-10 rounded-full px-3 text-[12.5px] font-bold text-brand underline">{t("sk.dlExamples")}</button>
        </div>
      </div>

      {issues.length > 0 && (
        <div role="alert" className={cn("rounded-3xl border-2 p-4", res.ok ? "border-amber-300 bg-amber-50" : "border-rose-300 bg-rose-50")}>
          <p className="mb-2 flex items-center gap-2 font-display text-[16px] font-extrabold">{res.ok ? <AlertTriangle className="size-5 text-amber-600" /> : <AlertTriangle className="size-5 text-rose-600" />}{res.ok ? t("sk.warn") : t("sk.problems", { n: issues.length })}</p>
          <ul className="space-y-2">
            {issues.map((i, k) => (
              <li key={k} className="rounded-2xl bg-white p-3 text-[13.5px]">
                <code className="rounded bg-mist px-1.5 py-0.5 text-[12px] font-bold">{i.path}</code> <span className="font-semibold">{msg(i.message)}</span>
                <p className="mt-1 text-[13px] text-emerald-800"><b>{t("sk.fix")}:</b> {msg(i.fix)}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
      {res.ok && <p className="flex items-center gap-2 text-[13.5px] font-bold text-emerald-700"><CheckCircle2 className="size-5" /> {t("sk.valid", { n: file.rules?.length ?? 0, o: file.offers?.length ?? 0 })}</p>}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-full bg-mist p-1">{(["form", "json"] as const).map((v) => <button key={v} type="button" onClick={() => setView(v)} className={cn("h-10 rounded-full px-5 text-[13.5px] font-bold", view === v ? "bg-brand text-white shadow-glow" : "text-muted")}>{t(`sk.view.${v}`)}</button>)}</div>
            <button type="button" className={btn} disabled={!h.past.length} onClick={undo}><Undo2 className="size-4" /> {t("b.undo")}</button>
            <button type="button" className={btn} disabled={!h.future.length} onClick={redo}><Redo2 className="size-4" /> {t("b.redo")}</button>
            <button type="button" className={btn} onClick={() => download(`${slugify(file.name ?? "plan")}.skyplan.json`, h.cur)}><Download className="size-4" /> {t("sk.export")}</button>
          </div>
          {view === "json" ? (
            <textarea value={h.cur} spellCheck={false} onChange={(e) => put(e.target.value, true)} aria-label="JSON" className="h-[70vh] w-full rounded-2xl border-2 border-line bg-ink p-3 font-mono text-[12.5px] leading-relaxed text-emerald-100 outline-none focus:border-brand" />
          ) : !res.ok && !h.cur.trim().startsWith("{") ? (
            <p className="rounded-2xl bg-amber-50 p-3 text-[13px]">{t("sk.formNeedsJson")}</p>
          ) : (
            <>
              {!res.ok && <p className="rounded-2xl bg-amber-50 p-3 text-[13px] font-semibold text-amber-900">{t("sk.formStale")}</p>}
              <PlanFileEditor file={file} apply={apply} />
            </>
          )}
        </div>

        <div className="min-w-0 space-y-3 xl:sticky xl:top-20 xl:max-h-[calc(100vh-6rem)] xl:self-start xl:overflow-y-auto">
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
            {(["summary", "structure", "money", "example", "bench"] as const).map((k) => <button key={k} type="button" onClick={() => setTab(k)} className={cn("h-10 shrink-0 rounded-full border-2 px-4 text-[13px] font-bold", tab === k ? "border-ink bg-ink text-white" : "border-line bg-white")}>{t(`sk.tab.${k}`)}</button>)}
          </div>
          {!plan && <p className="rounded-2xl border-2 border-dashed border-line p-4 text-[13.5px] text-muted">{t("sk.fixFirst")}</p>}
          {tab === "summary" && plan && (
            <div className="space-y-2.5">
              {describePlanMsgs(plan).map((m, i) => <p key={i} className="rounded-2xl bg-white p-3 text-[14px] leading-snug shadow-card">{msg(m)}</p>)}
              {(file.offers ?? []).length > 0 && <p className="rounded-2xl bg-emerald-50 p-3 text-[13.5px]"><b>{t("sk.f.offers")}:</b> {(file.offers ?? []).map((o) => `${o.name} ${inr(o.price)}`).join(" · ")}</p>}
            </div>
          )}
          {tab === "structure" && <StructureView file={file} />}
          {tab === "money" && <MoneyView file={file} />}
          {tab === "example" && plan && (
            <div className="space-y-3"><StoryCard plan={plan} offer={offer} /><Examples plan={plan} intake={intake} /></div>
          )}
          {tab === "bench" && plan && <p className="rounded-2xl bg-mist p-3 text-[13px] font-semibold text-muted">↓ {t("sk.benchBelow")}</p>}
          {onUse && <Button size="lg" disabled={!plan} onClick={() => plan && onUse(plan)}>{useLabel ?? t("sk.use")}</Button>}
        </div>
      </div>
      {tab === "bench" && plan && <TestBench key={benchKey} plan={plan} fallback={[]} />}
    </div>
  );
}
