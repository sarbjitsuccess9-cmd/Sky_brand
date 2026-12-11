"use client";

import { useState } from "react";
import { Ban, Check, Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { ACTIONS, ADMIN_MODULES, MODULE_GROUPS, type Action, type PermSet } from "../modules";

const LABEL: Record<Action, string> = { view: "See", edit: "Change", delete: "Delete", export: "Export" };
const GRID = "grid grid-cols-[minmax(0,1fr)_repeat(4,44px)] items-center sm:grid-cols-[minmax(0,1fr)_repeat(4,64px)]";

function Legend({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line bg-mist/50 px-4 py-2 text-[11.5px] text-muted">{children}</div>;
}

function Head({ onCol, disabled }: { onCol?: (a: Action) => void; disabled?: boolean }) {
  return (
    <div className={cn(GRID, "sticky top-16 z-10 border-b border-line bg-white px-4 py-2 text-[10.5px] font-semibold uppercase tracking-wider text-faint")}>
      <span>Module</span>
      {ACTIONS.map((a) => (
        <button key={a} type="button" disabled={disabled || !onCol} onClick={() => onCol?.(a)} className={cn("text-center", onCol && !disabled && "hover:text-brand")} title={onCol ? `Toggle ${LABEL[a]} for every module` : undefined}>
          {LABEL[a]}
        </button>
      ))}
    </div>
  );
}

/* ── Role editor: plain checkboxes ───────────────────────────────────────────── */
export function RoleMatrix({ initial, locked, grantable }: { initial: Record<string, PermSet>; locked?: boolean; grantable: Record<string, PermSet> }) {
  const [m, setM] = useState<Record<string, PermSet>>(initial);
  const set = (key: string, a: Action, v: boolean) =>
    setM((cur) => {
      const p = { ...cur[key]!, [a]: v };
      if (v && a !== "view") p.view = true;
      if (!v && a === "view") { p.edit = p.delete = p.export = false; }
      return { ...cur, [key]: p };
    });
  const row = (key: string, v: boolean) => ACTIONS.forEach((a) => grantable[key]![a] && set(key, a, v));
  const col = (a: Action) => {
    const every = ADMIN_MODULES.every((x) => !grantable[x.key]![a] || m[x.key]![a]);
    ADMIN_MODULES.forEach((x) => grantable[x.key]![a] && set(x.key, a, !every));
  };
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-white">
      {locked ? <Legend>This role has every permission, including modules added later. It can&apos;t be edited.</Legend> : <Legend><span>Tick what this role can do. Ticking Change, Delete or Export also ticks See.</span><span>Tap a column title to toggle it for all modules.</span></Legend>}
      <Head onCol={locked ? undefined : col} disabled={locked} />
      {MODULE_GROUPS.map((g) => (
        <div key={g}>
          <p className="bg-mist/70 px-4 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-muted">{g}</p>
          {ADMIN_MODULES.filter((x) => x.group === g).map((x) => (
            <div key={x.key} className={cn(GRID, "border-t border-line px-4 py-2 text-[13px]")}>
              <button type="button" disabled={locked} onClick={() => row(x.key, !ACTIONS.every((a) => !grantable[x.key]![a] || m[x.key]![a]))} className="min-w-0 pr-2 text-left leading-tight hover:text-brand disabled:hover:text-ink">
                {x.label}
              </button>
              {ACTIONS.map((a) => {
                const on = locked || m[x.key]![a];
                const can = !locked && grantable[x.key]![a];
                return (
                  <label key={a} className="grid place-items-center" title={!can && !locked ? "You don't hold this permission yourself, so you can't hand it out." : `${LABEL[a]} ${x.label}`}>
                    <input type="checkbox" name={on && !locked ? `p.${x.key}.${a}` : undefined} value="1" checked={on} disabled={!can} onChange={(e) => set(x.key, a, e.target.checked)} className="size-[18px] accent-brand disabled:opacity-40" aria-label={`${LABEL[a]} ${x.label}`} />
                  </label>
                );
              })}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/* ── Per-person exceptions: tri-state cells on top of the role ───────────────── */
export type Tri = 1 | 0 | null;
export function OverrideMatrix({ role, initial, grantable, locked }: { role: Record<string, PermSet>; initial: Record<string, Record<Action, Tri>>; grantable: Record<string, PermSet>; locked?: boolean }) {
  const blank: Record<Action, Tri> = { view: null, edit: null, delete: null, export: null };
  const [o, setO] = useState<Record<string, Record<Action, Tri>>>(() => Object.fromEntries(ADMIN_MODULES.map((x) => [x.key, { ...blank, ...(initial[x.key] ?? {}) }])));
  const eff = (key: string): PermSet => {
    const p = { view: false, edit: false, delete: false, export: false } as PermSet;
    for (const a of ACTIONS) p[a] = o[key]![a] === null ? role[key]![a] : o[key]![a] === 1;
    if (!p.view) p.edit = p.delete = p.export = false;
    return p;
  };
  const cycle = (key: string, a: Action) => {
    if (locked) return;
    setO((cur) => {
      const now = cur[key]![a];
      const canGrant = grantable[key]![a];
      const next: Tri = now === null ? (canGrant ? 1 : 0) : now === 1 ? 0 : null;
      const row = { ...cur[key]!, [a]: next };
      if (next === 1 && a !== "view") row.view = row.view === 0 || row.view === null ? (grantable[key]!.view ? 1 : row.view) : row.view;
      return { ...cur, [key]: row };
    });
  };
  const count = Object.values(o).reduce((n, r) => n + ACTIONS.filter((a) => r[a] !== null).length, 0);
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-white">
      <Legend>
        <span className="flex items-center gap-1.5"><i className="grid size-4 place-items-center rounded border border-line bg-white"><Check className="size-3 text-ok" /></i> allowed by role</span>
        <span className="flex items-center gap-1.5"><i className="grid size-4 place-items-center rounded border border-brand bg-brand text-white"><Plus className="size-3" /></i> extra access given to this person</span>
        <span className="flex items-center gap-1.5"><i className="grid size-4 place-items-center rounded border border-sale bg-sale text-white"><Ban className="size-3" /></i> taken away from this person</span>
        <span>Tap a cell to cycle: follow role → give → take away.</span>
      </Legend>
      <Head />
      {MODULE_GROUPS.map((g) => (
        <div key={g}>
          <p className="bg-mist/70 px-4 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-muted">{g}</p>
          {ADMIN_MODULES.filter((x) => x.group === g).map((x) => {
            const e = eff(x.key);
            return (
              <div key={x.key} className={cn(GRID, "border-t border-line px-4 py-1.5 text-[13px]")}>
                <span className="min-w-0 pr-2 leading-tight">{x.label}</span>
                {ACTIONS.map((a) => {
                  const v = o[x.key]![a];
                  const on = e[a];
                  return (
                    <span key={a} className="grid place-items-center">
                      <input type="hidden" name={`o.${x.key}.${a}`} value={v === null ? "" : String(v)} />
                      <button
                        type="button"
                        disabled={locked}
                        onClick={() => cycle(x.key, a)}
                        aria-label={`${LABEL[a]} ${x.label}: ${v === null ? (on ? "allowed by role" : "not allowed by role") : v === 1 ? "granted to this person" : "taken away from this person"}`}
                        className={cn(
                          "grid size-7 place-items-center rounded-lg border transition active:scale-90 disabled:opacity-50",
                          v === 1 ? "border-brand bg-brand text-white" : v === 0 ? "border-sale bg-sale text-white" : on ? "border-line bg-white text-ok hover:border-ink" : "border-line bg-mist/40 text-faint hover:border-ink",
                        )}
                      >
                        {v === 1 ? <Plus className="size-3.5" /> : v === 0 ? <Ban className="size-3.5" /> : on ? <Check className="size-3.5" /> : <Minus className="size-3.5" />}
                      </button>
                    </span>
                  );
                })}
              </div>
            );
          })}
        </div>
      ))}
      <p className="border-t border-line bg-mist/50 px-4 py-2 text-[12px] text-muted">{count === 0 ? "No exceptions — this person follows the role exactly." : `${count} exception${count === 1 ? "" : "s"} on top of the role.`}</p>
    </div>
  );
}
