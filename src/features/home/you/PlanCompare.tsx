"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, Minus } from "lucide-react";
import { LiquidToggle } from "@/components/ui/LiquidGlass";
import { cn } from "@/lib/utils";
import { PLAN_ROWS, type PlanMatrix } from "../planRows";

type ComparePlan = { plan_id: string; plan_name: string; matrix: PlanMatrix; hot: boolean };

/** "Compare every plan" table behind a liquid glass switch. Rows come from PLAN_ROWS, values from sky_plan_details.matrix. */
export function PlanCompare({ plans }: { plans: ComparePlan[] }) {
  const [open, setOpen] = useState(false);
  const rows = PLAN_ROWS.filter((r) => plans.some((p) => p.matrix[r.key] !== undefined));
  if (!rows.length) return null;

  return (
    <div className="mt-6">
      <label className="flex w-fit cursor-pointer items-center gap-3 rounded-full border border-line bg-white py-2 pl-4 pr-2 shadow-card">
        <span className="text-[14px] font-semibold">Compare every plan</span>
        <LiquidToggle checked={open} onChange={setOpen} label="Compare every plan" />
      </label>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.45, ease: [0.2, 0.8, 0.2, 1] }}
            className="overflow-hidden"
          >
            <div className="no-scrollbar mt-4 overflow-x-auto rounded-3xl border border-line bg-white">
              <table className="w-full min-w-[760px] text-left text-[13.5px]">
                <thead>
                  <tr className="border-b border-line">
                    <th className="sticky left-0 bg-white p-4 font-mono text-[11px] font-medium uppercase tracking-wider text-faint">What you get</th>
                    {plans.map((p) => (
                      <th key={p.plan_id} className={cn("p-4 font-display text-[15px] font-bold", p.hot && "bg-brand-50 text-brand")}>
                        {p.plan_name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <motion.tr
                      key={r.key}
                      initial={{ opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.03 * i }}
                      className="border-b border-line/70 last:border-0"
                    >
                      <th className="sticky left-0 bg-white p-4 font-medium">{r.label}</th>
                      {plans.map((p) => {
                        const v = p.matrix[r.key];
                        return (
                          <td key={p.plan_id} className={cn("p-4", p.hot && "bg-brand-50/60")}>
                            {v === true ? (
                              <Check className="size-4 text-ok" aria-label="Included" />
                            ) : v === false || v === undefined || v === "—" ? (
                              <Minus className="size-4 text-faint" aria-label="Not included" />
                            ) : (
                              <span className="font-semibold">{v}</span>
                            )}
                          </td>
                        );
                      })}
                    </motion.tr>
                  ))}
                </tbody>
              </table>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
