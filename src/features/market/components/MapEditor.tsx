"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { MousePointer2, Pause, Plus, RotateCcw, Square, Trash2, Undo2 } from "lucide-react";
import { ActionForm, ConfirmButton, SubmitButton } from "@/features/admin/components/ActionForm";
import { cn } from "@/lib/utils";
import { saveMap, resetMapToReal } from "../actions";
import { affectedFrom, computeDisplay, lagHours, LIMITS, mappedTarget, snap, usableKeys, type DisplayCfg, type DPt, type Ease, type Keyframe, type KeyKind, type RealPt } from "../display";
import { arrow, DAY, DISCLAIMER_SHORT, DOWN, fmtLevel, fmtPct, fmtStamp, HOUR, pctChange, toNaive, UP } from "../shared";
import { MarketChart } from "./MarketChart";
import { Spark } from "./Spark";

type Props = { nowMs: number; real: RealPt[]; stored: DPt[]; keys: Keyframe[]; cfg: DisplayCfg; rev: string; canEdit: boolean };
type Tool = "add" | "select";
type Drag = { id: number; part: "node" | "start" | "end" | "level" } | null;

const SPANS = [{ k: "3D", back: 2, fwd: 1 }, { k: "7D", back: 5, fwd: 2 }, { k: "14D", back: 10, fwd: 4 }, { k: "30D", back: 21, fwd: 9 }];
const toLocal = (ms: number) => toNaive(ms).slice(0, 16).replace(" ", "T");
const fromLocal = (s: string) => snap(Date.parse(`${s}:00Z`));
const KIND_LABEL: Record<KeyKind, string> = { point: "Path point", hold: "Hold", pause: "Pause" };
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const r1 = (v: number) => Math.round(v * 10) / 10;

export function MapEditor({ nowMs, real, stored, keys, cfg, rev, canEdit }: Props) {
  const [draft, setDraft] = useState<Keyframe[]>(keys);
  const [sel, setSel] = useState<number | null>(null);
  const [tool, setTool] = useState<Tool>("add");
  const [span, setSpan] = useState("14D");
  const [redraw, setRedraw] = useState(false);
  const [view, setView] = useState<"draft" | "live">("draft");
  const [w, setW] = useState(760);
  const [drag, setDrag] = useState<Drag>(null);
  const [tmp, setTmp] = useState(-1);
  const wrap = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const moved = useRef(false);

  // a saved map (new revision) replaces the draft
  useEffect(() => { setDraft(keys); setSel(null); setRedraw(false); }, [rev]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.max(280, Math.round(el.clientWidth))));
    ro.observe(el);
    setW(Math.max(280, Math.round(el.clientWidth)));
    return () => ro.disconnect();
  }, []);

  const sp = SPANS.find((s) => s.k === span)!;
  const t0 = nowMs - sp.back * DAY, t1 = nowMs + sp.fwd * DAY;
  const H = w < 520 ? 270 : 360;
  const padL = 44, padR = 14, padT = 14, padB = 28;
  const lastRealT = real[real.length - 1]?.t ?? nowMs;
  const dirty = JSON.stringify(draft.map(sigOf)) !== JSON.stringify(keys.map(sigOf));

  /* ── the draft's user line: same engine as the server, run in the browser ── */
  const calc = useMemo(() => {
    const from = affectedFrom(keys, draft);
    const rebuildT = from === null ? null : redraw ? from : Math.max(from, nowMs);
    const prefix = rebuildT === null ? stored : stored.filter((p) => p.t < rebuildT);
    const end = Math.max(nowMs, t1) + 3 * DAY;
    const proj = rebuildT === null && !draft.length ? [] : computeDisplay(real, draft, cfg, { prefix, end });
    const serverEnd = cfg.mapEnabled && draft.length ? Math.max(lastRealT, nowMs) : lastRealT;
    const shown = [...prefix, ...proj].filter((p) => p.t <= serverEnd);
    const projection = proj.filter((p) => p.t > serverEnd);
    return { shown: rebuildT === null && !draft.length ? stored : shown, projection, rebuildT };
  }, [draft, keys, stored, real, cfg, nowMs, redraw, t1, lastRealT]);
  const liveLine = stored;
  const userLine = view === "live" ? liveLine : calc.shown;

  /* ── scales ── */
  const innerW = w - padL - padR, innerH = H - padT - padB;
  const X = (t: number) => padL + ((t - t0) / (t1 - t0)) * innerW;
  const tOf = (x: number) => snap(t0 + ((x - padL) / innerW) * (t1 - t0));
  const visible = (p: { t: number }) => p.t >= t0 && p.t <= t1;
  const ys: number[] = [
    ...real.filter(visible).map((p) => p.v), ...userLine.filter(visible).map((p) => p.v), ...calc.projection.filter(visible).map((p) => p.v),
    ...draft.filter((k) => k.value !== null).map((k) => k.value as number),
  ];
  const lo0 = ys.length ? Math.min(...ys) : 90, hi0 = ys.length ? Math.max(...ys) : 110;
  const padV = Math.max(4, (hi0 - lo0) * 0.12);
  const yMin = Math.max(0, lo0 - padV), yMax = hi0 + padV;
  const Y = (v: number) => padT + (1 - (v - yMin) / (yMax - yMin)) * innerH;
  const vOf = (y: number) => clamp(r1(yMin + (1 - (y - padT) / innerH) * (yMax - yMin)), LIMITS.value[0], LIMITS.value[1]);
  const ticks = niceTicks(yMin, yMax, 5);
  const dayTicks: number[] = [];
  for (let t = Math.ceil(t0 / DAY) * DAY; t <= t1; t += DAY) dayTicks.push(t);
  const dayEvery = Math.max(1, Math.ceil(dayTicks.length / Math.max(2, Math.floor(innerW / 70))));

  const path = (pts: { t: number; v: number }[]) => {
    const v = pts.filter((p) => p.t >= t0 - 2 * HOUR && p.t <= t1 + 2 * HOUR);
    return v.map((p, i) => `${i ? "L" : "M"}${X(p.t).toFixed(1)},${Y(p.v).toFixed(1)}`).join(" ");
  };
  // the drawn path itself (what the admin mapped), sampled through the easing, so it is visible beyond "now" too
  const mappedPath = useMemo(() => {
    const u = usableKeys(draft);
    const pts = u.filter((k) => k.kind === "point");
    if (!pts.length) return [] as { t: number; v: number }[];
    const a = pts[0]!.at, b = pts[pts.length - 1]!.at;
    const out: { t: number; v: number }[] = [];
    for (let t = a; t <= b; t += HOUR) { const m = mappedTarget(u.filter((k) => k.kind === "point"), t); if (m) out.push({ t, v: m.v }); }
    return out;
  }, [draft]);

  /* ── editing ── */
  const upd = (id: number, patch: Partial<Keyframe>) => setDraft((d) => d.map((k) => (k.id === id ? { ...k, ...patch } : k)));
  const addKey = (k: Omit<Keyframe, "id">) => {
    if (draft.length >= LIMITS.maxKeys) return;
    const id = tmp;
    setTmp(tmp - 1);
    setDraft((d) => [...d, { ...k, id }]);
    setSel(id);
  };
  const del = (id: number) => { setDraft((d) => d.filter((k) => k.id !== id)); setSel((s) => (s === id ? null : s)); };
  const nowValue = userLine[userLine.length - 1]?.v ?? 100;
  const px = (e: { clientX: number; clientY: number }) => { const r = svg.current!.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * w, y: ((e.clientY - r.top) / r.height) * H }; };

  const onBg = (e: React.PointerEvent) => {
    if (!canEdit || tool !== "add" || drag) return;
    const { x, y } = px(e);
    if (x < padL || x > w - padR) return;
    const at = tOf(x);
    if (draft.some((k) => k.kind === "point" && k.at === at)) { setSel(draft.find((k) => k.kind === "point" && k.at === at)!.id); return; }
    addKey({ kind: "point", at, until: null, value: vOf(y), ease: "smooth", note: null });
  };
  const startDrag = (e: React.PointerEvent, id: number, part: NonNullable<Drag>["part"]) => {
    e.stopPropagation();
    setSel(id);
    if (!canEdit) return;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    moved.current = false;
    setDrag({ id, part });
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drag) return;
    moved.current = true;
    const { x, y } = px(e);
    const t = clamp(tOf(x), nowMs - LIMITS.pastDays * DAY, nowMs + LIMITS.futureDays * DAY);
    const k = draft.find((d) => d.id === drag.id);
    if (!k) return;
    if (drag.part === "node") upd(k.id, { at: t, value: vOf(y) });
    else if (drag.part === "level") upd(k.id, { value: vOf(y) });
    else if (drag.part === "start") upd(k.id, { at: Math.min(t, (k.until ?? t + HOUR) - HOUR) });
    else upd(k.id, { until: Math.max(t, k.at + HOUR) });
  };
  const onKey = (e: React.KeyboardEvent, k: Keyframe) => {
    if (!canEdit) return;
    const big = e.shiftKey;
    if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); del(k.id); return; }
    const dt = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    const dv = e.key === "ArrowUp" ? 1 : e.key === "ArrowDown" ? -1 : 0;
    if (!dt && !dv) return;
    e.preventDefault();
    const patch: Partial<Keyframe> = {};
    if (dt) { patch.at = k.at + dt * HOUR * (big ? 6 : 1); if (k.until !== null) patch.until = k.until + dt * HOUR * (big ? 6 : 1); }
    if (dv && k.value !== null) patch.value = clamp(r1(k.value + dv * (big ? 5 : 0.5)), LIMITS.value[0], LIMITS.value[1]);
    upd(k.id, patch);
  };
  const addRange = (kind: "hold" | "pause") => addKey({ kind, at: nowMs + HOUR, until: nowMs + 7 * HOUR, value: kind === "hold" ? Math.round(nowValue * 10) / 10 : null, ease: "smooth", note: null });

  const sorted = [...draft].sort((a, b) => a.at - b.at || a.id - b.id);
  const cardPts = calc.shown.length ? calc.shown : liveLine;
  const cardLast = cardPts[cardPts.length - 1];
  const card24 = cardLast ? [...cardPts].reverse().find((p) => p.t <= cardLast.t - DAY) : undefined;
  const cardChg = cardLast && card24 ? pctChange(cardLast.v, card24.v) : 0;
  const seedUntil = userLine.filter((p) => p.seed).at(-1)?.t ?? null;
  const keysJson = JSON.stringify(draft.map((k) => ({ id: k.id > 0 ? k.id : undefined, kind: k.kind, at: k.at, until: k.until, value: k.value, ease: k.ease, note: k.note ?? null })));

  return (
    <div className="space-y-4">
      <div className="rounded-3xl border border-line bg-white p-4 shadow-card sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold tracking-tight">Draw the chart</h2>
            <p className="text-[12.5px] text-muted">Click the chart to add a path point, drag points to move them. Users&rsquo; line follows the path slowly &mdash; capped at {cfg.maxStepPct}% per hour and {cfg.maxDayPct}% per day, never a jump.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-full border border-line bg-mist p-0.5" role="group" aria-label="Chart span">
              {SPANS.map((s) => <button key={s.k} type="button" onClick={() => setSpan(s.k)} aria-pressed={span === s.k} className={cn("h-8 rounded-full px-3 text-[12px] font-semibold", span === s.k ? "bg-white shadow-sm" : "text-muted hover:text-ink")}>{s.k}</button>)}
            </div>
          </div>
        </div>

        {canEdit && (
          <div className="mt-3 flex flex-wrap items-center gap-2" role="toolbar" aria-label="Map tools">
            <ToolBtn on={tool === "add"} onClick={() => setTool("add")} icon={<Plus className="size-4" />}>Add points</ToolBtn>
            <ToolBtn on={tool === "select"} onClick={() => setTool("select")} icon={<MousePointer2 className="size-4" />}>Select only</ToolBtn>
            <button type="button" onClick={() => addRange("hold")} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-white px-3 text-[12.5px] font-semibold hover:border-ink"><Square className="size-4" /> Add hold</button>
            <button type="button" onClick={() => addRange("pause")} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-white px-3 text-[12.5px] font-semibold hover:border-ink"><Pause className="size-4" /> Add pause</button>
            {dirty && <button type="button" onClick={() => { setDraft(keys); setSel(null); }} className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-semibold text-muted hover:text-ink"><Undo2 className="size-4" /> Discard changes</button>}
          </div>
        )}

        <div ref={wrap} className="mt-3 w-full select-none" style={{ touchAction: drag ? "none" : "pan-y" }}>
          <svg
            ref={svg} viewBox={`0 0 ${w} ${H}`} width={w} height={H} className="block max-w-full rounded-2xl bg-mist/60"
            role="img" aria-label={`Editable Sky Brand activity index chart with ${draft.length} keyframes. The same data is in the table below.`}
            onPointerDown={onBg} onPointerMove={onMove} onPointerUp={() => setDrag(null)} onPointerCancel={() => setDrag(null)}
            style={{ cursor: canEdit && tool === "add" ? "crosshair" : "default" }}
          >
            <defs><pattern id="mk-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="rgba(0,64,153,0.04)" /><line x1="0" y1="0" x2="0" y2="8" stroke="rgba(0,64,153,0.25)" strokeWidth="2" /></pattern></defs>
            {ticks.map((v) => <g key={v}><line x1={padL} x2={w - padR} y1={Y(v)} y2={Y(v)} stroke="#d5dcea" strokeWidth="1" strokeDasharray="2 4" /><text x={padL - 6} y={Y(v) + 4} textAnchor="end" fontSize="11" fill="#5b6476">{v}</text></g>)}
            {dayTicks.map((t, i) => (i % dayEvery === 0 ? <g key={t}><line x1={X(t)} x2={X(t)} y1={padT} y2={H - padB} stroke="#e3e8f1" /><text x={X(t)} y={H - 9} textAnchor="middle" fontSize="11" fill="#5b6476">{new Date(t).getUTCDate()} {["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][new Date(t).getUTCMonth()]}</text></g> : null))}
            <rect x={X(nowMs)} y={padT} width={Math.max(0, w - padR - X(nowMs))} height={innerH} fill="rgba(36,178,255,0.07)" />
            <line x1={X(nowMs)} x2={X(nowMs)} y1={padT} y2={H - padB} stroke="#004099" strokeWidth="1.5" strokeDasharray="5 4" />
            <text x={X(nowMs) + 5} y={padT + 11} fontSize="11" fontWeight="600" fill="#004099">now · future →</text>

            {draft.filter((k) => k.kind !== "point" && k.until !== null).map((k) => {
              const a = Math.max(padL, X(k.at)), b = Math.min(w - padR, X(k.until!));
              if (b <= a) return null;
              return k.kind === "pause"
                ? <rect key={k.id} x={a} y={padT} width={b - a} height={innerH} fill="url(#mk-hatch)" opacity={sel === k.id ? 1 : 0.8} />
                : <rect key={k.id} x={a} y={padT} width={b - a} height={innerH} fill="rgba(245,158,11,0.12)" stroke={sel === k.id ? "#f79009" : "none"} />;
            })}

            <path d={path(real)} fill="none" stroke="#8e96a8" strokeWidth="1.5" strokeDasharray="4 3" />
            {dirty && view === "draft" && <path d={path(liveLine)} fill="none" stroke="#24b2ff" strokeWidth="1.5" opacity="0.55" strokeDasharray="1 3" strokeLinecap="round" />}
            {mappedPath.length > 1 && <path d={path(mappedPath)} fill="none" stroke="#f79009" strokeWidth="1.5" strokeDasharray="6 3" opacity="0.9" />}
            {calc.projection.length > 0 && view === "draft" && <path d={path(calc.projection)} fill="none" stroke="#004099" strokeWidth="2" strokeDasharray="2 4" strokeLinecap="round" opacity="0.7" />}
            <path d={path(userLine)} fill="none" stroke="#004099" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />

            {draft.filter((k) => k.kind === "hold" && k.until !== null && k.value !== null).map((k) => {
              const a = Math.max(padL, X(k.at)), b = Math.min(w - padR, X(k.until!));
              return b > a ? <line key={`h${k.id}`} x1={a} x2={b} y1={Y(k.value!)} y2={Y(k.value!)} stroke="#f79009" strokeWidth="2.5" /> : null;
            })}

            {/* handles */}
            {sorted.map((k) => {
              const on = sel === k.id;
              const label = `${KIND_LABEL[k.kind]} at ${fmtStamp(k.at)}${k.value !== null ? `, level ${fmtLevel(k.value)}` : ""}. Arrow keys move it, Shift for bigger steps, Delete removes it.`;
              if (k.kind === "point") {
                return <g key={k.id}><circle cx={X(k.at)} cy={Y(k.value!)} r={on ? 9 : 7} fill="#fff" stroke="#f79009" strokeWidth="3" /><circle cx={X(k.at)} cy={Y(k.value!)} r="18" fill="transparent" tabIndex={0} role="button" aria-label={label} style={{ cursor: canEdit ? "grab" : "pointer", outline: "none" }} onPointerDown={(e) => startDrag(e, k.id, "node")} onKeyDown={(e) => onKey(e, k)} onFocus={() => setSel(k.id)} stroke={on ? "#004099" : "none"} strokeWidth="2" /></g>;
              }
              const xa = X(k.at), xb = X(k.until!);
              const ym = k.value !== null ? Y(k.value) : H / 2;
              return (
                <g key={k.id}>
                  <rect x={xa - 5} y={padT + innerH / 2 - 16} width="10" height="32" rx="5" fill={k.kind === "hold" ? "#f79009" : "#004099"} style={{ cursor: canEdit ? "ew-resize" : "pointer" }} onPointerDown={(e) => startDrag(e, k.id, "start")} tabIndex={0} role="button" aria-label={label} onKeyDown={(e) => onKey(e, k)} onFocus={() => setSel(k.id)} />
                  <rect x={xb - 5} y={padT + innerH / 2 - 16} width="10" height="32" rx="5" fill={k.kind === "hold" ? "#f79009" : "#004099"} style={{ cursor: canEdit ? "ew-resize" : "pointer" }} onPointerDown={(e) => startDrag(e, k.id, "end")} />
                  {k.kind === "hold" && <circle cx={(xa + xb) / 2} cy={ym} r={on ? 9 : 7} fill="#fff" stroke="#f79009" strokeWidth="3" style={{ cursor: canEdit ? "ns-resize" : "pointer" }} onPointerDown={(e) => startDrag(e, k.id, "level")} />}
                  {k.kind === "pause" && <text x={(xa + xb) / 2} y={padT + innerH - 8} textAnchor="middle" fontSize="11" fontWeight="600" fill="#004099">paused</text>}
                </g>
              );
            })}
          </svg>
        </div>
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted" aria-label="Legend">
          <li className="flex items-center gap-1.5"><i className="inline-block h-0 w-5 border-t-[3px] border-brand" /> What users see{view === "draft" && dirty ? " (draft)" : ""}</li>
          <li className="flex items-center gap-1.5"><i className="inline-block h-0 w-5 border-t-2 border-dashed border-faint" /> Real index</li>
          <li className="flex items-center gap-1.5"><i className="inline-block h-0 w-5 border-t-2 border-dashed border-warn" /> Your path</li>
          <li className="flex items-center gap-1.5"><i className="inline-block h-0 w-5 border-t-2 border-dotted border-brand/60" /> Where users&rsquo; line will go once those hours arrive</li>
        </ul>
      </div>

      <div className="rounded-3xl border border-line bg-white p-4 shadow-card sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-base font-bold tracking-tight">Keyframes ({draft.length})</h3>
          <p className="text-[12px] text-muted">Times are the platform clock. The table is the keyboard-friendly twin of the chart.</p>
        </div>
        {sorted.length ? (
          <div className="-mx-1 overflow-x-auto px-1">
            <table className="w-full min-w-[960px] text-[13px]">
              <thead><tr className="text-left text-[11px] uppercase tracking-wider text-faint"><th className="py-1.5 pr-2">Type</th><th className="pr-2">From</th><th className="pr-2">Until</th><th className="pr-2">Level</th><th className="pr-2">Then</th><th className="pr-2">Note</th><th className="min-w-[190px] pr-2">Effect on users</th><th /></tr></thead>
              <tbody>
                {sorted.map((k) => {
                  const lag = k.kind === "pause" ? null : lagHours([...calc.shown, ...calc.projection], k);
                  const future = k.at > nowMs;
                  const ranged = k.kind !== "point";
                  return (
                    <tr key={k.id} className={cn("border-t border-line align-middle", sel === k.id && "bg-brand-50")} onClick={() => setSel(k.id)}>
                      <td className="py-2 pr-2 font-semibold">{KIND_LABEL[k.kind]}</td>
                      <td className="pr-2"><input type="datetime-local" step={3600} value={toLocal(k.at)} disabled={!canEdit} onChange={(e) => e.target.value && upd(k.id, { at: fromLocal(e.target.value) })} className="h-9 rounded-lg border border-line bg-white px-2 text-[13px]" aria-label="From" /></td>
                      <td className="pr-2">{ranged ? <input type="datetime-local" step={3600} value={toLocal(k.until!)} disabled={!canEdit} onChange={(e) => e.target.value && upd(k.id, { until: fromLocal(e.target.value) })} className="h-9 rounded-lg border border-line bg-white px-2 text-[13px]" aria-label="Until" /> : <span className="text-faint">—</span>}</td>
                      <td className="pr-2">{k.kind === "pause" ? <span className="text-faint">freeze</span> : <input type="number" step="0.5" min={LIMITS.value[0]} max={LIMITS.value[1]} value={k.value ?? ""} disabled={!canEdit} onChange={(e) => e.target.value !== "" && upd(k.id, { value: Number(e.target.value) })} className="h-9 w-24 rounded-lg border border-line bg-white px-2 tabular-nums" aria-label="Index level" />}</td>
                      <td className="pr-2">{k.kind === "point" ? (
                        <select value={k.ease} disabled={!canEdit} onChange={(e) => upd(k.id, { ease: e.target.value as Ease })} className="h-9 rounded-lg border border-line bg-white px-2 text-[13px]" aria-label="How the path leaves this point">
                          <option value="smooth">ease in/out</option><option value="linear">straight line</option><option value="step">hold, then step</option>
                        </select>
                      ) : <span className="text-faint">—</span>}</td>
                      <td className="pr-2"><input value={k.note ?? ""} maxLength={160} disabled={!canEdit} onChange={(e) => upd(k.id, { note: e.target.value })} placeholder="why (optional)" className="h-9 w-40 rounded-lg border border-line bg-white px-2 text-[13px]" aria-label="Note" /></td>
                      <td className="min-w-[190px] pr-2 text-[12px] leading-snug text-muted">
                        {k.kind === "pause" ? "User line is frozen" : future ? (lag === null ? "Scheduled — rate caps will slow the move" : `Scheduled — reached about ${lag} h after it starts`) : lag === null ? "Rate caps: not reached within 72 h" : lag === 0 ? "Already there" : `Reached about ${lag} h in (rate cap)`}
                      </td>
                      <td className="text-right">{canEdit && <button type="button" onClick={(e) => { e.stopPropagation(); del(k.id); }} className="inline-flex size-8 items-center justify-center rounded-full text-sale hover:bg-sale/10" aria-label={`Delete ${KIND_LABEL[k.kind].toLowerCase()} at ${fmtStamp(k.at)}`}><Trash2 className="size-4" /></button>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : <p className="rounded-2xl bg-mist px-4 py-6 text-center text-[13px] text-muted">Nothing is mapped, so users see the <b>real</b> index (only softened by the speed caps). Click the chart to draw a path.</p>}

        {canEdit && (
          <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4">
            <ActionForm action={saveMap} className="flex flex-wrap items-center gap-3">
              <input type="hidden" name="keys" value={keysJson} />
              <input type="hidden" name="rev" value={rev} />
              <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" name="redraw" value="1" checked={redraw} onChange={(e) => setRedraw(e.target.checked)} className="size-5 accent-brand" /> Also re-draw history before now <span className="text-faint">(off = past stays as users saw it)</span></label>
              {dirty ? <SubmitButton>Save map</SubmitButton> : <span className="inline-flex h-10 items-center rounded-full bg-mist px-4 text-[13px] font-semibold text-faint">No changes</span>}
            </ActionForm>
            <ActionForm action={resetMapToReal} className="ml-auto">
              <input type="hidden" name="redraw" value={redraw ? "1" : ""} />
              <ConfirmButton confirmLabel="Clear the whole map?"><RotateCcw className="size-3.5" /> Reset to real data</ConfirmButton>
            </ActionForm>
          </div>
        )}
        {calc.rebuildT !== null && dirty && <p className="mt-2 text-[12px] text-muted">Saving re-draws users&rsquo; line from <b>{fmtStamp(calc.rebuildT)}</b> on. Everything before stays exactly as users saw it.</p>}
        {!canEdit && <p className="mt-3 text-[12px] text-muted">You can view the map but not change it. Ask for the “edit” permission on Sky market.</p>}
      </div>

      <div className="rounded-3xl border border-line bg-white p-4 shadow-card sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-bold tracking-tight">Preview as user</h3>
            <p className="text-[12px] text-muted">Exactly what the card in the panels and /market will draw.</p>
          </div>
          <div className="inline-flex rounded-full border border-line bg-mist p-0.5" role="group" aria-label="Which version to preview">
            <button type="button" aria-pressed={view === "draft"} onClick={() => setView("draft")} className={cn("h-8 rounded-full px-3 text-[12px] font-semibold", view === "draft" ? "bg-white shadow-sm" : "text-muted")}>{dirty ? "Draft (unsaved)" : "Live"}</button>
            {dirty && <button type="button" aria-pressed={view === "live"} onClick={() => setView("live")} className={cn("h-8 rounded-full px-3 text-[12px] font-semibold", view === "live" ? "bg-white shadow-sm" : "text-muted")}>Currently live</button>}
          </div>
        </div>
        <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
          <section aria-label="Preview of the compact card" className="self-start rounded-3xl border border-line bg-white p-4 shadow-card">
            <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-muted">Sky market</p>
            {cardLast ? (
              <p className="mt-1 flex flex-wrap items-baseline gap-x-2.5">
                <span className="font-display text-3xl font-extrabold tabular-nums">{fmtLevel((view === "live" ? liveLine.at(-1) : cardLast)?.v ?? cardLast.v)}</span>
                <span className="text-[14px] font-semibold tabular-nums" style={{ color: cardChg > 0.05 ? UP : cardChg < -0.05 ? DOWN : undefined }}>{arrow(cardChg)} {fmtPct(cardChg)} <span className="font-normal text-faint">today</span></span>
              </p>
            ) : <p className="mt-1 text-[14px] text-muted">No data yet.</p>}
            <Spark points={view === "live" ? liveLine : calc.shown} days={7} className="mt-2 h-14 w-full" />
            <p className="mt-2 text-[11px] text-faint">{DISCLAIMER_SHORT}</p>
          </section>
          <MarketChart points={userLine} seedUntil={seedUntil} title="Preview" defaultRange="7D" />
        </div>
      </div>
    </div>
  );
}

const sigOf = (k: Keyframe) => `${k.id}|${k.kind}|${k.at}|${k.until ?? ""}|${k.value ?? ""}|${k.ease}|${k.note ?? ""}`;

function ToolBtn({ on, onClick, icon, children }: { on: boolean; onClick: () => void; icon: React.ReactNode; children: React.ReactNode }) {
  return <button type="button" aria-pressed={on} onClick={onClick} className={cn("inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-semibold", on ? "border-brand bg-brand text-white" : "border-line bg-white hover:border-ink")}>{icon}{children}</button>;
}

function niceTicks(min: number, max: number, n: number) {
  const span = Math.max(1e-6, max - min), raw = span / n, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) out.push(Math.round(v * 100) / 100);
  return out;
}
