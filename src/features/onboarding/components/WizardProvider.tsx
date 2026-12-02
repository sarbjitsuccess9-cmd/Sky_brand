"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { EMPTY_DRAFT, type WizardDraft } from "../types";

const KEY = "sky_wizard_v1";

type Ctx = {
  draft: WizardDraft;
  ready: boolean;
  update: (patch: Partial<WizardDraft>) => void;
  go: (step: number) => void;
  direction: 1 | -1;
  password: string;
  setPassword: (p: string) => void;
  reset: () => void;
  clearSaved: () => void;
};

const WizardCtx = createContext<Ctx | null>(null);

export function useWizard() {
  const c = useContext(WizardCtx);
  if (!c) throw new Error("useWizard must be used inside <WizardProvider>");
  return c;
}

export function WizardProvider({
  children,
  initialType,
  resume,
  signedIn,
}: {
  children: React.ReactNode;
  initialType?: { key: string; id: number; name: string; category: string | null } | null;
  resume?: boolean;
  signedIn?: boolean;
}) {
  const [draft, setDraft] = useState<WizardDraft>(EMPTY_DRAFT);
  const [ready, setReady] = useState(false);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [password, setPassword] = useState("");
  const loaded = useRef(false);
  const stopped = useRef(false);

  // Restore the draft (survives refresh and the Google sign-in round trip).
  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    let saved: WizardDraft = EMPTY_DRAFT;
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) saved = { ...EMPTY_DRAFT, ...(JSON.parse(raw) as Partial<WizardDraft>), docs: { ...EMPTY_DRAFT.docs, ...(JSON.parse(raw).docs ?? {}) } };
    } catch {
      saved = EMPTY_DRAFT;
    }
    // An explicit ?type= (e.g. "Start this business" on /business/[slug]) wins over an older draft — except when resuming after sign-in.
    if (initialType && (!saved.typeKey || (!resume && saved.typeKey !== initialType.key))) {
      saved = { ...saved, ideaMode: "type", typeKey: initialType.key, typeId: initialType.id, typeName: initialType.name, typeCategory: initialType.category };
    }
    if (saved.step === 8) saved = { ...saved, step: 7 }; // never resume mid-launch
    if (resume && signedIn && saved.brandName) saved = { ...saved, step: 7 };
    setDraft(saved);
    setReady(true);
  }, [initialType, resume, signedIn]);

  useEffect(() => {
    if (!ready || stopped.current) return;
    const t = setTimeout(() => {
      try {
        localStorage.setItem(KEY, JSON.stringify(draft));
      } catch {
        /* private mode — wizard still works for this visit */
      }
    }, 250);
    return () => clearTimeout(t);
  }, [draft, ready]);

  const update = useCallback((patch: Partial<WizardDraft>) => setDraft((d) => ({ ...d, ...patch })), []);
  const go = useCallback((step: number) => {
    setDraft((d) => {
      setDirection(step >= d.step ? 1 : -1);
      return { ...d, step: Math.max(0, Math.min(8, step)) };
    });
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);
  const reset = useCallback(() => {
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
    setDraft(EMPTY_DRAFT);
    setPassword("");
  }, []);

  // After launch: forget the saved draft without re-rendering the wizard back to the intro.
  const clearSaved = useCallback(() => {
    stopped.current = true;
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
  }, []);

  const value = useMemo(
    () => ({ draft, ready, update, go, direction, password, setPassword, reset, clearSaved }),
    [draft, ready, update, go, direction, password, reset, clearSaved],
  );
  return <WizardCtx.Provider value={value}>{children}</WizardCtx.Provider>;
}
