"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Search, Users, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { pickedLabelsAction, previewAudienceAction, searchMembersAction, type Preview } from "../actions";
import type { Facets } from "../audience";
import { emptyFilter, humanize, ROLE_LABEL, MEMBER_ROLES, type AudienceFilter } from "../types";

export type SetOption = { id: number; name: string; member_count: number; created_at: string; batch_title: string | null };
type Person = { key: string; role: string; name: string; business: string | null; plan: string; where: string };

const box = "rounded-2xl border border-line bg-white";
const input = "h-10 w-full rounded-xl border border-line bg-white px-3 text-[13px] outline-none placeholder:text-faint focus:border-brand focus:ring-4 focus:ring-brand/10";

function ChipSelect({ label, options, value, onChange, hint }: { label: string; options: { key: string; label: string; n: number }[]; value: string[]; onChange: (v: string[]) => void; hint?: string }) {
  const [q, setQ] = useState("");
  const shown = options.filter((o) => !q || o.label.toLowerCase().includes(q.toLowerCase())).slice(0, 60);
  const toggle = (k: string) => onChange(value.includes(k) ? value.filter((x) => x !== k) : [...value, k]);
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="text-[12px] font-semibold">{label}{value.length > 0 && <span className="ml-1.5 rounded-full bg-brand/10 px-1.5 text-[11px] text-brand">{value.length}</span>}</span>
        {value.length > 0 && <button type="button" onClick={() => onChange([])} className="text-[11px] font-medium text-muted hover:text-ink">Clear</button>}
      </div>
      {options.length > 8 && <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${label.toLowerCase()}…`} className={cn(input, "mb-1.5 !h-9")} />}
      <div className="max-h-36 overflow-y-auto rounded-xl border border-line p-1.5">
        {shown.length === 0 && <p className="px-2 py-1.5 text-[12px] text-muted">{hint ?? "Nothing to choose from yet."}</p>}
        <div className="flex flex-wrap gap-1.5">
          {shown.map((o) => {
            const on = value.includes(o.key);
            return (
              <button key={o.key} type="button" onClick={() => toggle(o.key)} aria-pressed={on} className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[12px] font-medium transition", on ? "border-brand bg-brand text-white" : "border-line hover:border-ink")}>
                {on && <Check className="size-3" />}{o.label}<span className={cn("text-[10.5px]", on ? "text-white/80" : "text-faint")}>{o.n}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** Who should get this? Writes three hidden inputs (filter, audience_mode, audience_id) and shows a live count. */
export function Targeting({ facets, lastSet, saved, initial }: { facets: Facets; lastSet: SetOption | null; saved: SetOption[]; initial?: { mode?: string; filter?: AudienceFilter; audienceId?: number | null } }) {
  const [mode, setMode] = useState<"filter" | "last" | "saved" | "picked">((initial?.mode as "filter") ?? "filter");
  const [filter, setFilter] = useState<AudienceFilter>(initial?.filter ?? emptyFilter());
  const [savedId, setSavedId] = useState<number | null>(initial?.audienceId ?? saved[0]?.id ?? null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<AudienceFilter>) => setFilter((f) => ({ ...f, ...p }));
  const audienceId = mode === "last" ? lastSet?.id ?? null : mode === "saved" ? savedId : null;

  // hand-picked people
  const [picks, setPicks] = useState<Person[]>([]);
  const [q, setQ] = useState("");
  const [found, setFound] = useState<Person[]>([]);
  useEffect(() => {
    if (!filter.picked.length) return void setPicks([]);
    if (picks.length === filter.picked.length && picks.every((p) => filter.picked.includes(p.key))) return;
    void pickedLabelsAction(filter.picked).then(setPicks);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter.picked.join(",")]);
  useEffect(() => {
    if (q.trim().length < 2) return void setFound([]);
    const t = setTimeout(() => void searchMembersAction(q).then(setFound), 250);
    return () => clearTimeout(t);
  }, [q]);

  const seq = useRef(0);
  const key = JSON.stringify([mode, filter, audienceId]);
  useEffect(() => {
    const my = ++seq.current;
    setBusy(true);
    const t = setTimeout(() => {
      void previewAudienceAction({ mode, filter, audienceId }).then((p) => {
        if (my === seq.current) {
          setPreview(p);
          setBusy(false);
        }
      });
    }, 280);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const anyFilter = useMemo(() => filter.roles.length + filter.categories.length + filter.types.length + filter.plans.length + filter.states.length + filter.cities.length > 0, [filter]);
  const modes: { k: typeof mode; t: string; d: string; off?: boolean }[] = [
    { k: "filter", t: "Everyone matching", d: anyFilter ? "Members who fit the filters below." : "No filters = every active member. Narrow it below." },
    { k: "last", t: "The last user set", d: lastSet ? `${lastSet.member_count} members from “${lastSet.batch_title ?? lastSet.name}” · ${lastSet.created_at.slice(0, 10)}` : "Nothing sent yet — your first send creates it.", off: !lastSet },
    { k: "saved", t: "A saved set", d: saved.length ? `${saved.length} saved set${saved.length === 1 ? "" : "s"}` : "Save a set from any sent batch to reuse it here.", off: !saved.length },
    { k: "picked", t: "Only people I pick", d: "Search and add members by hand." },
  ];
  const showFilters = mode === "filter";
  const showPicker = mode === "filter" || mode === "picked";

  return (
    <div className="space-y-4">
      <input type="hidden" name="filter" value={JSON.stringify({ ...filter, pickedOnly: mode === "picked" })} />
      <input type="hidden" name="audience_mode" value={mode} />
      <input type="hidden" name="audience_id" value={audienceId ?? ""} />

      <div className="grid gap-2 sm:grid-cols-2">
        {modes.map((m) => (
          <button key={m.k} type="button" disabled={m.off} onClick={() => setMode(m.k)} aria-pressed={mode === m.k} className={cn("rounded-2xl border p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-45", mode === m.k ? "border-brand bg-brand-50 ring-2 ring-brand/20" : "border-line bg-white hover:border-ink/30")}>
            <p className="text-[13.5px] font-semibold">{m.t}</p>
            <p className="text-[12px] text-muted">{m.d}</p>
          </button>
        ))}
      </div>

      {mode === "saved" && (
        <select value={savedId ?? ""} onChange={(e) => setSavedId(Number(e.target.value) || null)} className={input} aria-label="Saved set">
          {saved.map((s) => <option key={s.id} value={s.id}>{s.name} · {s.member_count} members</option>)}
        </select>
      )}

      {showFilters && (
        <div className={cn(box, "space-y-4 p-4")}>
          <div>
            <span className="mb-1 block text-[12px] font-semibold">Member type</span>
            <div className="flex flex-wrap gap-1.5">
              {MEMBER_ROLES.map((r) => {
                const on = filter.roles.includes(r);
                return (
                  <button key={r} type="button" aria-pressed={on} onClick={() => set({ roles: on ? filter.roles.filter((x) => x !== r) : [...filter.roles, r] })} className={cn("inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-[12.5px] font-medium", on ? "border-brand bg-brand text-white" : "border-line hover:border-ink")}>
                    {on && <Check className="size-3" />}{ROLE_LABEL[r]}<span className={cn("text-[11px]", on ? "text-white/80" : "text-faint")}>{facets.roles[r] ?? 0}</span>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <ChipSelect label="Plan" options={facets.plans.map((p) => ({ key: p.key, label: humanize(p.key), n: p.n }))} value={filter.plans} onChange={(v) => set({ plans: v })} />
            <ChipSelect label="Business category" options={facets.categories.map((c) => ({ key: c.key, label: humanize(c.label), n: c.n }))} value={filter.categories} onChange={(v) => set({ categories: v })} />
            <ChipSelect label="Business type" options={facets.types.map((c) => ({ key: c.key, label: humanize(c.label), n: c.n }))} value={filter.types} onChange={(v) => set({ types: v })} />
            <ChipSelect label="State" options={facets.states.map((c) => ({ key: c.key, label: c.key, n: c.n }))} value={filter.states} onChange={(v) => set({ states: v })} hint="B2B sellers have no state on file." />
            <ChipSelect label="City" options={facets.cities.map((c) => ({ key: c.key, label: c.key, n: c.n }))} value={filter.cities} onChange={(v) => set({ cities: v })} />
          </div>
        </div>
      )}

      {showPicker && (
        <div className={cn(box, "p-4")}>
          <p className="mb-1 text-[12px] font-semibold">{mode === "picked" ? "Pick members" : "Always include these members"}</p>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-3 size-4 text-faint" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, business, e-mail, phone or id…" className={cn(input, "pl-9")} aria-label="Search members" />
          </div>
          {found.length > 0 && (
            <ul className="mt-2 divide-y divide-line overflow-hidden rounded-xl border border-line">
              {found.filter((f) => !filter.picked.includes(f.key)).map((f) => (
                <li key={f.key}>
                  <button type="button" onClick={() => { set({ picked: [...filter.picked, f.key] }); setQ(""); setFound([]); }} className="flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] hover:bg-mist">
                    <span className="min-w-0 flex-1 truncate"><b>{f.name}</b>{f.business ? ` · ${f.business}` : ""}</span>
                    <span className="text-[11px] text-muted">{ROLE_LABEL[f.role as keyof typeof ROLE_LABEL]} · {humanize(f.plan)}{f.where ? ` · ${f.where}` : ""}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {filter.picked.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {filter.picked.map((k) => {
                const p = picks.find((x) => x.key === k);
                return (
                  <span key={k} className="inline-flex items-center gap-1 rounded-full bg-ink px-2.5 py-1 text-[12px] font-medium text-white">
                    {p?.name ?? k}
                    <button type="button" aria-label="Remove" onClick={() => set({ picked: filter.picked.filter((x) => x !== k) })}><X className="size-3" /></button>
                  </span>
                );
              })}
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-ink px-4 py-3 text-white" aria-live="polite">
        <Users className="size-5 shrink-0 text-glow" />
        <p className="text-[14px] font-semibold">{busy && !preview ? "Counting…" : <><span className="tabular-nums">{preview?.count ?? 0}</span> member{preview?.count === 1 ? "" : "s"} will receive this</>}</p>
        {preview && preview.count > 0 && (
          <p className="text-[12px] text-white/70">{Object.entries(preview.byRole).map(([r, n]) => `${n} ${ROLE_LABEL[r as keyof typeof ROLE_LABEL]?.toLowerCase() ?? r}`).join(" · ")}</p>
        )}
        {preview && preview.sample.length > 0 && <p className="w-full truncate text-[12px] text-white/60">{preview.sample.map((s) => s.name).join(", ")}{preview.count > preview.sample.length ? " …" : ""}</p>}
      </div>
    </div>
  );
}
