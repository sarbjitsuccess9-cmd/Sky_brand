"use client";

import { useMemo, useRef, useState } from "react";
import { RotateCcw, Save, Rocket, History, Copy } from "lucide-react";
import { ActionForm, ConfirmButton, SubmitButton } from "@/features/admin/components/ActionForm";
import { Badge } from "@/components/ui/Bits";
import { restoreVersionAction, resetAssetAction, saveAccessAction, saveAssetAction, setTemplateActiveAction } from "../actions";
import { PLAN_CHOICES, activeCode, isEdited, type DesignAsset, type DesignVersion } from "../types";
import { validateCode } from "../validate";
import { previewDoc } from "../preview";

const area = "w-full rounded-xl border border-line bg-night px-3 py-3 font-mono text-[12.5px] leading-relaxed text-white/90 outline-none focus:border-brand focus:ring-4 focus:ring-brand/10";
const input = "h-9 rounded-xl border border-line bg-white px-3 text-[13px] outline-none focus:border-brand focus:ring-4 focus:ring-brand/10";

export function AssetEditor({ asset, versions, canEdit, templateActive }: { asset: DesignAsset; versions: DesignVersion[]; canEdit: boolean; templateActive?: boolean }) {
  const [code, setCode] = useState(asset.current_code ?? asset.default_code);
  const [view, setView] = useState<"edit" | "default">("edit");
  const ta = useRef<HTMLTextAreaElement>(null);
  const error = useMemo(() => validateCode(asset.kind, asset.lang, code), [asset.kind, asset.lang, code]);
  const doc = useMemo(() => previewDoc(asset.kind, asset.lang, code), [asset.kind, asset.lang, code]);
  const edited = isEdited(asset);
  const dirty = code !== (asset.current_code ?? asset.default_code);
  const live = activeCode(asset);

  // Tab key inserts two spaces instead of leaving the box.
  function onKey(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key !== "Tab") return;
    e.preventDefault();
    const el = e.currentTarget;
    const { selectionStart: a, selectionEnd: b } = el;
    setCode(code.slice(0, a) + "  " + code.slice(b));
    requestAnimationFrame(() => { el.selectionStart = el.selectionEnd = a + 2; });
  }

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,420px)]">
      <div className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={edited ? "brand" : "muted"}>{edited ? "Edited" : "On the default"}</Badge>
          {asset.status === "draft" && <Badge tone="warn">Draft — not live yet</Badge>}
          <Badge tone={asset.is_paid ? "gold" : "ok"}>{asset.is_paid ? `Paid · from ${asset.min_plan ?? "spark"}` : "Free"}</Badge>
          <span className="text-[12px] text-faint">version {asset.version}{asset.updated_at ? ` · saved ${asset.updated_at}` : ""}</span>
          <div className="ml-auto inline-flex rounded-full border border-line p-0.5 text-[12px] font-semibold">
            {(["edit", "default"] as const).map((v) => (
              <button key={v} type="button" onClick={() => setView(v)} className={`rounded-full px-3 py-1 ${view === v ? "bg-ink text-white" : "text-muted"}`}>{v === "edit" ? "Current code" : "Default code"}</button>
            ))}
          </div>
        </div>

        {view === "default" ? (
          <div>
            <pre className={`${area} max-h-[520px] overflow-auto whitespace-pre-wrap`}>{asset.default_code}</pre>
            <button type="button" onClick={() => { setCode(asset.default_code); setView("edit"); }} className="mt-2 inline-flex items-center gap-1.5 text-[13px] font-semibold text-brand hover:underline"><Copy className="size-3.5" /> Copy the default into the editor</button>
          </div>
        ) : (
          <ActionForm action={saveAssetAction} className="space-y-3">
            <input type="hidden" name="key" value={asset.asset_key} />
            <textarea ref={ta} name="code" value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={onKey} spellCheck={false} readOnly={!canEdit} rows={Math.min(30, Math.max(12, code.split("\n").length + 2))} className={area} aria-label="Code" />
            {error ? <p role="alert" className="rounded-xl border border-sale/30 bg-sale/5 px-3 py-2 text-[13px] text-sale">{error}</p> : <p className="text-[12px] text-ok">Looks good{dirty ? " — unsaved changes" : ""}.</p>}
            {canEdit && (
              <div className="flex flex-wrap items-center gap-2">
                <input name="note" maxLength={200} placeholder="What did you change? (optional)" className={`${input} min-w-[220px] flex-1`} />
                <SubmitButton name="publish" value="0" variant="outline" size="sm"><Save className="size-4" /> Save draft</SubmitButton>
                <SubmitButton name="publish" value="1" size="sm"><Rocket className="size-4" /> Publish</SubmitButton>
              </div>
            )}
          </ActionForm>
        )}

        {canEdit && edited && (
          <ActionForm action={resetAssetAction} className="rounded-2xl border border-line bg-mist/60 p-3">
            <input type="hidden" name="key" value={asset.asset_key} />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[13px] text-muted">Want the original back? One click restores the default design (your edits stay in the history below).</p>
              <ConfirmButton confirmLabel="Click again to reset"><RotateCcw className="size-4" /> Reset to default</ConfirmButton>
            </div>
          </ActionForm>
        )}
      </div>

      <div className="min-w-0 space-y-4">
        <div className="overflow-hidden rounded-2xl border border-line">
          <div className="border-b border-line bg-mist px-3 py-2 text-[12px] font-semibold text-muted">Live preview (as you type)</div>
          {doc ? <iframe title="Preview" sandbox="" srcDoc={doc} className="h-[360px] w-full bg-white" /> : <pre className="max-h-[360px] overflow-auto p-3 text-[12px] text-muted">{error ? "Fix the code to see the preview." : "No visual preview for this item — the code above is applied as written."}</pre>}
        </div>

        {canEdit && (
          <ActionForm action={saveAccessAction} className="rounded-2xl border border-line p-3">
            <input type="hidden" name="key" value={asset.asset_key} />
            <p className="mb-2 text-[12px] font-semibold uppercase tracking-wider text-faint">Who can use it</p>
            <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" name="is_paid" defaultChecked={!!asset.is_paid} /> Paid (needs a plan)</label>
            <div className="mt-2 flex items-center gap-2">
              <select name="min_plan" defaultValue={asset.min_plan ?? "spark"} className={input}>{PLAN_CHOICES.map((p) => <option key={p} value={p}>from {p}</option>)}</select>
              <SubmitButton size="sm" variant="outline">Save</SubmitButton>
            </div>
          </ActionForm>
        )}

        {canEdit && asset.kind === "template" && (
          <ActionForm action={setTemplateActiveAction} className="rounded-2xl border border-line p-3">
            <input type="hidden" name="key" value={asset.asset_key} />
            <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" name="active" defaultChecked={templateActive} /> Show in the store design picker</label>
            <SubmitButton size="sm" variant="outline" className="mt-2">Save</SubmitButton>
          </ActionForm>
        )}

        <div className="rounded-2xl border border-line p-3">
          <p className="mb-2 flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wider text-faint"><History className="size-3.5" /> History</p>
          {versions.length === 0 && <p className="text-[13px] text-muted">No saved versions yet.</p>}
          <ul className="max-h-64 space-y-1.5 overflow-auto">
            {versions.map((v) => (
              <li key={v.id} className="flex items-center justify-between gap-2 text-[12.5px]">
                <span><b>v{v.version}</b> · {v.saved_at} · <span className="text-muted">{v.note ?? ""}</span></span>
                {canEdit && v.code !== live && (
                  <ActionForm action={restoreVersionAction}>
                    <input type="hidden" name="key" value={asset.asset_key} />
                    <input type="hidden" name="version_id" value={v.id} />
                    <SubmitButton size="sm" variant="ghost">Restore</SubmitButton>
                  </ActionForm>
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
