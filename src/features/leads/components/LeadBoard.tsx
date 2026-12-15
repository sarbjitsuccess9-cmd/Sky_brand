"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent, type DragStartEvent } from "@dnd-kit/core";
import { Clock, Flame, GripVertical, Phone, TriangleAlert } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/lib/utils";
import { moveLeadAction } from "../actions";
import { scoreLabel, type LeadRow, type Stage } from "../types";

const timeShort = (v: string | null) => {
  if (!v) return "";
  const d = new Date(v.replace(" ", "T"));
  if (Number.isNaN(d.getTime())) return "";
  const diff = Math.round((d.getTime() - Date.now()) / 60000);
  const a = Math.abs(diff);
  const t = a < 60 ? `${a}m` : a < 1440 ? `${Math.round(a / 60)}h` : `${Math.round(a / 1440)}d`;
  return diff < 0 ? `${t} ago` : `in ${t}`;
};

function Card({ l, stage, sources, canEdit, stages, onMove, overlay }: { l: LeadRow; stage: Stage | undefined; sources: Record<string, string>; canEdit: boolean; stages: Stage[]; onMove: (id: number, to: string) => void; overlay?: boolean }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: l.id, disabled: !canEdit || overlay });
  const open = stage?.kind === "open";
  const late = open && !l.first_response_at && l.sla_due_at && new Date(l.sla_due_at.replace(" ", "T")).getTime() < Date.now() && !l.dup_of;
  const followLate = open && l.next_followup_at && new Date(l.next_followup_at.replace(" ", "T")).getTime() < Date.now();
  const tags = (l.tags ?? "").split(",").filter(Boolean);
  return (
    <div
      ref={setNodeRef}
      className={cn("group rounded-xl border bg-white p-3 shadow-[0_1px_0_rgba(0,0,0,.02)]", isDragging && !overlay ? "opacity-30" : "", late ? "border-sale/40" : "border-line", overlay && "rotate-1 shadow-xl")}
    >
      <div className="flex items-start gap-1.5">
        {canEdit && (
          <button type="button" aria-label="Drag to another stage" className="-ml-1 mt-0.5 hidden cursor-grab touch-none text-faint hover:text-ink sm:block" {...listeners} {...attributes}>
            <GripVertical className="size-4" />
          </button>
        )}
        <div className="min-w-0 flex-1">
          <Link href={`/admin/leads/${l.id}`} className="block truncate text-[13.5px] font-semibold text-ink hover:text-brand">
            {l.name}
          </Link>
          <p className="truncate text-[11.5px] text-muted">
            {sources[l.source_key] ?? l.source_key}
            {l.company ? ` · ${l.company}` : l.city ? ` · ${l.city}` : ""}
          </p>
        </div>
        <span className={cn("inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums", l.score >= 60 ? "bg-ok/10 text-ok" : l.score >= 30 ? "bg-warn/10 text-warn" : "bg-mist text-muted")} title={`${scoreLabel(l.score)} lead`}>
          {l.score >= 60 && <Flame className="size-3" />}
          {l.score}
        </span>
      </div>
      {l.message && <p className="mt-1.5 line-clamp-2 text-[12px] leading-snug text-muted">{l.message}</p>}
      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
        {late && (
          <span className="inline-flex items-center gap-1 rounded-full bg-sale/10 px-1.5 py-0.5 font-semibold text-sale">
            <TriangleAlert className="size-3" /> Waiting {timeShort(l.sla_due_at).replace(" ago", "")} past
          </span>
        )}
        {l.next_followup_at && open && (
          <span className={cn("inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 font-semibold", followLate ? "bg-warn/10 text-warn" : "bg-brand-50 text-brand")}>
            <Phone className="size-3" /> {timeShort(l.next_followup_at)}
          </span>
        )}
        {l.dup_of && <span className="rounded-full bg-mist px-1.5 py-0.5 font-semibold text-muted">Repeat of #{l.dup_of}</span>}
        {l.priority === 3 && <span className="rounded-full bg-sale/10 px-1.5 py-0.5 font-semibold text-sale">High</span>}
        {tags.filter((t) => t !== "duplicate").slice(0, 2).map((t) => (
          <span key={t} className="rounded-full bg-mist px-1.5 py-0.5 text-muted">#{t}</span>
        ))}
      </div>
      <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-faint">
        <span className="inline-flex min-w-0 items-center gap-1">
          <Clock className="size-3 shrink-0" /> {timeShort(l.created_at)}
          {l.owner_name ? <span className="truncate text-muted"> · {l.owner_name.split(" ")[0]}</span> : <span className="font-semibold text-warn"> · no owner</span>}
        </span>
        {canEdit && (
          <select aria-label={`Move ${l.name}`} value={l.stage_key} onChange={(e) => onMove(l.id, e.target.value)} className="h-6 max-w-[7.5rem] rounded-full border border-line bg-white px-1.5 text-[11px] text-muted sm:hidden">
            {stages.map((s) => (
              <option key={s.stage_key} value={s.stage_key}>
                {s.label}
              </option>
            ))}
          </select>
        )}
      </div>
    </div>
  );
}

function Column({ stage, total, children }: { stage: Stage; total: number; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: stage.stage_key });
  return (
    <section ref={setNodeRef} className={cn("flex w-[17.5rem] shrink-0 flex-col rounded-2xl border bg-mist/60 transition-colors sm:w-72", isOver ? "border-brand bg-brand-50/60" : "border-line")}>
      <header className="flex items-center justify-between gap-2 px-3 py-2.5">
        <h3 className="flex items-center gap-2 text-[13px] font-semibold">
          <span className="size-2.5 rounded-full" style={{ background: stage.color }} />
          {stage.label}
        </h3>
        <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold tabular-nums text-muted ring-1 ring-line">{total}</span>
      </header>
      <div className="flex min-h-24 flex-col gap-2 px-2 pb-2">{children}</div>
    </section>
  );
}

type Ask = { id: number; to: Stage; reason: string; value: string };

export function LeadBoard({ stages, cards, counts, sources, canEdit }: { stages: Stage[]; cards: Record<string, LeadRow[]>; counts: Record<string, number>; sources: Record<string, string>; canEdit: boolean }) {
  const router = useRouter();
  const { toast } = useToast();
  const [local, setLocal] = useState(cards);
  const [localCounts, setLocalCounts] = useState(counts);
  const [active, setActive] = useState<LeadRow | null>(null);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [, start] = useTransition();
  useEffect(() => {
    setLocal(cards);
    setLocalCounts(counts);
  }, [cards, counts]);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }), useSensor(KeyboardSensor));
  const byKey = useMemo(() => new Map(stages.map((s) => [s.stage_key, s])), [stages]);

  const commit = (id: number, to: Stage, reason = "", value = "") => {
    const from = Object.keys(local).find((k) => local[k]!.some((l) => l.id === id));
    const lead = from ? local[from]!.find((l) => l.id === id) : undefined;
    if (!from || !lead || from === to.stage_key) return;
    const prev = local;
    const prevCounts = localCounts;
    setLocal({ ...local, [from]: local[from]!.filter((l) => l.id !== id), [to.stage_key]: [{ ...lead, stage_key: to.stage_key }, ...(local[to.stage_key] ?? [])] });
    setLocalCounts({ ...localCounts, [from]: Math.max(0, (localCounts[from] ?? 1) - 1), [to.stage_key]: (localCounts[to.stage_key] ?? 0) + 1 });
    const fd = new FormData();
    fd.set("id", String(id));
    fd.set("stage", to.stage_key);
    if (reason) fd.set("reason", reason);
    if (value) fd.set("won_value", value);
    start(async () => {
      const r = await moveLeadAction(undefined, fd);
      if (r) toast({ kind: r.ok ? "success" : "error", title: r.message });
      if (!r?.ok) {
        setLocal(prev);
        setLocalCounts(prevCounts);
      } else router.refresh();
    });
  };
  const request = (id: number, toKey: string) => {
    const to = byKey.get(toKey);
    if (!to) return;
    if (to.kind === "open") commit(id, to);
    else setAsk({ id, to, reason: "", value: "" });
  };
  const onEnd = (e: DragEndEvent) => {
    setActive(null);
    if (e.over && e.active) request(Number(e.active.id), String(e.over.id));
  };
  const onStart = (e: DragStartEvent) => setActive(Object.values(local).flat().find((l) => l.id === e.active.id) ?? null);

  return (
    <>
      <DndContext id="leads-board" sensors={sensors} onDragStart={onStart} onDragEnd={onEnd} onDragCancel={() => setActive(null)}>
        <div className="-mx-4 overflow-x-auto px-4 pb-3 sm:mx-0 sm:px-0">
          <div className="flex min-w-max gap-3">
            {stages.filter((s) => s.is_active).map((s) => (
              <Column key={s.stage_key} stage={s} total={localCounts[s.stage_key] ?? 0}>
                {(local[s.stage_key] ?? []).map((l) => (
                  <Card key={l.id} l={l} stage={s} stages={stages.filter((x) => x.is_active)} sources={sources} canEdit={canEdit} onMove={request} />
                ))}
                {(local[s.stage_key] ?? []).length === 0 && <p className="rounded-xl border border-dashed border-line px-3 py-6 text-center text-[12px] text-faint">Drop a lead here</p>}
                {(localCounts[s.stage_key] ?? 0) > (local[s.stage_key] ?? []).length && (
                  <Link href={`/admin/leads?tab=list&stage=${s.stage_key}`} className="px-2 py-1 text-center text-[12px] font-semibold text-brand">
                    See all {localCounts[s.stage_key]}
                  </Link>
                )}
              </Column>
            ))}
          </div>
        </div>
        <DragOverlay>{active ? <Card l={active} stage={byKey.get(active.stage_key)} stages={stages} sources={sources} canEdit={false} onMove={() => undefined} overlay /> : null}</DragOverlay>
      </DndContext>

      {ask && (
        <div className="fixed inset-0 z-50 grid place-items-end bg-ink/40 p-3 sm:place-items-center" role="dialog" aria-modal="true" aria-label={`Move to ${ask.to.label}`}>
          <form
            className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl"
            onSubmit={(e) => {
              e.preventDefault();
              if (ask.to.kind === "lost" && ask.reason.trim().length < 3) return toast({ kind: "error", title: "Tell us why it was lost — it helps the next lead." });
              commit(ask.id, ask.to, ask.reason.trim(), ask.value);
              setAsk(null);
            }}
          >
            <h3 className="font-display text-lg font-bold">{ask.to.kind === "won" ? "Nice — a win!" : "Close this lead"}</h3>
            <p className="mt-0.5 text-[13px] text-muted">{ask.to.kind === "won" ? "What is the deal worth? You can skip this." : "A short reason keeps our reports honest."}</p>
            {ask.to.kind === "won" ? (
              <label className="mt-3 block text-[12px] font-medium text-muted">
                Deal value (₹)
                <input inputMode="numeric" value={ask.value} onChange={(e) => setAsk({ ...ask, value: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-line px-3 text-[14px] text-ink outline-none focus:border-brand" autoFocus />
              </label>
            ) : (
              <label className="mt-3 block text-[12px] font-medium text-muted">
                Reason
                <input value={ask.reason} onChange={(e) => setAsk({ ...ask, reason: e.target.value })} maxLength={160} placeholder="e.g. chose a competitor, no budget, wrong number" className="mt-1 h-10 w-full rounded-xl border border-line px-3 text-[14px] text-ink outline-none focus:border-brand" autoFocus />
              </label>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setAsk(null)} className="h-10 rounded-full px-4 text-[13px] font-semibold text-muted hover:bg-mist">
                Cancel
              </button>
              <button className="h-10 rounded-full bg-brand px-5 text-[13px] font-semibold text-white hover:bg-brand-600">Move to {ask.to.label}</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
