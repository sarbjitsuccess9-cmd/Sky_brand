"use client";

import { BadgeCheck, CalendarPlus, Power, Star } from "lucide-react";
import { changeEntrepreneurPlan, extendTrial, setEntrepreneurFlag } from "../actions";
import { ActionForm, SubmitButton } from "./ActionForm";
import { PLANS } from "../types";
import { cn } from "@/lib/utils";

const selectCls = "h-9 w-full rounded-xl border border-line bg-white px-3 text-[13px] outline-none focus:border-brand";

export function EntrepreneurActions({
  id,
  verified,
  active,
  featured,
  plan,
  trial,
  endDate,
}: {
  id: number;
  verified: boolean;
  active: boolean;
  featured: boolean;
  plan: string;
  trial: boolean;
  endDate: string | null;
}) {
  const flags = [
    { flag: "is_verified", on: verified, onLabel: "Verified", offLabel: "Verify account", icon: BadgeCheck },
    { flag: "is_featured", on: featured, onLabel: "Featured", offLabel: "Feature on Sky", icon: Star },
    { flag: "is_active", on: active, onLabel: "Active", offLabel: "Activate", icon: Power },
  ];
  return (
    <div className="space-y-4">
      <div className="grid gap-2">
        {flags.map(({ flag, on, onLabel, offLabel, icon: Icon }) => (
          <ActionForm key={flag} action={setEntrepreneurFlag} className="flex items-center justify-between gap-2 rounded-xl border border-line px-3 py-2">
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="flag" value={flag} />
            <input type="hidden" name="value" value={on ? "0" : "1"} />
            <span className="flex items-center gap-2 text-[13px] font-medium">
              <Icon className={cn("size-4", on ? (flag === "is_featured" ? "fill-gold text-gold" : "text-ok") : "text-faint")} />
              {on ? onLabel : flag === "is_active" ? "Deactivated" : `Not ${onLabel.toLowerCase()}`}
            </span>
            <SubmitButton size="sm" variant={on ? (flag === "is_active" ? "danger" : "outline") : "primary"}>
              {on ? (flag === "is_active" ? "Deactivate" : "Undo") : offLabel}
            </SubmitButton>
          </ActionForm>
        ))}
      </div>

      <ActionForm action={changeEntrepreneurPlan} className="space-y-2 rounded-xl border border-line p-3">
        <p className="text-[12px] font-semibold uppercase tracking-wider text-faint">Plan</p>
        <input type="hidden" name="id" value={id} />
        <div className="grid grid-cols-2 gap-2">
          <select name="plan" defaultValue={plan} className={selectCls} aria-label="Plan">
            {PLANS.map((p) => (
              <option key={p} value={p}>
                {p[0]!.toUpperCase() + p.slice(1)}
              </option>
            ))}
          </select>
          <select name="kind" defaultValue={trial ? "trial" : "paid"} className={selectCls} aria-label="Billing">
            <option value="trial">Free trial</option>
            <option value="paid">Paid</option>
          </select>
        </div>
        <label className="block text-[12px] text-muted">
          Runs until
          <input type="date" name="end_date" defaultValue={endDate ?? ""} className={`${selectCls} mt-1`} />
        </label>
        <SubmitButton size="sm" variant="dark" className="w-full">
          Save plan
        </SubmitButton>
      </ActionForm>

      <ActionForm action={extendTrial} className="space-y-2 rounded-xl border border-line p-3">
        <p className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wider text-faint">
          <CalendarPlus className="size-3.5" /> Extend plan
        </p>
        <input type="hidden" name="id" value={id} />
        <div className="flex gap-2">
          <select name="months" defaultValue="1" className={selectCls} aria-label="Months">
            {[1, 2, 3, 6, 12].map((m) => (
              <option key={m} value={m}>
                +{m} month{m > 1 ? "s" : ""}
              </option>
            ))}
          </select>
          <SubmitButton size="sm" variant="primary">
            Extend
          </SubmitButton>
        </div>
        <p className="text-[11px] text-muted">The entrepreneur gets a message in their Engine inbox.</p>
      </ActionForm>
    </div>
  );
}
