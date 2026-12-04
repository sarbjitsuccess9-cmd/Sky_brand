"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { DndContext, DragOverlay, PointerSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { GripVertical, Users } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/lib/utils";

// The team as a tree. Waiting members (joined, not yet placed) can be dragged into a free slot — by their sponsor in the
// member panel, or by the brand for anyone. The server re-checks every move; this only shows where you may drop.
export type TNodeView = { id: number; name: string; parentId: number | null; side: "L" | "M" | "R" | null; status: string; sub: string };
type PlaceFn = (memberId: number, parentId: number, side: "L" | "M" | "R" | null) => Promise<{ ok?: boolean; error?: string; message?: string } | undefined>;

const SIDES: Record<string, { k: "L" | "M" | "R"; l: string }[]> = { binary: [{ k: "L", l: "Left" }, { k: "R", l: "Right" }], trinary: [{ k: "L", l: "Left" }, { k: "M", l: "Middle" }, { k: "R", l: "Right" }] };

function Card({ n, drag }: { n: TNodeView; drag?: boolean }) {
  const d = useDraggable({ id: `w:${n.id}`, disabled: !drag });
  return (
    <div ref={d.setNodeRef} className={cn("flex w-[170px] shrink-0 items-center gap-1.5 rounded-xl border bg-white p-2 text-left shadow-card", d.isDragging && "opacity-40", n.status === "waiting" ? "border-brand/40" : "border-line")}>
      {drag && (
        <button type="button" aria-label={`Drag ${n.name}`} {...d.listeners} {...d.attributes} className="grid size-8 shrink-0 cursor-grab touch-none place-items-center rounded-lg text-muted hover:bg-mist">
          <GripVertical className="size-4" />
        </button>
      )}
      <span className="min-w-0">
        <b className="block truncate text-[13px]">{n.name}</b>
        <span className="block truncate text-[11.5px] text-muted">{n.sub}</span>
      </span>
    </div>
  );
}

function Slot({ id, label }: { id: string; label?: string }) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <div ref={setNodeRef} className={cn("grid h-[52px] w-[170px] shrink-0 place-items-center rounded-xl border-2 border-dashed text-[12px] font-semibold", isOver ? "border-brand bg-brand/10 text-brand" : "border-line text-faint")}>
      Drop here{label ? ` · ${label}` : ""}
    </div>
  );
}

export function TeamTree({ nodes, rootId, structure, width, placeableIds, allowedParentIds, place, maxDepth = 5 }: { nodes: TNodeView[]; rootId: number; structure: string; width: number; placeableIds: number[]; allowedParentIds: number[] | "all"; place: PlaceFn; maxDepth?: number }) {
  const router = useRouter();
  const { toast } = useToast();
  const [, start] = useTransition();
  const [active, setActive] = useState<number | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }));
  const placed = nodes.filter((n) => n.status !== "waiting" || n.id === rootId);
  const waiting = nodes.filter((n) => n.status === "waiting" && placeableIds.includes(n.id));
  const kids = (id: number) => placed.filter((n) => n.parentId === id);
  const fixed = SIDES[structure];
  const canDrop = (id: number) => allowedParentIds === "all" || allowedParentIds.includes(id);

  const end = (e: DragEndEvent) => {
    setActive(null);
    const over = e.over ? String(e.over.id) : "";
    if (!over.startsWith("s:")) return;
    const [, p, s] = over.split(":");
    const memberId = Number(String(e.active.id).slice(2));
    start(async () => {
      const r = await place(memberId, Number(p), s === "n" ? null : (s as "L" | "M" | "R"));
      if (r?.ok) toast({ kind: "success", title: "Placed in the team" });
      else toast({ kind: "error", title: "Couldn't place them", body: r?.error });
      router.refresh();
    });
  };

  const render = (id: number, depth: number): React.ReactNode => {
    const n = nodes.find((x) => x.id === id);
    if (!n) return null;
    const c = kids(id);
    const defs = fixed
      ? fixed.map((f) => ({ key: f.k as "L" | "M" | "R" | null, label: f.l, child: c.find((k) => k.side === f.k) }))
      : [...c.map((child) => ({ key: null, label: "", child })), ...(c.length < (structure === "matrix" ? width : 99) ? [{ key: null, label: "", child: undefined }] : [])];
    const showSlots = depth < maxDepth;
    return (
      <div className="flex flex-col items-center">
        <Card n={n} />
        {showSlots && (c.length > 0 || canDrop(id)) && (
          <div className="mt-2.5 flex items-start gap-2.5 border-t border-line pt-2.5">
            {defs.map((s, i) => (
              <div key={`${id}-${s.key}-${s.child?.id ?? i}`} className="flex flex-col items-center">
                {fixed && <span className="mb-1 text-[10.5px] font-semibold uppercase tracking-wide text-muted">{s.label}</span>}
                {s.child ? render(s.child.id, depth + 1) : canDrop(id) && waiting.length > 0 ? <Slot id={`s:${id}:${s.key ?? "n"}`} /> : <span className="grid h-[52px] w-[170px] place-items-center rounded-xl border border-dashed border-line/70 text-[11.5px] text-faint">{fixed ? "Open" : ""}</span>}
              </div>
            ))}
          </div>
        )}
        {!showSlots && c.length > 0 && <span className="mt-1 text-[11.5px] text-muted">+{c.length} more below</span>}
      </div>
    );
  };

  return (
    <DndContext id="mlmbiz-team" sensors={sensors} onDragStart={(e) => setActive(Number(String(e.active.id).slice(2)))} onDragEnd={end} onDragCancel={() => setActive(null)}>
      {waiting.length > 0 && (
        <div className="mb-3 rounded-2xl border border-brand/30 bg-brand/5 p-3">
          <p className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold text-brand"><Users className="size-4" /> {waiting.length} waiting to be placed — drag into a free slot</p>
          <div className="flex flex-wrap gap-2.5">{waiting.map((w) => <Card key={w.id} n={w} drag />)}</div>
        </div>
      )}
      <div className="overflow-x-auto rounded-2xl border border-line bg-white p-4 pb-6">
        <div className="mx-auto flex w-max min-w-full justify-center">{render(rootId, 0)}</div>
      </div>
      <DragOverlay>{active ? <div className="w-[150px] rounded-xl border border-brand bg-white px-3 py-2 text-[13px] font-bold shadow-lift">{nodes.find((n) => n.id === active)?.name}</div> : null}</DragOverlay>
    </DndContext>
  );
}
