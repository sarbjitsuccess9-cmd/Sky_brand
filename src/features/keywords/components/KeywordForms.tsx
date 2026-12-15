"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowDown, ArrowUp, Check, Minus, Trash2 } from "lucide-react";
import { ActionForm, ConfirmButton, SubmitButton } from "@/features/admin/components/ActionForm";
import { cn } from "@/lib/utils";
import {
  addRankAction, addTargetAction, bulkKeywordsAction, deleteClusterAction, deleteKeywordAction, deleteRankAction, importKeywordsAction, importRanksAction,
  makePrimaryAction, mineBulkAction, removeTargetAction, saveClusterAction, saveKeywordAction, suggestFromSearchAction,
} from "../actions";
import { ENGINES, KW_INTENTS, KW_STATUSES, KW_STATUS_LABEL, posLabel, TARGET_HELP, TARGET_TYPES, type KeywordRow, type TargetRow, type RankRow, type MinedLike } from "../types";

const input = "h-9 w-full rounded-xl border border-line bg-white px-3 text-[13px] outline-none focus:border-brand focus:ring-4 focus:ring-brand/10";
const label = "block text-[11px] font-medium uppercase tracking-wider text-faint";
type Opt = { id: number; name: string };

const STATUS_TONE: Record<string, string> = {
  idea: "bg-mist text-muted",
  target: "bg-brand-50 text-brand",
  active: "bg-ok/10 text-ok",
  paused: "bg-warn/10 text-warn",
  retired: "bg-mist text-faint line-through",
};
export const StatusPill = ({ s }: { s: string }) => <span className={cn("inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold", STATUS_TONE[s])}>{KW_STATUS_LABEL[s as keyof typeof KW_STATUS_LABEL] ?? s}</span>;

/** Movement since the previous reading: lower position number is better. */
export function RankDelta({ last, prev }: { last: number | null; prev: number | null }) {
  if (last === null) return <span className="text-faint">—</span>;
  const l = last === 0 ? 101 : last;
  const p = prev === null ? null : prev === 0 ? 101 : prev;
  if (p === null || p === l) return <span className="inline-flex items-center gap-0.5 text-faint"><Minus className="size-3" /></span>;
  const up = l < p;
  return (
    <span className={cn("inline-flex items-center gap-0.5 text-[12px] font-semibold tabular-nums", up ? "text-ok" : "text-sale")}>
      {up ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />}
      {Math.abs(p - l)}
    </span>
  );
}

/* ── Add / edit one keyword ─────────────────────────────────────────────────────────── */
export function KeywordForm({ k, clusters, staff, compact }: { k?: KeywordRow; clusters: Opt[]; staff: Opt[]; compact?: boolean }) {
  return (
    <ActionForm action={saveKeywordAction} resetOnSuccess={!k} className={compact ? "grid grid-cols-2 gap-3" : "grid gap-3 sm:grid-cols-2 lg:grid-cols-4"}>
      {k && <input type="hidden" name="id" value={k.id} />}
      <label className={cn(label, compact ? "col-span-2" : "sm:col-span-2")}>
        Keyword or phrase
        <input name="term" required minLength={2} maxLength={160} defaultValue={k?.term} placeholder="e.g. gst registration for small business" className={cn(input, "mt-1")} />
      </label>
      <label className={label}>
        What are searchers after?
        <select name="intent" defaultValue={k?.intent ?? "informational"} className={cn(input, "mt-1")}>
          {KW_INTENTS.map((i) => <option key={i} value={i}>{i[0]!.toUpperCase() + i.slice(1)}</option>)}
        </select>
      </label>
      <label className={label}>
        Status
        <select name="status" defaultValue={k?.status ?? "idea"} className={cn(input, "mt-1")}>
          {KW_STATUSES.map((s) => <option key={s} value={s}>{KW_STATUS_LABEL[s]}</option>)}
        </select>
      </label>
      <label className={label}>
        Monthly searches
        <input name="monthly_volume" inputMode="numeric" defaultValue={k?.monthly_volume ?? ""} placeholder="from your SEO tool" className={cn(input, "mt-1")} />
      </label>
      <label className={label}>
        Difficulty (0–100)
        <input name="difficulty" inputMode="numeric" defaultValue={k?.difficulty ?? ""} className={cn(input, "mt-1")} />
      </label>
      <label className={label}>
        Priority (1–5)
        <select name="priority" defaultValue={k?.priority ?? 3} className={cn(input, "mt-1")}>
          {[5, 4, 3, 2, 1].map((p) => <option key={p} value={p}>{p}{p === 5 ? " — must win" : p === 1 ? " — nice to have" : ""}</option>)}
        </select>
      </label>
      <label className={label}>
        Cluster / topic
        <select name="cluster_id" defaultValue={k?.cluster_id ?? ""} className={cn(input, "mt-1")}>
          <option value="">No cluster</option>
          {clusters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
      <label className={label}>
        Owner
        <select name="owner_staff_id" defaultValue={k?.owner_staff_id ?? ""} className={cn(input, "mt-1")}>
          <option value="">Nobody yet</option>
          {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </label>
      <label className={label}>
        Language
        <input name="language" defaultValue={k?.language ?? "en"} maxLength={10} className={cn(input, "mt-1")} />
      </label>
      {(
        <label className={cn(label, compact ? "col-span-2" : "sm:col-span-2 lg:col-span-4")}>
          Notes
          <textarea name="notes" rows={2} defaultValue={k?.notes ?? ""} placeholder="What should the page say? Who is the competitor? Anything the writer should know." className={cn(input, "mt-1 h-auto py-2")} />
        </label>
      )}
      <div className={compact ? "col-span-2" : "sm:col-span-2 lg:col-span-4"}>
        <SubmitButton>{k ? "Save keyword" : "Add to the bank"}</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function DeleteKeywordForm({ id }: { id: number }) {
  return (
    <ActionForm action={deleteKeywordAction}>
      <input type="hidden" name="id" value={id} />
      <ConfirmButton confirmLabel="Yes, delete it"><Trash2 className="size-3.5" /> Delete keyword</ConfirmButton>
    </ActionForm>
  );
}

/* ── Bank table with bulk actions ───────────────────────────────────────────────────── */
export function KeywordTable({ rows, clusters, staff, canEdit, canDelete }: { rows: KeywordRow[]; clusters: Opt[]; staff: Opt[]; canEdit: boolean; canDelete: boolean }) {
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [op, setOp] = useState("status");
  const all = rows.length > 0 && rows.every((r) => sel.has(r.id));
  const toggle = (id: number) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  return (
    <ActionForm action={bulkKeywordsAction} onSuccess={() => setSel(new Set())}>
      {canEdit && (
        <div className={cn("mb-3 flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-white p-2.5 text-[13px]", sel.size ? "" : "opacity-60")}>
          <span className="px-1 font-semibold">{sel.size} selected</span>
          <select value={op} onChange={(e) => setOp(e.target.value)} name="op" className={cn(input, "w-auto")} aria-label="Bulk action">
            <option value="status">Set status…</option>
            <option value="cluster">Move to cluster…</option>
            <option value="owner">Assign owner…</option>
            <option value="priority">Set priority…</option>
            {canDelete && <option value="delete">Delete</option>}
          </select>
          {op === "status" && <select name="value" className={cn(input, "w-auto")}>{KW_STATUSES.map((s) => <option key={s} value={s}>{KW_STATUS_LABEL[s]}</option>)}</select>}
          {op === "cluster" && <select name="value" className={cn(input, "w-auto")}><option value="none">No cluster</option>{clusters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}
          {op === "owner" && <select name="value" className={cn(input, "w-auto")}><option value="">Nobody</option>{staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>}
          {op === "priority" && <select name="value" className={cn(input, "w-auto")}>{[5, 4, 3, 2, 1].map((p) => <option key={p} value={p}>{p}</option>)}</select>}
          {[...sel].map((id) => <input key={id} type="hidden" name="ids" value={id} />)}
          <SubmitButton size="sm" variant={op === "delete" ? "danger" : "dark"}>Apply</SubmitButton>
        </div>
      )}
      <div className="overflow-x-auto rounded-2xl border border-line bg-white">
        <table className="w-full min-w-[820px] text-[13px]">
          <thead>
            <tr className="border-b border-line text-left text-[11px] font-semibold uppercase tracking-wider text-faint">
              {canEdit && <th className="w-9 px-3 py-2.5"><input type="checkbox" aria-label="Select all" checked={all} onChange={() => setSel(all ? new Set() : new Set(rows.map((r) => r.id)))} /></th>}
              <th className="px-3 py-2.5">Keyword</th>
              <th className="px-3 py-2.5">Status</th>
              <th className="px-3 py-2.5 text-right">Searches / mo</th>
              <th className="px-3 py-2.5 text-right">Diff.</th>
              <th className="px-3 py-2.5">Cluster</th>
              <th className="px-3 py-2.5">Page</th>
              <th className="px-3 py-2.5">Rank</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-line/60 last:border-0 hover:bg-mist/40">
                {canEdit && <td className="px-3 py-2.5"><input type="checkbox" aria-label={`Select ${r.term}`} checked={sel.has(r.id)} onChange={() => toggle(r.id)} /></td>}
                <td className="px-3 py-2.5">
                  <Link href={`/admin/keywords/${r.id}`} className="font-semibold text-ink hover:text-brand">{r.term}</Link>
                  <p className="text-[11.5px] text-muted">{r.intent} · priority {r.priority}{r.owner_name ? ` · ${r.owner_name}` : ""}{r.source === "search_log" ? " · from searches" : ""}</p>
                </td>
                <td className="px-3 py-2.5"><StatusPill s={r.status} /></td>
                <td className="px-3 py-2.5 text-right tabular-nums">{r.monthly_volume === null ? <span className="text-faint">—</span> : r.monthly_volume.toLocaleString("en-IN")}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{r.difficulty ?? <span className="text-faint">—</span>}</td>
                <td className="px-3 py-2.5 text-muted">{r.cluster_name ?? "—"}</td>
                <td className="px-3 py-2.5">
                  {r.targets === 0 ? <span className="text-faint">Not mapped</span> : r.primary_targets > 1 ? <span className="rounded-full bg-sale/10 px-2 py-0.5 text-[11px] font-semibold text-sale">{r.primary_targets} pages compete</span> : <span className="text-ok"><Check className="inline size-3.5" /> {r.targets}</span>}
                </td>
                <td className="px-3 py-2.5 tabular-nums"><span className="font-semibold">{posLabel(r.last_pos)}</span> <RankDelta last={r.last_pos} prev={r.prev_pos} /></td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={8} className="px-3 py-10 text-center text-muted">No keywords match. Add one above or import a CSV.</td></tr>}
          </tbody>
        </table>
      </div>
    </ActionForm>
  );
}

/* ── Clusters ───────────────────────────────────────────────────────────────────────── */
export function ClusterForm({ c }: { c?: { id: number; name: string; topic: string; description: string | null } }) {
  return (
    <ActionForm action={saveClusterAction} resetOnSuccess={!c} className="flex flex-wrap items-end gap-2">
      {c && <input type="hidden" name="id" value={c.id} />}
      <label className={cn(label, "min-w-[160px] flex-1")}>Cluster name<input name="name" required defaultValue={c?.name} className={cn(input, "mt-1")} /></label>
      <label className={cn(label, "min-w-[120px] flex-1")}>Topic<input name="topic" defaultValue={c?.topic} placeholder="e.g. Compliance" className={cn(input, "mt-1")} /></label>
      <label className={cn(label, "min-w-[200px] flex-[2]")}>What it covers<input name="description" defaultValue={c?.description ?? ""} className={cn(input, "mt-1")} /></label>
      <SubmitButton size="sm">{c ? "Save" : "Create cluster"}</SubmitButton>
    </ActionForm>
  );
}
export function DeleteClusterForm({ id }: { id: number }) {
  return (
    <ActionForm action={deleteClusterAction}>
      <input type="hidden" name="id" value={id} />
      <ConfirmButton confirmLabel="Delete?"><Trash2 className="size-3.5" /></ConfirmButton>
    </ActionForm>
  );
}

/* ── Mapping ────────────────────────────────────────────────────────────────────────── */
export function TargetForm({ keywordId }: { keywordId: number }) {
  const [type, setType] = useState<(typeof TARGET_TYPES)[number]>("page");
  return (
    <ActionForm action={addTargetAction} resetOnSuccess className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="keyword_id" value={keywordId} />
      <label className={label}>
        Kind of page
        <select name="target_type" value={type} onChange={(e) => setType(e.target.value as (typeof TARGET_TYPES)[number])} className={cn(input, "mt-1 w-auto")}>
          {TARGET_TYPES.map((t) => <option key={t} value={t}>{t === "city" ? "City page" : t[0]!.toUpperCase() + t.slice(1)}</option>)}
        </select>
      </label>
      <label className={cn(label, "min-w-[220px] flex-1")}>
        Which one
        <input name="target_ref" required placeholder={TARGET_HELP[type]} className={cn(input, "mt-1")} />
      </label>
      <label className="flex h-9 items-center gap-1.5 text-[12.5px] text-muted"><input type="checkbox" name="is_primary" value="0" /> Supporting page only</label>
      <SubmitButton size="sm">Map it</SubmitButton>
    </ActionForm>
  );
}
export function TargetList({ targets, canEdit }: { targets: TargetRow[]; canEdit: boolean }) {
  const prim = targets.filter((t) => t.is_primary).length;
  return (
    <ul className="divide-y divide-line">
      {targets.map((t) => (
        <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[13px]">
          <div className="min-w-0">
            <Link href={t.target_path} target="_blank" className="break-all font-semibold text-brand hover:underline">{t.target_path}</Link>
            <p className="text-[11.5px] text-muted">{t.target_type}{t.target_title ? ` · ${t.target_title}` : ""} · {t.is_primary ? "primary page" : "supporting page"}</p>
          </div>
          {canEdit && (
            <div className="flex items-center gap-1">
              {prim > 1 && t.is_primary === 1 && (
                <ActionForm action={makePrimaryAction}><input type="hidden" name="id" value={t.id} /><SubmitButton size="xs" variant="outline">Make this the only primary</SubmitButton></ActionForm>
              )}
              <ActionForm action={removeTargetAction}><input type="hidden" name="id" value={t.id} /><ConfirmButton confirmLabel="Remove?"><Trash2 className="size-3.5" /></ConfirmButton></ActionForm>
            </div>
          )}
        </li>
      ))}
      {targets.length === 0 && <li className="py-4 text-[13px] text-muted">No page is mapped yet. Choose the page that should win this search.</li>}
    </ul>
  );
}

/* ── Rank tracker ───────────────────────────────────────────────────────────────────── */
export function RankForm({ keywordId, keywords }: { keywordId?: number; keywords?: { id: number; term: string }[] }) {
  const today = new Date().toISOString().slice(0, 10);
  return (
    <ActionForm action={addRankAction} resetOnSuccess className="flex flex-wrap items-end gap-2">
      {keywordId ? <input type="hidden" name="keyword_id" value={keywordId} /> : (
        <label className={cn(label, "min-w-[200px] flex-1")}>Keyword
          <select name="keyword_id" required className={cn(input, "mt-1")}>{keywords?.map((k) => <option key={k.id} value={k.id}>{k.term}</option>)}</select>
        </label>
      )}
      <label className={label}>Checked on<input type="date" name="tracked_on" defaultValue={today} max={today} className={cn(input, "mt-1")} /></label>
      <label className={label}>Position<input name="position" inputMode="numeric" placeholder="1–100, empty = 100+" className={cn(input, "mt-1 w-40")} /></label>
      <label className={label}>Engine<select name="engine" className={cn(input, "mt-1 w-auto")}>{ENGINES.map((e) => <option key={e} value={e}>{e}</option>)}</select></label>
      <label className={cn(label, "min-w-[160px] flex-1")}>Page that ranked (optional)<input name="url" placeholder="/blog/…" className={cn(input, "mt-1")} /></label>
      <SubmitButton size="sm">Save reading</SubmitButton>
    </ActionForm>
  );
}
export function RankHistory({ ranks, canDelete }: { ranks: RankRow[]; canDelete: boolean }) {
  return (
    <div className="max-h-72 overflow-y-auto rounded-xl border border-line">
      <table className="w-full text-[12.5px]">
        <thead className="sticky top-0 bg-mist text-left text-[11px] uppercase tracking-wider text-faint"><tr><th className="px-3 py-2">Date</th><th className="px-3 py-2">Engine</th><th className="px-3 py-2">Position</th><th className="px-3 py-2">Page</th><th /></tr></thead>
        <tbody>
          {ranks.map((r) => (
            <tr key={r.id} className="border-t border-line/60">
              <td className="px-3 py-1.5 tabular-nums">{String(r.tracked_on).slice(0, 10)}</td>
              <td className="px-3 py-1.5">{r.engine}</td>
              <td className="px-3 py-1.5 font-semibold tabular-nums">{posLabel(r.position)}</td>
              <td className="px-3 py-1.5 text-muted">{r.url ?? "—"}</td>
              <td className="px-3 py-1.5 text-right">{canDelete && <ActionForm action={deleteRankAction}><input type="hidden" name="id" value={r.id} /><ConfirmButton confirmLabel="Remove?"><Trash2 className="size-3" /></ConfirmButton></ActionForm>}</td>
            </tr>
          ))}
          {ranks.length === 0 && <tr><td colSpan={5} className="px-3 py-6 text-center text-muted">No readings yet.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

/* ── CSV import ─────────────────────────────────────────────────────────────────────── */
export function ImportForm({ kind }: { kind: "keywords" | "ranks" }) {
  return (
    <ActionForm action={kind === "keywords" ? importKeywordsAction : importRanksAction} resetOnSuccess className="space-y-3">
      <p className="text-[12.5px] text-muted">
        {kind === "keywords"
          ? "Columns: keyword (required), intent, volume, difficulty, priority, status, cluster, language, notes, target (a /path to map). Existing keywords get their volume and difficulty refreshed."
          : "Columns: keyword, date (2026-12-01 or 01/12/2026), position, engine (optional), url (optional). Leave position empty for “not in the first 100”."}
      </p>
      <label className={label}>Upload a .csv file<input type="file" name="file" accept=".csv,text/csv,text/plain" className="mt-1 block w-full text-[13px]" /></label>
      <label className={label}>…or paste the rows<textarea name="csv" rows={5} placeholder={kind === "keywords" ? "keyword,volume,intent\ngst registration online,5400,transactional" : "keyword,date,position\ngst registration online,2026-12-01,14"} className={cn(input, "mt-1 h-auto py-2 font-mono text-[12px]")} /></label>
      {kind === "ranks" && <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" name="create_missing" /> Add keywords that aren’t in the bank yet</label>}
      <SubmitButton>Import</SubmitButton>
    </ActionForm>
  );
}

/* ── Search-log miner ───────────────────────────────────────────────────────────────── */
export function MineTable({ rows, canEdit, canSeo }: { rows: MinedLike[]; canEdit: boolean; canSeo: boolean }) {
  const [sel, setSel] = useState<Set<string>>(new Set());
  const toggle = (q: string) => setSel((s) => { const n = new Set(s); if (n.has(q)) n.delete(q); else n.add(q); return n; });
  return (
    <ActionForm action={mineBulkAction} onSuccess={() => setSel(new Set())}>
      {canEdit && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-white p-2.5 text-[13px]">
          <span className="px-1 font-semibold">{sel.size} selected</span>
          {[...sel].map((q) => <input key={q} type="hidden" name="q" value={q} />)}
          <SubmitButton size="sm" variant="dark" name="intent" value="add">Add as keyword ideas</SubmitButton>
          {canSeo && <SubmitButton size="sm" variant="outline" name="intent" value="questions" title="Adds a question to Admin → SEO → Questions so the daily job can surface it for a new article">Send to SEO question bank</SubmitButton>}
          <SubmitButton size="sm" variant="ghost" name="intent" value="dismiss">Ignore</SubmitButton>
        </div>
      )}
      <div className="overflow-x-auto rounded-2xl border border-line bg-white">
        <table className="w-full min-w-[640px] text-[13px]">
          <thead><tr className="border-b border-line text-left text-[11px] font-semibold uppercase tracking-wider text-faint">
            {canEdit && <th className="w-9 px-3 py-2.5" />}<th className="px-3 py-2.5">What people searched</th><th className="px-3 py-2.5 text-right">Times</th><th className="px-3 py-2.5 text-right">Found nothing</th><th className="px-3 py-2.5">Coverage</th>
          </tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.q} className={cn("border-b border-line/60 last:border-0", r.dismissed && "opacity-50")}>
                {canEdit && <td className="px-3 py-2.5"><input type="checkbox" aria-label={`Select ${r.q}`} checked={sel.has(r.q)} onChange={() => toggle(r.q)} /></td>}
                <td className="px-3 py-2.5 font-semibold">{r.q}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{r.searches}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{r.zero ? <span className="font-semibold text-sale">{r.zero}</span> : <span className="text-faint">0</span>}</td>
                <td className="px-3 py-2.5">
                  {r.tracked ? <span className="text-ok"><Check className="inline size-3.5" /> in the bank</span> : r.zero > 0 ? <span className="rounded-full bg-sale/10 px-2 py-0.5 text-[11px] font-semibold text-sale">Missing content</span> : <span className="rounded-full bg-warn/10 px-2 py-0.5 text-[11px] font-semibold text-warn">Not tracked</span>}
                </td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={5} className="px-3 py-10 text-center text-muted">Nobody has searched the shop in this period yet. This list fills itself as visitors search.</td></tr>}
          </tbody>
        </table>
      </div>
    </ActionForm>
  );
}
export function SuggestButton() {
  return (
    <ActionForm action={suggestFromSearchAction}>
      <SubmitButton variant="dark">Suggest keywords from top searches</SubmitButton>
    </ActionForm>
  );
}
