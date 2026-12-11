"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Check, FlaskConical, Loader2, Plus, Trash2, X } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/lib/utils";
import { ACTION_SCHEMAS, EVENT_CATALOG, EVENT_GROUPS, FIELD_HINTS, OPS, actionSchema, eventDef, type ActionDef, type ParamField } from "../catalog";
import { saveRuleAction, testFireAction, type RuleInput, type TestResult } from "../actions";

const input = "h-9 w-full rounded-lg border border-line bg-white px-2.5 text-[13px] outline-none placeholder:text-faint focus:border-brand";
const area = "w-full rounded-lg border border-line bg-white px-2.5 py-2 text-[13px] outline-none placeholder:text-faint focus:border-brand";
type Cond = { field: string; op: string; value: string };
type Endpoint = { id: number; name: string };
export type RuleInitial = { id?: number; name: string; description: string; enabled: boolean; event_pattern: string; match: "all" | "any"; conditions: Cond[]; actions: ActionDef[]; priority: number; once_key: string; max_per_hour: number | null; is_system?: boolean };

const defaults = (type: string): Record<string, unknown> => {
  const s = actionSchema(type);
  const p: Record<string, unknown> = {};
  for (const f of s?.fields ?? []) if (f.type === "select" && f.options?.length) p[f.key] = f.options[0]!.value;
  return p;
};

function Step({ n, title, tone, children, last }: { n: string; title: string; tone: string; children: React.ReactNode; last?: boolean }) {
  return (
    <section className="relative pl-12">
      {!last && <span aria-hidden className="absolute left-[17px] top-10 h-[calc(100%-1.5rem)] w-px bg-line" />}
      <span className={cn("absolute left-0 top-0 grid size-9 place-items-center rounded-full text-[13px] font-bold text-white", tone)}>{n}</span>
      <div className="mb-5 rounded-2xl border border-line bg-white p-4">
        <h2 className="mb-3 text-[15px] font-semibold text-ink">{title}</h2>
        {children}
      </div>
    </section>
  );
}

function ParamInput({ f, value, onChange, endpoints }: { f: ParamField; value: unknown; onChange: (v: unknown) => void; endpoints: Endpoint[] }) {
  const v = value == null ? "" : String(value);
  if (f.type === "select") return <select value={v} onChange={(e) => onChange(e.target.value)} className={input}>{f.options!.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>;
  if (f.type === "endpoint")
    return (
      <select value={v} onChange={(e) => onChange(e.target.value)} className={input}>
        <option value="">{endpoints.length ? "Choose an endpoint…" : "No endpoints yet — add one in the Webhooks tab"}</option>
        {endpoints.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
      </select>
    );
  if (f.type === "textarea") return <textarea value={v} onChange={(e) => onChange(e.target.value)} rows={3} placeholder={f.placeholder} className={area} />;
  return <input type={f.type === "number" ? "number" : "text"} value={v} onChange={(e) => onChange(f.type === "number" ? (e.target.value === "" ? "" : Number(e.target.value)) : e.target.value)} placeholder={f.placeholder} className={input} />;
}

export function RuleBuilder({ initial, endpoints, canEdit, canDelete }: { initial: RuleInitial; endpoints: Endpoint[]; canEdit: boolean; canDelete?: boolean }) {
  const router = useRouter();
  const { toast } = useToast();
  const [r, setR] = useState<RuleInitial>(initial);
  const [saving, startSave] = useTransition();
  const [testing, startTest] = useTransition();
  const [more, setMore] = useState(Boolean(initial.once_key || initial.max_per_hour || initial.priority !== 100));
  const concrete = !r.event_pattern.includes("*") && !r.event_pattern.includes(",") ? r.event_pattern.trim() : "";
  const def = eventDef(concrete) ?? EVENT_CATALOG.find((e) => r.event_pattern.includes("*") && new RegExp(`^${r.event_pattern.split("*").map((x) => x.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*")}$`).test(e.type));
  const payloadKeys = Object.keys(def?.sample ?? {});
  const [testType, setTestType] = useState(concrete || def?.type || "order.created");
  const [testPayload, setTestPayload] = useState(JSON.stringify(def?.sample ?? { example: 1 }, null, 2));
  const [result, setResult] = useState<TestResult | null>(null);
  const [live, setLive] = useState(false);
  const fieldOptions = useMemo(() => [...FIELD_HINTS.filter((x) => !x.endsWith(".")), ...payloadKeys.map((k) => `payload.${k}`)], [payloadKeys]);

  const upd = (patch: Partial<RuleInitial>) => setR((x) => ({ ...x, ...patch }));
  const updAction = (i: number, patch: Partial<ActionDef>) => upd({ actions: r.actions.map((a, j) => (j === i ? { ...a, ...patch } : a)) });
  const move = (i: number, d: -1 | 1) => {
    const a = [...r.actions];
    const j = i + d;
    if (j < 0 || j >= a.length) return;
    [a[i], a[j]] = [a[j]!, a[i]!];
    upd({ actions: a });
  };
  const toInput = (): RuleInput => ({ id: r.id, name: r.name, description: r.description, enabled: r.enabled, event_pattern: r.event_pattern, match: r.match, conditions: r.conditions, actions: r.actions, priority: r.priority, once_key: r.once_key, max_per_hour: r.max_per_hour });

  const save = () =>
    startSave(async () => {
      const res = await saveRuleAction(toInput());
      toast({ kind: res.ok ? "success" : "error", title: res.message });
      if (res.ok && !r.id && res.id) router.replace(`/admin/automation/rules/${res.id}`);
      else if (res.ok) router.refresh();
    });
  const test = () =>
    startTest(async () => {
      setResult(null);
      const res = await testFireAction(toInput(), testType, testPayload, live);
      setResult(res);
      if (!res.ok) toast({ kind: "error", title: res.message });
    });

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
      <div>
        <div className="mb-5 rounded-2xl border border-line bg-white p-4">
          <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
            <label className="block">
              <span className="mb-1 block text-[12px] font-semibold text-muted">Name</span>
              <input value={r.name} onChange={(e) => upd({ name: e.target.value })} placeholder="e.g. New call-back → tell the support team" className={cn(input, "h-10 text-[14px] font-semibold")} data-testid="rule-name" />
            </label>
            <label className="flex h-10 items-center gap-2 text-[13px] font-semibold">
              <input type="checkbox" checked={r.enabled} onChange={(e) => upd({ enabled: e.target.checked })} className="size-4 accent-brand" /> Rule is on
            </label>
          </div>
          <input value={r.description} onChange={(e) => upd({ description: e.target.value })} placeholder="What is it for? (shown in the list)" className={cn(input, "mt-2")} />
        </div>

        <Step n="1" title="When this happens" tone="bg-brand">
          <input list="event-types" value={r.event_pattern} onChange={(e) => upd({ event_pattern: e.target.value })} placeholder="order.paid  ·  chat.*  ·  *" className={input} data-testid="rule-pattern" />
          <datalist id="event-types">
            {["*", ...EVENT_GROUPS.map((g) => `${EVENT_CATALOG.find((e) => e.group === g)!.type.split(".")[0]}.*`), ...EVENT_CATALOG.map((e) => e.type)].filter((v, i, a) => a.indexOf(v) === i).map((t) => <option key={t} value={t} />)}
          </datalist>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {EVENT_GROUPS.map((g) => (
              <select key={g} value="" onChange={(e) => e.target.value && upd({ event_pattern: e.target.value })} aria-label={g} className="h-8 max-w-[calc(50%-4px)] rounded-full border border-line bg-white px-2.5 text-[12px] text-muted">
                <option value="">{g}…</option>
                {EVENT_CATALOG.filter((e) => e.group === g).map((e) => <option key={e.type} value={e.type}>{e.label} ({e.type})</option>)}
              </select>
            ))}
          </div>
          <p className="mt-2 text-[12px] text-muted">{def ? <>{def.label}{def.help ? ` — ${def.help}` : ""}. Use <code>*</code> as a wildcard, or a comma list.</> : "Event names are dotted, like order.paid. Use * as a wildcard, or a comma list."}</p>
        </Step>

        <Step n="2" title="Only if…  (optional)" tone="bg-warn">
          <div className="mb-2 flex items-center gap-2 text-[13px]">
            <span className="text-muted">Match</span>
            <select value={r.match} onChange={(e) => upd({ match: e.target.value as "all" | "any" })} className="h-8 rounded-lg border border-line bg-white px-2 text-[13px]">
              <option value="all">all of these</option>
              <option value="any">any of these</option>
            </select>
          </div>
          {r.conditions.length === 0 && <p className="mb-2 rounded-xl bg-mist px-3 py-2 text-[13px] text-muted">No conditions — it runs every time the event happens.</p>}
          <ul className="space-y-2">
            {r.conditions.map((c, i) => {
              const op = OPS.find((o) => o.key === c.op);
              return (
                <li key={i} className="grid grid-cols-[1fr_auto] gap-1.5 rounded-xl border border-line p-2 sm:grid-cols-[1.3fr_1fr_1fr_auto]">
                  <input list="cond-fields" value={c.field} onChange={(e) => upd({ conditions: r.conditions.map((x, j) => (j === i ? { ...x, field: e.target.value } : x)) })} placeholder="payload.total" className={cn(input, "col-span-1")} aria-label="Field" />
                  <button type="button" aria-label="Remove condition" onClick={() => upd({ conditions: r.conditions.filter((_, j) => j !== i) })} className="grid size-9 place-items-center rounded-lg text-faint hover:bg-sale/10 hover:text-sale sm:order-last"><X className="size-4" /></button>
                  <select value={c.op} onChange={(e) => upd({ conditions: r.conditions.map((x, j) => (j === i ? { ...x, op: e.target.value } : x)) })} className={input} aria-label="Operator">{OPS.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}</select>
                  {op?.needsValue ? <input value={c.value} onChange={(e) => upd({ conditions: r.conditions.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)) })} placeholder="value" className={input} aria-label="Value" /> : <span />}
                </li>
              );
            })}
          </ul>
          <datalist id="cond-fields">{fieldOptions.map((f) => <option key={f} value={f} />)}</datalist>
          <button type="button" onClick={() => upd({ conditions: [...r.conditions, { field: payloadKeys[0] ? `payload.${payloadKeys[0]}` : "payload.", op: "eq", value: "" }] })} className="mt-2 inline-flex h-8 items-center gap-1 rounded-full border border-dashed border-line px-3 text-[12.5px] font-semibold text-muted hover:border-brand hover:text-brand"><Plus className="size-3.5" /> Add a condition</button>
          {payloadKeys.length > 0 && <p className="mt-2 break-words text-[12px] text-faint">Data this event carries: {payloadKeys.map((k) => <code key={k} className="mr-1.5 inline-block break-all">payload.{k}</code>)}</p>}
        </Step>

        <Step n="3" title="Then do this" tone="bg-ok" last>
          <ol className="space-y-3">
            {r.actions.map((a, i) => {
              const sch = actionSchema(a.type);
              return (
                <li key={i} className="rounded-xl border border-line bg-mist/40 p-3" data-testid="rule-step">
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <span className="grid size-6 place-items-center rounded-full bg-ink text-[11px] font-bold text-white">{i + 1}</span>
                    <select value={a.type} onChange={(e) => updAction(i, { type: e.target.value, params: defaults(e.target.value) })} className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-white px-2 text-[13px] font-semibold" aria-label="Action">
                      {ACTION_SCHEMAS.map((s) => <option key={s.type} value={s.type}>{s.label}</option>)}
                    </select>
                    <button type="button" aria-label="Move up" onClick={() => move(i, -1)} className="grid size-8 place-items-center rounded-lg text-muted hover:bg-white"><ArrowUp className="size-4" /></button>
                    <button type="button" aria-label="Move down" onClick={() => move(i, 1)} className="grid size-8 place-items-center rounded-lg text-muted hover:bg-white"><ArrowDown className="size-4" /></button>
                    <button type="button" aria-label="Remove step" onClick={() => upd({ actions: r.actions.filter((_, j) => j !== i) })} className="grid size-8 place-items-center rounded-lg text-faint hover:bg-sale/10 hover:text-sale"><Trash2 className="size-4" /></button>
                  </div>
                  {sch && <p className="mb-2 text-[12px] text-muted">{sch.description}</p>}
                  <div className="grid gap-2 sm:grid-cols-2">
                    {sch?.fields.filter((f) => !f.showIf || f.showIf.in.includes(String(a.params[f.showIf.key] ?? ""))).map((f) => (
                      <label key={f.key} className={cn("block", (f.type === "textarea" || f.key === "title") && "sm:col-span-2")}>
                        <span className="mb-0.5 block text-[11.5px] font-semibold text-muted">{f.label}{f.required ? " *" : ""}</span>
                        <ParamInput f={f} value={a.params[f.key]} onChange={(v) => updAction(i, { params: { ...a.params, [f.key]: v } })} endpoints={endpoints} />
                        {f.hint && <span className="text-[11px] text-faint">{f.hint}</span>}
                      </label>
                    ))}
                  </div>
                </li>
              );
            })}
          </ol>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {ACTION_SCHEMAS.map((s) => (
              <button key={s.type} type="button" onClick={() => upd({ actions: [...r.actions, { type: s.type, params: defaults(s.type) }] })} className="inline-flex h-8 items-center gap-1 rounded-full border border-dashed border-line px-3 text-[12.5px] font-semibold text-muted hover:border-brand hover:text-brand"><Plus className="size-3.5" /> {s.label}</button>
            ))}
          </div>
          <p className="mt-2 text-[12px] text-faint">Use <code>{"{{payload.name}}"}</code> in any text to insert event data; <code>{"{{vars.assignedName}}"}</code> after an “assign” step.</p>
        </Step>

        <div className="mb-4 rounded-2xl border border-line bg-white p-4">
          <button type="button" onClick={() => setMore((m) => !m)} className="text-[13px] font-semibold text-brand">{more ? "Hide" : "Show"} more options</button>
          {more && (
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <label className="block"><span className="mb-1 block text-[12px] font-semibold text-muted">Order (lower runs first)</span><input type="number" value={r.priority} onChange={(e) => upd({ priority: Number(e.target.value) })} className={input} /></label>
              <label className="block sm:col-span-1"><span className="mb-1 block text-[12px] font-semibold text-muted">Only once per…</span><input value={r.once_key} onChange={(e) => upd({ once_key: e.target.value })} placeholder="{{payload.orderId}}" className={input} /><span className="text-[11px] text-faint">Same value = runs only the first time.</span></label>
              <label className="block"><span className="mb-1 block text-[12px] font-semibold text-muted">At most per hour</span><input type="number" value={r.max_per_hour ?? ""} onChange={(e) => upd({ max_per_hour: e.target.value ? Number(e.target.value) : null })} placeholder="no limit" className={input} /></label>
            </div>
          )}
        </div>

        <div className="sticky bottom-3 z-10 flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-white/95 p-3 shadow-card backdrop-blur">
          <button type="button" disabled={!canEdit || saving} onClick={save} data-testid="rule-save" className="inline-flex h-10 items-center gap-1.5 rounded-full bg-brand px-5 text-[13px] font-semibold text-white hover:bg-brand-600 disabled:opacity-50">
            {saving ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />} {r.id ? "Save rule" : "Create rule"}
          </button>
          <button type="button" onClick={() => router.push("/admin/automation?tab=rules")} className="h-10 rounded-full px-4 text-[13px] font-semibold text-muted hover:bg-mist">Back to rules</button>
          {!canEdit && <span className="text-[12.5px] text-sale">You can view this rule but not change it.</span>}
          {canDelete === false && null}
        </div>
      </div>

      <aside className="xl:sticky xl:top-4 xl:self-start">
        <div className="rounded-2xl border border-line bg-white p-4">
          <h2 className="mb-1 flex items-center gap-2 text-[15px] font-semibold"><FlaskConical className="size-4 text-brand" /> Test it</h2>
          <p className="mb-3 text-[12.5px] text-muted">Fire a pretend event through this rule — before you switch it on.</p>
          <label className="mb-2 block"><span className="mb-0.5 block text-[11.5px] font-semibold text-muted">Event</span>
            <select value={EVENT_CATALOG.some((e) => e.type === testType) ? testType : ""} onChange={(e) => { setTestType(e.target.value); const d = eventDef(e.target.value); if (d) setTestPayload(JSON.stringify(d.sample, null, 2)); }} className={input}>
              <option value="" disabled>Custom…</option>
              {EVENT_CATALOG.map((e) => <option key={e.type} value={e.type}>{e.label} ({e.type})</option>)}
            </select>
          </label>
          <label className="block"><span className="mb-0.5 block text-[11.5px] font-semibold text-muted">Sample data (JSON)</span>
            <textarea value={testPayload} onChange={(e) => setTestPayload(e.target.value)} rows={8} spellCheck={false} className={cn(area, "font-mono text-[12px]")} data-testid="test-payload" />
          </label>
          <label className="mt-2 flex items-start gap-2 text-[12.5px]"><input type="checkbox" checked={live} onChange={(e) => setLive(e.target.checked)} className="mt-0.5 size-4 accent-brand" /><span><b>Send for real — to me only.</b> Notifications and e-mails go to you instead of the real people; chats and customers are never touched.</span></label>
          <button type="button" disabled={!canEdit || testing} onClick={test} data-testid="rule-test" className="mt-3 inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-full bg-ink text-[13px] font-semibold text-white hover:bg-night-3 disabled:opacity-50">
            {testing ? <Loader2 className="size-4 animate-spin" /> : <FlaskConical className="size-4" />} {live ? "Run it for real (to me)" : "Dry run — change nothing"}
          </button>
          {result?.ok && result.report && (
            <div className="mt-3 space-y-2 text-[12.5px]" data-testid="test-result">
              <p className={cn("rounded-lg px-2.5 py-1.5 font-semibold", result.patternMatches ? "bg-ok/10 text-ok" : "bg-warn/10 text-warn")}>
                {result.patternMatches ? "Rule listens for this event." : `Heads up: “When” (${r.event_pattern || "empty"}) would not catch ${testType}.`}
              </p>
              {result.report.condition.checks.length > 0 && (
                <ul className="space-y-1 rounded-lg bg-mist p-2.5">
                  {result.report.condition.checks.map((c, i) => (
                    <li key={i} className="flex gap-1.5"><span className={c.ok ? "text-ok" : "text-sale"}>{c.ok ? "✓" : "✗"}</span><span><code>{c.field}</code> {OPS.find((o) => o.key === c.op)?.label ?? c.op} {c.value ? <b>{c.value}</b> : null} <span className="text-faint">(was {JSON.stringify(c.actual) ?? "missing"})</span></span></li>
                  ))}
                </ul>
              )}
              <p className="font-semibold">{result.report.matched ? "Conditions pass — steps:" : "Conditions not met — nothing would run."}</p>
              <ol className="space-y-1">
                {result.report.steps.map((s, i) => (
                  <li key={i} className={cn("rounded-lg border px-2.5 py-1.5", s.status === "error" ? "border-sale/30 bg-sale/5" : s.status === "skipped" ? "border-line bg-mist text-muted" : "border-ok/30 bg-ok/5")}>
                    <span className="font-semibold">{i + 1}. {actionSchema(s.type)?.label ?? s.type}</span> — {s.message}
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
