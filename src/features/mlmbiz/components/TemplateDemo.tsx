"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import { describeComponent } from "../engine/describe";
import type { Template } from "../engine/templates";
import { Genealogy, Legend } from "../ui/genealogy";
import { hasCycleMode, demoEvents, demoNodes, demoOffers, demoSteps, type DemoOffer } from "../ui/bench";
import { useT } from "../i18n";
import { BigSheet, SustainMeter, tone } from "../ui/kit";
import { healthFromResult, inr } from "../ui/model";
import { toneOf } from "./Story";

/** Visual genealogy demo of a ready plan: members join one by one, payouts appear with a plain sentence each. */
export function TemplateDemo({ template, fallback, onClose, onUse }: { template: Template | null; fallback: DemoOffer[]; onClose: () => void; onUse?: (t: Template) => void }) {
  return (
    <BigSheet
      open={!!template}
      onClose={onClose}
      title={template ? template.name : ""}
      sub={template?.summary}
      actions={template && onUse ? <UseBtn onClick={() => { onUse(template); onClose(); }} /> : null}
    >
      {template && <Demo key={template.slug} template={template} fallback={fallback} />}
    </BigSheet>
  );
}

function UseBtn({ onClick }: { onClick: () => void }) {
  const { t } = useT();
  return <Button onClick={onClick}>{t("d.use")}</Button>;
}

function Demo({ template, fallback }: { template: Template; fallback: DemoOffer[] }) {
  const plan = template.plan;
  const { t, msg } = useT();
  const offers = useMemo(() => demoOffers(plan, fallback), [plan, fallback]);
  const nodes = useMemo(() => demoNodes(plan, offers), [plan, offers]);
  const events = useMemo(() => demoEvents(nodes, offers), [nodes, offers]);
  const steps = useMemo(() => demoSteps(plan, nodes, events), [plan, nodes, events]);
  const [k, setK] = useState(0);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    if (k >= events.length) { setPlaying(false); return; }
    const t = setTimeout(() => setK((x) => x + 1), 1900);
    return () => clearTimeout(t);
  }, [playing, k, events.length]);
  const s = steps[k]!;
  const ev = k > 0 ? events[k - 1] : null;
  const health = useMemo(() => (k > 1 ? healthFromResult(plan, s.res) : null), [plan, s, k]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-mist p-2.5">
        <button type="button" onClick={() => { if (k >= events.length) setK(0); setPlaying((p) => !p); }} className="inline-flex h-12 items-center gap-2 rounded-full bg-brand px-6 text-[15px] font-bold text-white shadow-glow hover:bg-brand-600">
          {playing ? <><Pause className="size-4" /> {t("d.pause")}</> : <><Play className="size-4" /> {k === 0 ? t("d.play") : k >= events.length ? t("d.again") : t("d.continue")}</>}
        </button>
        <button type="button" aria-label="Previous step" disabled={k === 0} onClick={() => { setPlaying(false); setK(k - 1); }} className="grid size-12 place-items-center rounded-full border-2 border-line bg-white disabled:opacity-40"><ChevronLeft className="size-5" /></button>
        <button type="button" aria-label="Next step" disabled={k >= events.length} onClick={() => { setPlaying(false); setK(k + 1); }} className="grid size-12 place-items-center rounded-full border-2 border-line bg-white disabled:opacity-40"><ChevronRight className="size-5" /></button>
        <button type="button" aria-label="Restart" onClick={() => { setPlaying(false); setK(0); }} className="grid size-12 place-items-center rounded-full border-2 border-line bg-white"><RotateCcw className="size-4" /></button>
        <span className="ml-auto rounded-full bg-white px-3 py-1.5 text-[13px] font-bold">{t("d.step", { k, n: events.length })}</span>
      </div>
      <Legend />

      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="min-w-0">
          {s.visible.length ? <Genealogy nodes={s.visible} members={s.res.members} fresh={s.fresh} showCycles={hasCycleMode(plan)} /> : (
            <div className="grid min-h-[260px] place-items-center rounded-3xl border-2 border-dashed border-line bg-sky-50/50 p-6 text-center">
              <div>
                <p className="font-display text-2xl font-extrabold">{t("d.title")}</p>
                <p className="mx-auto mt-1 max-w-sm text-[14px] text-muted">{t("d.titleSub")}</p>
              </div>
            </div>
          )}
        </div>
        <aside className="space-y-3">
          <div className="overflow-hidden rounded-3xl border-2 border-amber-300 bg-amber-50/60">
            <p className="bg-amber-400 px-4 py-2 text-[13px] font-extrabold text-amber-950">{ev ? `Step ${k}` : "Ready"}</p>
            <div className="space-y-2 p-3.5">
              <p className="font-display text-[16px] font-extrabold leading-snug">{ev ? (ev.kind === "repeat" ? t("d.repeat", { name: ev.name, pts: ev.pts.toLocaleString("en-IN") }) : ev.id === 1 ? t("d.start", { name: ev.name, pkg: ev.pkg, amt: inr(ev.price) }) : t("d.join", { name: ev.name, pkg: ev.pkg, amt: inr(ev.price), where: ev.side === "L" ? t("d.whereL") : ev.side === "R" ? t("d.whereR") : ev.side === "M" ? t("d.whereM") : "" })) : t("d.nobody")}</p>
              {ev && s.lines.map((l, i) => <p key={i} className="flex gap-2 rounded-xl bg-white px-3 py-2 text-[13.5px] shadow-card"><span className="mt-0.5 text-emerald-500">●</span>{t(l.who === "You" ? "d.youEarn" : "d.earns", { name: l.who, amt: inr(l.amt), note: msg(l.msg) })}</p>)}
              {ev && s.more > 0 && <p className="text-[12.5px] text-muted">{t("d.more", { n: s.more })}</p>}
              {ev && !s.lines.length && <p className="rounded-xl bg-white px-3 py-2 text-[13.5px] shadow-card">{t("d.noPay")}</p>}
            </div>
          </div>
          <div className="rounded-2xl border-2 border-line bg-white p-3.5 text-[14px]">
            <div className="flex justify-between"><span className="text-muted">{t("d.members")}</span><b>{s.visible.length}</b></div>
            <div className="flex justify-between"><span className="text-muted">{t("d.salesPts")}</span><b>{s.res.sales.toLocaleString("en-IN")}</b></div>
            <div className="flex justify-between"><span className="text-muted">{t("b.paid")}</span><b className="font-display text-lg text-emerald-700">{inr(s.res.totalPaid)}</b></div>
          </div>
          <SustainMeter h={health} compact />
        </aside>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded-3xl border-2 border-line p-4">
          <p className="mb-2 font-display text-[16px] font-extrabold">{t("d.pkgs")}</p>
          <ul className="space-y-1.5 text-[14px]">
            {offers.map((o) => <li key={o.id} className="flex justify-between gap-2"><span>{o.name}</span><b>{inr(o.price)} <span className="font-normal text-muted">· {o.pv.toLocaleString("en-IN")} pts</span></b></li>)}
          </ul>
        </div>
        <div className="space-y-2">
          {plan.components.map((c) => (
            <div key={c.id} className={cn("rounded-2xl p-3 text-[13px] leading-snug", tone(toneOf(c.type)).soft)}>{describeComponent(c, plan)}</div>
          ))}
        </div>
      </div>
    </div>
  );
}
