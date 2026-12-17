"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useMe } from "@/components/layout/SessionIsland";
import { load, record, resolve, save, setExplicit, setRole, type IntentState } from "./engine";
import { INTENT_IDS, type IntentId } from "./types";

// The visitor's intent, resolved in the browser (see engine.ts). The server never sees it, so cached pages stay identical for everybody;
// this provider only (1) records which pages were visited, (2) mirrors the answer onto <html data-intent> for the CSS in config.ts,
// (3) handles `[data-set-intent]` / `[data-clear-intent]` clicks anywhere in the server-rendered HTML, and (4) shares it with client islands.
type Ctx = { intent: IntentId | null; cats: number[]; set: (id: IntentId | null) => void };
const C = createContext<Ctx>({ intent: null, cats: [], set: () => undefined });
export const useIntent = () => useContext(C);

const apply = (id: IntentId | null) => {
  const d = document.documentElement;
  if (id) d.setAttribute("data-intent", id);
  else d.removeAttribute("data-intent");
};

export function IntentProvider({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const me = useMe();
  const role = me?.role ?? null;
  const [intent, setIntent] = useState<IntentId | null>(null);
  const [cats, setCats] = useState<number[]>([]);
  const state = useRef<IntentState | null>(null);

  const commit = useCallback((s: IntentState) => {
    state.current = s;
    save(s);
    const id = resolve(s);
    apply(id);
    setIntent(id);
    setCats(s.cats);
  }, []);

  // One event per navigation.
  useEffect(() => {
    commit(setRole(record(load(), path, window.location.search), role));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path]);

  // The signed-in role arrives after /api/me answers (or changes on sign-out): fold it in without counting a page view.
  useEffect(() => {
    const s = state.current ?? load();
    const n = setRole(s, role);
    if (n !== s || !state.current) commit(n);
  }, [role, commit]);

  const set = useCallback(
    (id: IntentId | null) => commit(setExplicit(state.current ?? load(), id)),
    [commit],
  );

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const t = (e.target as Element | null)?.closest?.("[data-set-intent],[data-clear-intent]");
      if (!t) return;
      if (t.hasAttribute("data-clear-intent")) set(null);
      else {
        const v = t.getAttribute("data-set-intent") as IntentId;
        if (INTENT_IDS.includes(v)) set(v);
      }
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [set]);

  return <C.Provider value={{ intent, cats, set }}>{children}</C.Provider>;
}
