"use client";

import { createContext, useCallback, useContext, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CheckCircle2, Info, X, XCircle } from "lucide-react";

type ToastKind = "success" | "error" | "info";
type ToastAction = { label: string; onClick: () => void };
type ToastItem = { id: number; kind: ToastKind; title: string; body?: string; actions?: ToastAction[]; sticky?: boolean };
type ToastInput = Omit<ToastItem, "id">;

const Ctx = createContext<{ toast: (t: ToastInput) => void; dismiss: (id: number) => void } | null>(null);

export function useToast() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useToast must be used inside <ToastProvider>");
  return c;
}

const icons = {
  success: <CheckCircle2 className="size-5 text-ok" />,
  error: <XCircle className="size-5 text-sale" />,
  info: <Info className="size-5 text-brand" />,
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const dismiss = useCallback((id: number) => setItems((xs) => xs.filter((x) => x.id !== id)), []);
  const toast = useCallback(
    (t: ToastInput) => {
      const id = Date.now() + Math.random();
      setItems((xs) => [...xs.slice(-3), { ...t, id }]);
      if (!t.sticky && !t.actions?.length) setTimeout(() => dismiss(id), 4200);
    },
    [dismiss],
  );

  return (
    <Ctx.Provider value={{ toast, dismiss }}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[100] flex flex-col items-center gap-2 px-4 sm:bottom-6 sm:items-end sm:px-6" aria-live="polite">
        <AnimatePresence initial={false}>
          {items.map((t) => (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: 24, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.96 }}
              transition={{ type: "spring", stiffness: 380, damping: 30 }}
              className="pointer-events-auto w-full max-w-sm rounded-2xl border border-line bg-white/95 p-4 shadow-lift backdrop-blur"
              role="status"
            >
              <div className="flex gap-3">
                <div className="mt-0.5">{icons[t.kind]}</div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-ink">{t.title}</p>
                  {t.body && <p className="mt-0.5 text-[13px] leading-snug text-muted">{t.body}</p>}
                  {t.actions?.length ? (
                    <div className="mt-3 flex gap-2">
                      {t.actions.map((a, i) => (
                        <button
                          key={a.label}
                          onClick={() => {
                            a.onClick();
                            dismiss(t.id);
                          }}
                          className={i === 0 ? "rounded-full bg-brand px-3.5 py-1.5 text-[13px] font-semibold text-white" : "rounded-full border border-line px-3.5 py-1.5 text-[13px] font-semibold"}
                        >
                          {a.label}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
                <button onClick={() => dismiss(t.id)} className="text-faint hover:text-ink" aria-label="Dismiss">
                  <X className="size-4" />
                </button>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  );
}
