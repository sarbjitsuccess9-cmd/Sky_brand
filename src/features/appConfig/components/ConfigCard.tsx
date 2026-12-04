"use client";

import { useActionState, useState } from "react";
import { LiquidToggle } from "@/components/ui/LiquidGlass";
import { saveConfigAction } from "../actions";
import { CONFIG, type ConfigKey } from "../schema";

const input = "h-10 w-full rounded-xl border border-line bg-white px-3 text-[13px] outline-none focus:border-brand";

/** One setting: typed fields (when the schema has them) or raw JSON. Both edit the same value; Save validates on the server. */
export function ConfigCard({ configKey, initial, updatedAt }: { configKey: ConfigKey; initial: unknown; updatedAt: string | null }) {
  const def = CONFIG[configKey];
  const [draft, setDraft] = useState<unknown>(initial);
  const [raw, setRaw] = useState(!def.fields);
  const [text, setText] = useState(() => JSON.stringify(initial, null, 2));
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [state, action, pending] = useActionState(saveConfigAction, undefined);
  const obj = (draft ?? {}) as Record<string, unknown>;

  const setField = (name: string, v: unknown) => {
    const next = { ...obj, [name]: v };
    setDraft(next);
    setText(JSON.stringify(next, null, 2));
  };
  const onRaw = (t: string) => {
    setText(t);
    try {
      setDraft(JSON.parse(t));
      setJsonError(null);
    } catch {
      setJsonError("Not valid JSON yet");
    }
  };

  return (
    <form action={action} className="rounded-2xl border border-line bg-white p-5">
      <input type="hidden" name="key" value={configKey} />
      <input type="hidden" name="value" value={jsonError ? "" : JSON.stringify(draft)} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-display text-lg font-bold">{def.label}</p>
          <p className="text-[13px] text-muted">{def.description}</p>
        </div>
        {def.fields && (
          <label className="flex shrink-0 items-center gap-2 text-[12px] font-semibold text-muted">
            Raw JSON
            <LiquidToggle checked={raw} onChange={setRaw} label={`Edit ${def.label} as JSON`} />
          </label>
        )}
      </div>

      <div className="mt-4">
        {raw || !def.fields ? (
          <>
            <textarea value={text} onChange={(e) => onRaw(e.target.value)} rows={Math.min(16, Math.max(5, text.split("\n").length + 1))} spellCheck={false} className="w-full rounded-xl border border-line bg-mist p-3 font-mono text-[12px] outline-none focus:border-brand" aria-label={`${def.label} JSON`} />
            {jsonError && <p className="mt-1 text-[12px] font-medium text-sale">{jsonError}</p>}
          </>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {def.fields.map((f) => (
              <div key={f.name} className={f.type === "textarea" ? "sm:col-span-2" : ""}>
                {f.type === "toggle" ? (
                  <label className="flex items-center justify-between gap-3 rounded-xl border border-line px-3 py-2.5 text-[13px] font-medium">
                    {f.label}
                    <LiquidToggle checked={obj[f.name] !== false && Boolean(obj[f.name])} onChange={(v) => setField(f.name, v)} label={f.label} />
                  </label>
                ) : (
                  <label className="block text-[12px] font-semibold text-muted">
                    {f.label}
                    {f.type === "textarea" ? (
                      <textarea value={String(obj[f.name] ?? "")} onChange={(e) => setField(f.name, e.target.value)} rows={3} className="mt-1 w-full rounded-xl border border-line bg-white p-3 text-[13px] font-normal text-ink outline-none focus:border-brand" />
                    ) : f.type === "select" ? (
                      <select value={String(obj[f.name] ?? "")} onChange={(e) => setField(f.name, e.target.value)} className={`${input} mt-1 font-normal text-ink`}>
                        {f.options?.map((o) => (
                          <option key={o} value={o}>
                            {o}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input value={String(obj[f.name] ?? "")} onChange={(e) => setField(f.name, e.target.value)} className={`${input} mt-1 font-normal text-ink`} />
                    )}
                    {f.hint && <span className="mt-1 block text-[11px] font-normal text-faint">{f.hint}</span>}
                  </label>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className={`text-[13px] font-medium ${state ? (state.ok ? "text-ok" : "text-sale") : "text-faint"}`} role="status">
          {state?.message ?? (updatedAt ? "Last saved " + updatedAt.slice(0, 16).replace("T", " ") : "Using the built-in default")}
        </p>
        <button type="submit" disabled={pending || Boolean(jsonError)} className="inline-flex h-10 items-center rounded-full bg-ink px-5 text-[13px] font-semibold text-white transition hover:bg-brand disabled:opacity-50">
          {pending ? "Saving…" : "Save"}
        </button>
      </div>
    </form>
  );
}
