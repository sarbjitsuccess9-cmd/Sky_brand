"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent, type DragStartEvent } from "@dnd-kit/core";
import { GripVertical, Plus, Rocket, Trash2 } from "lucide-react";
import { Sheet } from "@/components/ui/Interactive";
import { Field, FormError, Input, Select, Textarea } from "@/components/ui/Form";
import { useToast } from "@/components/ui/Toast";
import { timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { deleteIdeaAction, moveIdeaAction, promoteIdeaAction, saveIdeaAction } from "./actions";
import { SubmitButton, useActionToast } from "../shared/client";
import type { Idea, Stage } from "./queries";

const COL_TONE: Record<Stage, string> = {
  idea: "bg-gold",
  research: "bg-violet",
  building: "bg-brand",
  launched: "bg-ok",
  parked: "bg-faint",
};

export function IdeaBoard({ initial, stages }: { initial: Idea[]; stages: { value: Stage; label: string; hint: string }[] }) {
  const [ideas, setIdeas] = useState(initial);
  useEffect(() => setIdeas(initial), [initial]);
  const [dragging, setDragging] = useState<Idea | null>(null);
  const [editing, setEditing] = useState<Partial<Idea> | null>(null);
  const [, startTransition] = useTransition();
  const { toast } = useToast();
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor));

  const onStart = (e: DragStartEvent) => setDragging(ideas.find((i) => i.id === Number(e.active.id)) ?? null);
  const onEnd = (e: DragEndEvent) => {
    setDragging(null);
    const id = Number(e.active.id);
    const to = e.over?.id as Stage | undefined;
    const idea = ideas.find((i) => i.id === id);
    if (!idea || !to || idea.stage === to) return;
    const prev = ideas;
    setIdeas((xs) => xs.map((x) => (x.id === id ? { ...x, stage: to, sort_order: 9999 } : x)));
    startTransition(async () => {
      const r = await moveIdeaAction(id, to);
      if (r?.ok) toast({ kind: "success", title: r.message ?? "Moved" });
      else {
        setIdeas(prev);
        toast({ kind: "error", title: "Couldn't move that card", body: r?.error });
      }
    });
  };

  return (
    <>
      <DndContext id="idea-board" sensors={sensors} onDragStart={onStart} onDragEnd={onEnd} onDragCancel={() => setDragging(null)}>
        <div className="no-scrollbar -mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:grid lg:grid-cols-5 lg:overflow-visible lg:px-0">
          {stages.map((st) => {
            const col = ideas.filter((i) => i.stage === st.value).sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
            return (
              <Column key={st.value} stage={st} count={col.length} onAdd={() => setEditing({ stage: st.value, score: 50 })}>
                {col.map((i) => (
                  <Card key={i.id} idea={i} onOpen={() => setEditing(i)} />
                ))}
                {col.length === 0 && <p className="rounded-xl border border-dashed border-line px-3 py-6 text-center text-[12px] text-faint">Drop a card here</p>}
              </Column>
            );
          })}
        </div>
        <DragOverlay>{dragging ? <CardBody idea={dragging} lifted /> : null}</DragOverlay>
      </DndContext>
      <IdeaSheet idea={editing} stages={stages} onClose={() => setEditing(null)} />
    </>
  );
}

function Column({ stage, count, onAdd, children }: { stage: { value: Stage; label: string; hint: string }; count: number; onAdd: () => void; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: stage.value });
  return (
    <section
      ref={setNodeRef}
      data-stage={stage.value}
      className={cn("flex w-[80vw] max-w-[320px] shrink-0 snap-start flex-col rounded-2xl bg-mist-2/60 p-3 transition lg:w-auto lg:max-w-none", isOver && "bg-brand-50 ring-2 ring-brand/40")}
    >
      <header className="mb-3 flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <span className={cn("size-2.5 rounded-full", COL_TONE[stage.value])} />
          <h2 className="text-[13.5px] font-bold">{stage.label}</h2>
          <span className="rounded-full bg-white px-1.5 text-[11px] font-semibold text-muted">{count}</span>
        </div>
        <button onClick={onAdd} className="grid size-7 place-items-center rounded-full text-muted transition hover:bg-white hover:text-brand" aria-label={`Add idea to ${stage.label}`}>
          <Plus className="size-4" />
        </button>
      </header>
      <p className="-mt-2 mb-3 px-1 text-[11px] text-faint">{stage.hint}</p>
      <div className="flex flex-1 flex-col gap-2">{children}</div>
    </section>
  );
}

function Card({ idea, onOpen }: { idea: Idea; onOpen: () => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: String(idea.id) });
  return (
    <div ref={setNodeRef} className={cn(isDragging && "opacity-30")} data-idea={idea.id}>
      <CardBody idea={idea} onOpen={onOpen} handle={<button {...attributes} {...listeners} className="grid size-7 shrink-0 cursor-grab touch-none place-items-center rounded-lg text-faint hover:bg-mist hover:text-ink active:cursor-grabbing" aria-label={`Drag ${idea.title}`}><GripVertical className="size-4" /></button>} />
    </div>
  );
}

function CardBody({ idea, onOpen, handle, lifted }: { idea: Idea; onOpen?: () => void; handle?: React.ReactNode; lifted?: boolean }) {
  return (
    <article className={cn("group rounded-xl border border-line bg-white p-3 transition", lifted ? "rotate-2 shadow-lift" : "hover:shadow-card")}>
      <div className="flex items-start gap-1.5">
        <button onClick={onOpen} className="min-w-0 flex-1 text-left">
          <p className="text-[13.5px] font-semibold leading-snug group-hover:text-brand">{idea.title}</p>
          {idea.market && <p className="mt-0.5 truncate text-[11.5px] text-muted">{idea.market}</p>}
        </button>
        {handle}
      </div>
      {idea.description && <p className="mt-1.5 line-clamp-2 text-[12px] text-muted">{idea.description}</p>}
      <div className="mt-2.5 flex items-center gap-2">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-mist-2">
          <div className={cn("h-full rounded-full", idea.score >= 75 ? "bg-ok" : idea.score >= 50 ? "bg-brand" : "bg-gold")} style={{ width: `${idea.score}%` }} />
        </div>
        <span className="text-[11px] font-semibold tabular-nums text-muted">{idea.score}</span>
      </div>
      <p className="mt-1.5 text-[10.5px] text-faint" suppressHydrationWarning>Updated {timeAgo(idea.updated_at)}</p>
    </article>
  );
}

function IdeaSheet({ idea, stages, onClose }: { idea: Partial<Idea> | null; stages: { value: Stage; label: string }[]; onClose: () => void }) {
  const [state, action] = useActionState(saveIdeaAction, undefined);
  const [score, setScore] = useState(50);
  useEffect(() => setScore(idea?.score ?? 50), [idea]);
  useActionToast(state, onClose);
  return (
    <Sheet open={Boolean(idea)} onClose={onClose} title={idea?.id ? "Edit idea" : "New idea"}>
      {idea && (
        <form key={idea.id ?? `new-${idea.stage}`} action={action} className="space-y-4 p-5">
          {idea.id && <input type="hidden" name="id" value={idea.id} />}
          <FormError message={state?.error} />
          <Field label="Idea" htmlFor="i-title">
            <Input id="i-title" name="title" required defaultValue={idea.title} placeholder="Corporate gifting boxes" autoFocus />
          </Field>
          <Field label="Who is it for?" htmlFor="i-market">
            <Input id="i-market" name="market" defaultValue={idea.market ?? ""} placeholder="HR teams at startups" />
          </Field>
          <Field label="Notes" htmlFor="i-desc">
            <Textarea id="i-desc" name="description" rows={4} defaultValue={idea.description ?? ""} placeholder="The problem, the offer, the price you'd charge…" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Stage" htmlFor="i-stage">
              <Select id="i-stage" name="stage" defaultValue={idea.stage ?? "idea"}>
                {stages.map((s) => (
                  <option key={s.value} value={s.value}>{s.label}</option>
                ))}
              </Select>
            </Field>
            <Field label={`Confidence · ${score}`} htmlFor="i-score">
              <input id="i-score" name="score" type="range" min={0} max={100} value={score} onChange={(e) => setScore(Number(e.target.value))} className="mt-3 w-full accent-brand" />
            </Field>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
            {idea.id ? (
              <div className="flex gap-3">
                <button formAction={promoteIdeaAction} className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-brand">
                  <Rocket className="size-4" /> Turn into a product
                </button>
                <button formAction={deleteIdeaAction} className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-sale">
                  <Trash2 className="size-4" /> Delete
                </button>
              </div>
            ) : (
              <span />
            )}
            <SubmitButton>{idea.id ? "Save" : "Add idea"}</SubmitButton>
          </div>
        </form>
      )}
    </Sheet>
  );
}
