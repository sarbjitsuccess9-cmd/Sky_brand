"use client";

import Link from "next/link";
import { useActionState, useEffect, useMemo, useState, useTransition } from "react";
import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent, type DragStartEvent } from "@dnd-kit/core";
import { ArrowRight, Check, ChevronRight, GripVertical, Hammer, Heart, Lightbulb, Moon, Plus, Rocket, Search, Sparkles, Trash2, type LucideIcon } from "lucide-react";
import { Sheet } from "@/components/ui/Interactive";
import { Field, FormError, Input, Textarea } from "@/components/ui/Form";
import { Img } from "@/components/ui/Bits";
import { useToast } from "@/components/ui/Toast";
import { CountUp } from "@/components/motion/Motion";
import { formatCompact, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { deleteIdeaAction, moveIdeaAction, promoteIdeaAction, saveIdeaAction, voteIdeaAction } from "./actions";
import { SubmitButton, useActionToast } from "../shared/client";
import { HeroShell, IdeasIllustration, ProgressRing } from "../shared/ui-visual";
import type { Idea, Stage, StarterIdea } from "./queries";

type StageDef = { value: Stage; label: string; hint: string };

const UI: Record<Stage, { color: string; icon: LucideIcon; blurb: string }> = {
  idea: { color: "#f59e0b", icon: Lightbulb, blurb: "Capture it before it slips away." },
  research: { color: "#8b5cf6", icon: Search, blurb: "Find out if people would pay for it." },
  building: { color: "#1463ff", icon: Hammer, blurb: "Photos, price, first batch." },
  launched: { color: "#12b76a", icon: Rocket, blurb: "Live. Now make it grow." },
  parked: { color: "#94a3b8", icon: Moon, blurb: "Nothing is lost. Come back anytime." },
};
const ORDER: Stage[] = ["idea", "research", "building", "launched"];

function meter(score: number) {
  if (score >= 80) return { label: "Very sure", from: "#12b76a", to: "#6ee7b7" };
  if (score >= 60) return { label: "Strong", from: "#1463ff", to: "#22d3ee" };
  if (score >= 40) return { label: "Promising", from: "#8b5cf6", to: "#1463ff" };
  return { label: "Early hunch", from: "#f59e0b", to: "#fbbf24" };
}

/** Plain-language next step by stage and confidence. */
function nextStep(i: Pick<Idea, "stage" | "score" | "description">): string {
  switch (i.stage) {
    case "idea":
      return i.description ? "Ask 3 people if they would buy it, and at what price." : "Write who it is for and what they would pay.";
    case "research":
      return i.score >= 70 ? "You sound sure. Price it and make one sample." : "Talk to 5 possible customers this week.";
    case "building":
      return "Turn it into a product: photos, price, publish.";
    case "launched":
      return "Tell your customers. A ₹500 ad is a good start.";
    default:
      return "Revisit after your next launch.";
  }
}

export function IdeaBoard({ initial, stages, starters }: { initial: Idea[]; stages: StageDef[]; starters: StarterIdea[] }) {
  const [ideas, setIdeas] = useState(initial);
  useEffect(() => setIdeas(initial), [initial]);
  const [dragging, setDragging] = useState<Idea | null>(null);
  const [editing, setEditing] = useState<Partial<Idea> | null>(null);
  const [, startTransition] = useTransition();
  const { toast } = useToast();
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor));

  const stats = useMemo(() => {
    const live = ideas.filter((i) => i.stage !== "parked");
    return {
      total: ideas.length,
      avg: live.length ? Math.round(live.reduce((n, i) => n + i.score, 0) / live.length) : 0,
      by: Object.fromEntries(stages.map((s) => [s.value, ideas.filter((i) => i.stage === s.value).length])) as Record<Stage, number>,
    };
  }, [ideas, stages]);

  const move = (id: number, to: Stage) => {
    const idea = ideas.find((i) => i.id === id);
    if (!idea || idea.stage === to) return;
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
  const vote = (id: number) => {
    setIdeas((xs) => xs.map((x) => (x.id === id ? { ...x, votes: x.votes + 1 } : x)));
    startTransition(async () => {
      const r = await voteIdeaAction(id);
      if (!r?.ok) {
        setIdeas((xs) => xs.map((x) => (x.id === id ? { ...x, votes: x.votes - 1 } : x)));
        toast({ kind: "error", title: "Couldn't save that", body: r?.error });
      }
    });
  };
  const onStart = (e: DragStartEvent) => setDragging(ideas.find((i) => i.id === Number(e.active.id)) ?? null);
  const onEnd = (e: DragEndEvent) => {
    setDragging(null);
    const to = e.over?.id as Stage | undefined;
    if (to) move(Number(e.active.id), to);
  };
  const fromStarter = (s: StarterIdea) =>
    setEditing({ title: s.name, market: s.sector.replace(/-/g, " "), description: [s.tagline, s.time_to_launch ? `Typical time to launch: ${s.time_to_launch}.` : ""].filter(Boolean).join(" "), stage: "idea", score: 50 });

  return (
    <div className="space-y-5">
      {/* Hero */}
      <HeroShell glow="bg-gold/30">
        <div className="grid items-center gap-6 lg:grid-cols-[1.2fr_1fr]">
          <div>
            <p className="eyebrow text-gold">Run · Idea vault</p>
            <h1 className="mt-2 font-display text-[28px] font-extrabold leading-tight tracking-tight sm:text-4xl">
              From spark to <span className="font-serif font-normal italic text-glow">shelf</span>
            </h1>
            <p className="mt-2 max-w-md text-[14.5px] text-white/70">Park every idea, say how sure you are, and drag it forward as it becomes real. Ready? Turn it into a product in one tap.</p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button onClick={() => setEditing({ stage: "idea", score: 50 })} className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-[14.5px] font-bold text-ink shadow-glow transition active:scale-95">
                <Plus className="size-5" /> New idea
              </button>
              {stats.total > 0 && (
                <div className="flex items-center gap-4 text-[12px] text-white/60">
                  <span><b className="block font-display text-xl text-white"><CountUp to={stats.total} /></b>ideas</span>
                  <span><b className="block font-display text-xl text-white"><CountUp to={stats.avg} suffix="%" /></b>avg. sure</span>
                  <span><b className="block font-display text-xl text-white"><CountUp to={stats.by.launched ?? 0} /></b>launched</span>
                </div>
              )}
            </div>
          </div>
          <IdeasIllustration className="hidden h-40 w-full lg:block" />
        </div>
        {/* Pipeline strip */}
        <ol className="no-scrollbar mt-5 flex items-center gap-1 overflow-x-auto border-t border-white/10 pt-4">
          {ORDER.map((s, i) => {
            const u = UI[s];
            const st = stages.find((x) => x.value === s)!;
            return (
              <li key={s} className="flex shrink-0 items-center gap-1">
                <span className="flex items-center gap-2 rounded-full bg-white/[.08] py-1.5 pl-2 pr-3.5 ring-1 ring-white/10">
                  <span className="grid size-7 place-items-center rounded-full text-white" style={{ background: u.color }}><u.icon className="size-3.5" /></span>
                  <span className="text-[12.5px] font-semibold">{st.label}</span>
                  <span className="rounded-full bg-white/15 px-1.5 text-[11px] font-bold tabular-nums">{stats.by[s]}</span>
                </span>
                {i < ORDER.length - 1 && <ChevronRight className="size-4 text-white/30" />}
              </li>
            );
          })}
        </ol>
      </HeroShell>

      {ideas.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-line bg-white p-6 text-center sm:p-10">
          <span className="mx-auto grid size-14 place-items-center rounded-3xl bg-gold/20 text-amber-700"><Lightbulb className="size-7" /></span>
          <h2 className="mt-4 font-display text-xl font-bold">Your vault is waiting for its first spark</h2>
          <p className="mx-auto mt-1 max-w-md text-[14px] text-muted">Every business you admire began as a rough note like this. Write yours down, or borrow a proven idea below and make it yours.</p>
        </div>
      ) : (
        <DndContext id="idea-board" sensors={sensors} onDragStart={onStart} onDragEnd={onEnd} onDragCancel={() => setDragging(null)}>
          <div className="no-scrollbar -mx-4 flex snap-x items-start gap-4 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:grid lg:grid-cols-4 lg:overflow-visible lg:px-0 [&>*]:min-w-0">
            {stages.map((st) => {
              const col = ideas.filter((i) => i.stage === st.value).sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
              return (
                <Lane key={st.value} stage={st} count={col.length} onAdd={() => setEditing({ stage: st.value, score: 50 })}>
                  {col.map((i) => (
                    <DraggableCard key={i.id} idea={i} onOpen={() => setEditing(i)} onVote={() => vote(i.id)} onMove={(to) => move(i.id, to)} />
                  ))}
                  {col.length === 0 && (
                    <div className="grid place-items-center gap-1 rounded-2xl border-2 border-dashed border-line/80 px-3 py-8 text-center">
                      <span className="grid size-9 place-items-center rounded-full bg-white text-faint">{(() => { const I = UI[st.value].icon; return <I className="size-4" />; })()}</span>
                      <p className="text-[12px] font-medium text-faint">{UI[st.value].blurb}</p>
                      <p className="text-[11px] text-faint">Drag a card here</p>
                    </div>
                  )}
                </Lane>
              );
            })}
          </div>
          <DragOverlay>{dragging ? <CardBody idea={dragging} lifted /> : null}</DragOverlay>
        </DndContext>
      )}

      {/* Starter ideas */}
      {starters.length > 0 && (
        <section>
          <div className="mb-3 flex items-end justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 font-display text-[18px] font-bold tracking-tight"><Sparkles className="size-4.5 text-gold" /> Need a spark?</h2>
              <p className="text-[13px] text-muted">Proven business ideas from the Sky directory. Tap one to add it to your board.</p>
            </div>
            <Link href="/business" className="hidden min-h-[44px] items-center text-[13px] font-semibold text-brand sm:inline-flex">Browse all <ArrowRight className="ml-1 size-3.5" /></Link>
          </div>
          <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
            {starters.map((s) => (
              <button key={s.slug} onClick={() => fromStarter(s)} className="group relative w-[240px] shrink-0 snap-start overflow-hidden rounded-3xl bg-night text-left text-white transition active:scale-[.98] sm:w-[260px]">
                <Img src={s.image ?? ""} alt="" className="h-28 w-full opacity-70 transition duration-700 group-hover:scale-105" />
                <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-t from-night to-transparent" />
                <span className="absolute left-3 top-3 rounded-full bg-white/15 px-2.5 py-1 text-[10.5px] font-bold capitalize backdrop-blur">{s.mode}</span>
                <div className="p-4 pt-2">
                  <p className="font-display text-[15px] font-bold leading-snug">{s.name}</p>
                  <p className="mt-1 line-clamp-2 min-h-[36px] text-[12px] text-white/65">{s.tagline}</p>
                  <div className="mt-3 flex items-center justify-between text-[11.5px]">
                    <span className="text-white/60">{s.investment_min ? `from ₹${formatCompact(s.investment_min)}` : "Low cost"}{s.time_to_launch ? ` · ${s.time_to_launch}` : ""}</span>
                    <span className="grid size-8 place-items-center rounded-full bg-brand"><Plus className="size-4" /></span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}
      <IdeaSheet idea={editing} stages={stages} onClose={() => setEditing(null)} />
    </div>
  );
}

function Lane({ stage, count, onAdd, children }: { stage: StageDef; count: number; onAdd: () => void; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: stage.value });
  const u = UI[stage.value];
  const parked = stage.value === "parked";
  return (
    <section
      ref={setNodeRef}
      data-stage={stage.value}
      style={{ backgroundImage: `linear-gradient(180deg, ${u.color}1f, transparent 160px)`, borderTopColor: u.color }}
      className={cn(
        "flex w-[84vw] max-w-[330px] shrink-0 snap-start flex-col rounded-3xl border border-line border-t-4 bg-white/70 p-3 transition lg:w-auto lg:max-w-none",
        parked && "lg:col-span-4 lg:max-w-none",
        isOver && "scale-[1.01] bg-brand-50 ring-2 ring-brand/50",
      )}
    >
      <header className="mb-3 flex items-center gap-2.5 px-1">
        <span className="grid size-10 shrink-0 place-items-center rounded-2xl text-white" style={{ background: u.color }}><u.icon className="size-5" /></span>
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-2 font-display text-[15px] font-bold leading-tight">
            {stage.label}
            <span className="rounded-full bg-white px-2 text-[11px] font-bold tabular-nums text-muted ring-1 ring-line">{count}</span>
          </h2>
          <p className="truncate text-[11.5px] text-muted">{stage.hint}</p>
        </div>
        <button onClick={onAdd} className="grid size-11 shrink-0 place-items-center rounded-full text-muted transition hover:bg-white hover:text-brand active:scale-90" aria-label={`Add idea to ${stage.label}`}>
          <Plus className="size-5" />
        </button>
      </header>
      <div className={cn("flex flex-1 flex-col gap-3", parked && "lg:grid lg:grid-cols-3 lg:items-start")}>{children}</div>
    </section>
  );
}

function DraggableCard({ idea, onOpen, onVote, onMove }: { idea: Idea; onOpen: () => void; onVote: () => void; onMove: (to: Stage) => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: String(idea.id) });
  return (
    <div ref={setNodeRef} className={cn(isDragging && "opacity-30")} data-idea={idea.id}>
      <CardBody
        idea={idea}
        onOpen={onOpen}
        onVote={onVote}
        onMove={onMove}
        handle={
          <button {...attributes} {...listeners} className="grid size-11 shrink-0 cursor-grab touch-none place-items-center rounded-xl text-faint hover:bg-mist hover:text-ink active:cursor-grabbing" aria-label={`Drag ${idea.title}`}>
            <GripVertical className="size-5" />
          </button>
        }
      />
    </div>
  );
}

function CardBody({ idea, onOpen, onVote, onMove, handle, lifted }: { idea: Idea; onOpen?: () => void; onVote?: () => void; onMove?: (to: Stage) => void; handle?: React.ReactNode; lifted?: boolean }) {
  const m = meter(idea.score);
  const u = UI[idea.stage];
  const idx = ORDER.indexOf(idea.stage);
  const nxt = idx >= 0 && idx < ORDER.length - 1 ? ORDER[idx + 1] : null;
  return (
    <article className={cn("group overflow-hidden rounded-2xl border border-line bg-white transition", lifted ? "rotate-2 shadow-lift" : "hover:shadow-card")}>
      <div className="flex items-start gap-1 p-3 pb-2 pr-1.5">
        <button onClick={onOpen} className="min-w-0 flex-1 py-1 text-left">
          {idea.market && <span className="mb-1.5 inline-block max-w-full truncate rounded-full px-2 py-0.5 text-[10.5px] font-bold" style={{ background: `${u.color}1f`, color: u.color }}>{idea.market}</span>}
          <p className="text-[14.5px] font-bold leading-snug group-hover:text-brand">{idea.title}</p>
          {idea.description && <p className="mt-1 line-clamp-2 text-[12.5px] leading-snug text-muted">{idea.description}</p>}
        </button>
        {handle}
      </div>
      <div className="mx-3 flex items-center gap-3 rounded-2xl bg-mist p-2.5">
        <ProgressRing value={idea.score} size={46} stroke={5} from={m.from} to={m.to} track="rgba(148,163,184,.3)">
          <span className="text-[12px] font-extrabold tabular-nums">{idea.score}</span>
        </ProgressRing>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: m.from }}>{m.label}</p>
          <p className="text-[12px] leading-snug text-ink/80">{nextStep(idea)}</p>
        </div>
      </div>
      <div className="flex items-center gap-1.5 p-3 pt-2.5">
        {idea.stage === "launched" ? (
          <Link href="/engine/growth" className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-ok/10 text-[13px] font-bold text-ok active:scale-95">
            <Rocket className="size-4" /> Grow it
          </Link>
        ) : idea.stage === "parked" ? (
          <button onClick={() => onMove?.("idea")} className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-mist text-[13px] font-bold active:scale-95">
            <Lightbulb className="size-4" /> Bring it back
          </button>
        ) : (
          <form action={promoteIdeaAction} className="flex-1">
            <input type="hidden" name="id" value={idea.id} />
            <button className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-full bg-ink text-[13px] font-bold text-white transition hover:bg-brand active:scale-95">
              <Rocket className="size-4 shrink-0" /> <span className="whitespace-nowrap">Make product</span>
            </button>
          </form>
        )}
        {nxt && (
          <button onClick={() => onMove?.(nxt)} className="grid size-11 shrink-0 place-items-center rounded-full border border-line transition hover:border-brand hover:text-brand active:scale-90" aria-label={`Move to ${nxt}`} title="Move to next stage">
            <ArrowRight className="size-4" />
          </button>
        )}
        <button onClick={onVote} className="inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-full border border-line px-2.5 text-[12.5px] font-bold text-sale transition hover:bg-sale/5 active:scale-90" aria-label="Back this idea">
          <Heart className={cn("size-4", idea.votes > 0 && "fill-sale")} /> {idea.votes > 0 ? idea.votes : ""}
        </button>
      </div>
      <p className="border-t border-line bg-mist/50 px-3 py-1.5 text-[10.5px] text-faint" suppressHydrationWarning>Updated {timeAgo(idea.updated_at)}</p>
    </article>
  );
}

function IdeaSheet({ idea, stages, onClose }: { idea: Partial<Idea> | null; stages: StageDef[]; onClose: () => void }) {
  const [state, action] = useActionState(saveIdeaAction, undefined);
  const [score, setScore] = useState(50);
  const [stage, setStage] = useState<Stage>("idea");
  useEffect(() => {
    setScore(idea?.score ?? 50);
    setStage(idea?.stage ?? "idea");
  }, [idea]);
  useActionToast(state, onClose);
  const m = meter(score);
  return (
    <Sheet open={Boolean(idea)} onClose={onClose} title={idea?.id ? "Edit idea" : "A new spark"}>
      {idea && (
        <form key={idea.id ?? `new-${idea.title ?? ""}-${idea.stage}`} action={action} className="space-y-5 p-5">
          {idea.id && <input type="hidden" name="id" value={idea.id} />}
          <input type="hidden" name="stage" value={stage} />
          <FormError message={state?.error} />
          <Field label="What is your idea?" htmlFor="i-title">
            <Input id="i-title" name="title" required defaultValue={idea.title} placeholder="Corporate gifting boxes" autoFocus className="h-12 text-[16px] font-semibold" />
          </Field>
          <Field label="Who is it for?" htmlFor="i-market">
            <Input id="i-market" name="market" defaultValue={idea.market ?? ""} placeholder="HR teams at startups" className="h-12" />
          </Field>
          <Field label="Notes" htmlFor="i-desc" hint="The problem, the offer, the price you would charge.">
            <Textarea id="i-desc" name="description" rows={4} defaultValue={idea.description ?? ""} placeholder="Busy HR managers need a thoughtful gift for 50 people, fast…" />
          </Field>
          <div>
            <p className="mb-2 text-[13px] font-medium">Where is it now?</p>
            <div className="flex flex-wrap gap-2">
              {stages.map((s) => {
                const u = UI[s.value];
                const on = stage === s.value;
                return (
                  <button type="button" key={s.value} onClick={() => setStage(s.value)} aria-pressed={on} className={cn("inline-flex h-11 items-center gap-1.5 rounded-full border px-4 text-[13px] font-semibold transition active:scale-95", on ? "border-transparent text-white" : "border-line bg-white text-muted")} style={on ? { background: u.color } : undefined}>
                    {on ? <Check className="size-4" /> : <u.icon className="size-4" />} {s.label}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex items-center gap-4 rounded-3xl bg-mist p-4">
            <ProgressRing value={score} size={72} stroke={8} from={m.from} to={m.to} track="rgba(148,163,184,.3)">
              <span className="font-display text-lg font-extrabold tabular-nums">{score}</span>
            </ProgressRing>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-bold" style={{ color: m.from }}>How sure are you? {m.label}</p>
              <input name="score" type="range" min={0} max={100} value={score} onChange={(e) => setScore(Number(e.target.value))} aria-label="Confidence" className="mt-1 h-11 w-full accent-brand" />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
            {idea.id ? (
              <div className="flex gap-2">
                <button formAction={promoteIdeaAction} className="inline-flex h-11 items-center gap-1.5 rounded-full bg-brand-50 px-4 text-[13px] font-bold text-brand">
                  <Rocket className="size-4" /> Make it a product
                </button>
                <button formAction={deleteIdeaAction} className="inline-flex h-11 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-sale">
                  <Trash2 className="size-4" /> Delete
                </button>
              </div>
            ) : (
              <span />
            )}
            <SubmitButton size="lg">{idea.id ? "Save changes" : "Add to my board"}</SubmitButton>
          </div>
        </form>
      )}
    </Sheet>
  );
}
