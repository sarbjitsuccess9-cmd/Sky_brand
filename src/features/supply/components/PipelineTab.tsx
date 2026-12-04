"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowDown, Building2, GripVertical, Lock, Plus, ShoppingBag, Trash2, Truck, User, Warehouse, Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatINR } from "@/lib/format";
import { CallbackButton, LiveChatButton } from "@/features/support/components/SupportActions";
import { createPipelineAction, deletePipelineAction, deleteReorderRuleAction, savePipelineAction, saveReorderRuleAction } from "../actions";
import { CHANNELS, STEP_KINDS, type ConnRow, type PipelineRow, type ProductOpt, type ReorderRow, type ServiceRow, type StepKind, type StepRow, type StoreRow } from "../types";
import type { Theme } from "./theme";
import { Spin, useRun } from "./hooks";

const ICON: Record<StepKind, typeof Truck> = { supplier: Truck, warehouse: Warehouse, me: Building2, channel: ShoppingBag, customer: User, automation: Zap };
type Draft = StepRow & { key: string };
const uid = () => Math.random().toString(36).slice(2, 9);
const toDraft = (s: StepRow): Draft => ({ ...s, key: uid() });

type Props = {
  allowed: boolean;
  host: "engine" | "seller";
  pipelines: PipelineRow[];
  connections: ConnRow[];
  stores: StoreRow[];
  services: ServiceRow[];
  products: ProductOpt[];
  rules: ReorderRow[];
  t: Theme;
};

export function PipelineTab(p: Props) {
  if (!p.allowed) return <Locked {...p} />;
  return <Builder {...p} />;
}

/* ── Preview for plans below Ascend ───────────────────────────────────────────────────────── */
function Locked({ t, host }: Props) {
  return (
    <div className={cn(t.card, "overflow-hidden")}>
      <div className="grid gap-0 lg:grid-cols-[1.2fr_1fr]">
        <div className="p-6 sm:p-8">
          <span className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-bold", t.accentBg)}>
            <Lock className="size-3.5" /> Opens with the Ascend plan
          </span>
          <h3 className={cn("mt-3 font-display text-2xl font-bold tracking-tight", t.strong)}>Build your own supply chain</h3>
          <p className={cn("mt-2 max-w-lg text-[14.5px]", t.muted)}>
            Drag suppliers, warehouses, sales channels and automation into the order your goods travel — from the people who make them to the customer who opens the box. Add reorder rules so stock never runs out.
          </p>
          <ul className={cn("mt-4 space-y-1.5 text-[14px]", t.strong)}>
            {["Link real suppliers you've connected with", "Store goods at a Sky warehouse near you", "Reorder rules that watch your stock", "Automation services at any step"].map((x) => (
              <li key={x} className="flex gap-2"><span className={t.accent}>✓</span> {x}</li>
            ))}
          </ul>
          <div className="mt-6 flex flex-wrap gap-2">
            <Link href={host === "engine" ? "/engine/billing" : "/you#plans"} className={t.btn}>See plans</Link>
            <CallbackButton topic="pipeline" label="Ask our team to build it with you" />
            <LiveChatButton topic="pipeline" variant="outline" label="Live chat" />
          </div>
        </div>
        <div className={cn("relative flex flex-col items-center justify-center gap-2 p-6", t.soft)} aria-hidden>
          {STEP_KINDS.filter((k) => k.kind !== "automation").map((k, i, a) => {
            const Icon = ICON[k.kind];
            return (
              <div key={k.kind} className="flex w-full max-w-[260px] flex-col items-center gap-2 opacity-70">
                <div className={cn(t.card, "flex w-full items-center gap-3 px-4 py-3")}>
                  <span className={cn("grid size-9 place-items-center rounded-lg", t.accentBg)}><Icon className="size-4" /></span>
                  <span className={cn("text-[14px] font-semibold", t.strong)}>{k.label}</span>
                </div>
                {i < a.length - 1 && <ArrowDown className={cn("size-4", t.faint)} />}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ── Builder ─────────────────────────────────────────────────────────────────────────────── */
function Builder({ pipelines, connections, stores, services, products, rules, t }: Props) {
  const { run, pending } = useRun();
  const [activeId, setActiveId] = useState<number | null>(pipelines[0]?.id ?? null);
  const current = pipelines.find((x) => x.id === activeId) ?? pipelines[0] ?? null;
  const accepted = connections.filter((c) => c.status === "accepted");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        {pipelines.map((x) => (
          <button key={x.id} className={current?.id === x.id ? t.chipOn : t.chip} onClick={() => setActiveId(x.id)}>{x.name}</button>
        ))}
        <button className={t.btnSmOut} disabled={pending} onClick={() => run(() => createPipelineAction(pipelines.length ? `Pipeline ${pipelines.length + 1}` : "My supply chain"), (r) => r.id && setActiveId(r.id))}>
          <Spin on={pending} /> <Plus className="size-4" /> New pipeline
        </button>
        <CallbackButton topic="pipeline" label="Our professionals can guide you" className="ml-auto" />
      </div>

      {current ? (
        <Editor key={current.id} pipeline={current} accepted={accepted} stores={stores} services={services} t={t} onDeleted={() => setActiveId(null)} />
      ) : (
        <div className={cn(t.card, "p-10 text-center")}>
          <p className={cn("font-display text-lg font-bold", t.strong)}>Draw your first supply chain</p>
          <p className={cn("mx-auto mt-1 max-w-md text-[14px]", t.muted)}>We'll start you with Supplier → Warehouse → Your business → Sales channel → Customer. Reorder it any way you like.</p>
        </div>
      )}

      <Reorder rules={rules} products={products} accepted={accepted} t={t} />
    </div>
  );
}

function Editor({ pipeline, accepted, stores, services, t, onDeleted }: { pipeline: PipelineRow; accepted: ConnRow[]; stores: StoreRow[]; services: ServiceRow[]; t: Theme; onDeleted: () => void }) {
  const { run, pending } = useRun();
  const [name, setName] = useState(pipeline.name);
  const [status, setStatus] = useState(pipeline.status);
  const [steps, setSteps] = useState<Draft[]>(() => pipeline.steps.map(toDraft));
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => dirty && e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const ids = useMemo(() => steps.map((s) => s.key), [steps]);
  const change = (next: Draft[]) => (setSteps(next), setDirty(true));
  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    change(arrayMove(steps, ids.indexOf(String(e.active.id)), ids.indexOf(String(e.over.id))));
  };
  const patch = (key: string, d: Partial<Draft>) => change(steps.map((s) => (s.key === key ? { ...s, ...d } : s)));

  const save = () =>
    run(
      () => savePipelineAction({ id: pipeline.id, name, status, steps: steps.map(({ key: _k, id: _id, ...s }) => s) }),
      () => setDirty(false),
    );

  return (
    <div className={cn(t.card, "p-4 sm:p-5")}>
      <div className="flex flex-wrap items-end gap-3">
        <label className="min-w-[200px] flex-1 text-[12px] font-bold uppercase tracking-wider">
          <span className={t.faint}>Pipeline name</span>
          <input value={name} onChange={(e) => (setName(e.target.value), setDirty(true))} maxLength={120} className={cn(t.input, "mt-1 normal-case tracking-normal")} />
        </label>
        <label className="text-[12px] font-bold uppercase tracking-wider">
          <span className={t.faint}>Status</span>
          <select value={status} onChange={(e) => (setStatus(e.target.value as typeof status), setDirty(true))} className={cn(t.input, "mt-1 w-36 normal-case tracking-normal")}>
            <option value="draft">Draft</option>
            <option value="active">Active</option>
            <option value="paused">Paused</option>
          </select>
        </label>
        <button className={t.btn} disabled={pending || !dirty} onClick={save}><Spin on={pending} /> {dirty ? "Save pipeline" : "Saved"}</button>
        <button className={t.btnOut} disabled={pending} onClick={() => window.confirm("Delete this pipeline?") && run(() => deletePipelineAction(pipeline.id), onDeleted)} aria-label="Delete pipeline"><Trash2 className="size-4" /></button>
      </div>

      {/* chain summary */}
      <div className="no-scrollbar mt-5 flex items-center gap-1.5 overflow-x-auto pb-1" aria-label="Chain summary">
        {steps.map((s, i) => {
          const Icon = ICON[s.kind];
          return (
            <div key={s.key} className="flex shrink-0 items-center gap-1.5">
              <span className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12.5px] font-semibold", t.accentBg)}><Icon className="size-3.5" /> {s.label}</span>
              {i < steps.length - 1 && <span className={t.faint}>→</span>}
            </div>
          );
        })}
      </div>

      <DndContext id="supply-pipeline-dnd" sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
          <ol className="mt-4 space-y-2">
            {steps.map((s, i) => (
              <StepCard key={s.key} step={s} index={i} accepted={accepted} stores={stores} services={services} t={t} onPatch={(d) => patch(s.key, d)} onRemove={() => change(steps.filter((x) => x.key !== s.key))} />
            ))}
          </ol>
        </SortableContext>
      </DndContext>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className={cn("text-[12px] font-bold uppercase tracking-wider", t.faint)}>Add a step</span>
        {STEP_KINDS.map((k) => {
          const Icon = ICON[k.kind];
          return (
            <button key={k.kind} className={t.btnSmOut} title={k.hint} onClick={() => change([...steps, { key: uid(), kind: k.kind, label: k.label, ref_type: null, ref_id: null, config: {} }])}>
              <Icon className="size-3.5" /> {k.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function StepCard({ step, index, accepted, stores, services, t, onPatch, onRemove }: { step: Draft; index: number; accepted: ConnRow[]; stores: StoreRow[]; services: ServiceRow[]; t: Theme; onPatch: (d: Partial<Draft>) => void; onRemove: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: step.key });
  const Icon = ICON[step.kind];
  const note = typeof step.config.note === "string" ? step.config.note : "";

  const options: { value: string; label: string; refType: string }[] =
    step.kind === "supplier"
      ? accepted.map((c) => ({ value: String(c.id), label: c.name, refType: "connection" }))
      : step.kind === "warehouse"
        ? stores.map((s) => ({ value: String(s.id), label: s.name, refType: "store" }))
        : step.kind === "channel"
          ? CHANNELS.map((c) => ({ value: c.key, label: c.label, refType: "channel" }))
          : step.kind === "automation"
            ? services.filter((s) => s.status === "live").map((s) => ({ value: String(s.id), label: `${s.name} — ${formatINR(s.price)}`, refType: "service" }))
            : [];
  const defaults = STEP_KINDS.find((k) => k.kind === step.kind)?.label;

  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={cn(t.card, "flex flex-wrap items-center gap-3 p-3", isDragging && "z-10 shadow-xl ring-2 ring-brand/40")}>
      <button className={cn("cursor-grab touch-none rounded-lg p-1.5 active:cursor-grabbing", t.faint)} aria-label={`Drag step ${index + 1}`} {...attributes} {...listeners}>
        <GripVertical className="size-5" />
      </button>
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", t.accentBg)}><Icon className="size-5" /></span>
      <div className="grid min-w-[220px] flex-1 gap-2 sm:grid-cols-2">
        <input value={step.label} onChange={(e) => onPatch({ label: e.target.value })} maxLength={160} className={t.input} aria-label="Step name" />
        {options.length > 0 || step.kind === "supplier" || step.kind === "warehouse" ? (
          <select
            value={step.ref_id ?? ""}
            onChange={(e) => {
              const o = options.find((x) => x.value === e.target.value);
              onPatch(o ? { ref_type: o.refType, ref_id: o.value, label: step.label === defaults || options.some((x) => x.label === step.label) ? o.label.split(" — ")[0]! : step.label } : { ref_type: null, ref_id: null });
            }}
            className={t.input}
            aria-label="Linked to"
          >
            <option value="">{step.kind === "supplier" && !accepted.length ? "Connect with a supplier first" : "Not linked yet"}</option>
            {options.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        ) : (
          <input value={note} onChange={(e) => onPatch({ config: { ...step.config, note: e.target.value } })} placeholder={step.kind === "me" ? "e.g. Packing & quality check in-house" : "e.g. Delivery in 3–5 days"} maxLength={200} className={t.input} aria-label="Note" />
        )}
      </div>
      <button className={cn("rounded-lg p-2", t.faint)} onClick={onRemove} aria-label="Remove step"><Trash2 className="size-4" /></button>
    </li>
  );
}

/* ── Reorder rules ───────────────────────────────────────────────────────────────────────── */
function Reorder({ rules, products, accepted, t }: { rules: ReorderRow[]; products: ProductOpt[]; accepted: ConnRow[]; t: Theme }) {
  const { run, pending } = useRun();
  const [product, setProduct] = useState("");
  const [point, setPoint] = useState("10");
  const [qty, setQty] = useState("50");
  const [supplier, setSupplier] = useState("");
  const free = products.filter((p) => !rules.some((r) => r.product_id === p.id));

  return (
    <section className={cn(t.card, "p-4 sm:p-5")}>
      <h3 className={cn("font-display text-[16px] font-bold", t.strong)}>Stock reorder rules</h3>
      <p className={cn("text-[13px]", t.muted)}>When a product's stock falls to the reorder point, we raise a purchase request to the supplier you pick.</p>
      {rules.length > 0 && (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[560px] text-[13.5px]">
            <thead>
              <tr className={cn("text-left text-[11px] uppercase tracking-wider", t.faint)}>
                <th className="py-2 pr-3">Product</th><th className="pr-3">Stock now</th><th className="pr-3">Reorder at</th><th className="pr-3">Order qty</th><th className="pr-3">Supplier</th><th />
              </tr>
            </thead>
            <tbody>
              {rules.map((r) => (
                <tr key={r.id} className={cn("border-t", t.line, t.strong)}>
                  <td className="py-2.5 pr-3 font-medium">{r.product_name}</td>
                  <td className={cn("pr-3 tabular-nums", r.stock <= r.reorder_point && "font-bold text-sale")}>{r.stock}{r.stock <= r.reorder_point ? " · low" : ""}</td>
                  <td className="pr-3 tabular-nums">{r.reorder_point}</td>
                  <td className="pr-3 tabular-nums">{r.reorder_qty}</td>
                  <td className="pr-3">{r.supplier_name ?? <span className={t.muted}>Not chosen</span>}</td>
                  <td className="text-right"><button className={cn("rounded-lg p-2", t.faint)} aria-label="Remove rule" onClick={() => run(() => deleteReorderRuleAction(r.id))}><Trash2 className="size-4" /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {products.length === 0 ? (
        <p className={cn("mt-3 text-[13.5px]", t.muted)}>Add products to your catalogue first, then set reorder rules here.</p>
      ) : (
        <form
          className="mt-4 grid gap-2 sm:grid-cols-[1.4fr_90px_90px_1.2fr_auto]"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => saveReorderRuleAction({ product_id: Number(product), reorder_point: Number(point), reorder_qty: Number(qty), supplier_connection_id: supplier ? Number(supplier) : null }), () => setProduct(""));
          }}
        >
          <select value={product} onChange={(e) => setProduct(e.target.value)} className={t.input} aria-label="Product" required>
            <option value="">Choose a product…</option>
            {free.map((p) => (
              <option key={p.id} value={p.id}>{p.name} (stock {p.stock})</option>
            ))}
          </select>
          <input value={point} onChange={(e) => setPoint(e.target.value)} inputMode="numeric" className={t.input} aria-label="Reorder point" title="Reorder when stock reaches" />
          <input value={qty} onChange={(e) => setQty(e.target.value)} inputMode="numeric" className={t.input} aria-label="Order quantity" title="Order this many" />
          <select value={supplier} onChange={(e) => setSupplier(e.target.value)} className={t.input} aria-label="Supplier">
            <option value="">{accepted.length ? "Choose a supplier…" : "No connected suppliers yet"}</option>
            {accepted.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          <button className={t.btn} disabled={pending || !product}><Spin on={pending} /> Add rule</button>
        </form>
      )}
    </section>
  );
}
