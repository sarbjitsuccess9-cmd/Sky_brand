import Link from "next/link";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/Bits";
import { Panel, StatCard, Table, Pager, PageHeader, LinkTabs, th, td } from "@/features/admin/components/AdminUI";
import { ActionForm, SubmitButton, ConfirmButton } from "@/features/admin/components/ActionForm";
import { inr } from "../types";

// One kit for admin and engine books pages (both shells use the same tokens).
export { Panel, StatCard, Table, Pager, PageHeader, LinkTabs, th, td, ActionForm, SubmitButton, ConfirmButton, Badge, Link, inr };

export const inputCls = "h-10 w-full min-w-0 rounded-xl border border-line bg-white px-3 text-[14px] text-ink placeholder:text-faint outline-none focus:border-brand focus:ring-4 focus:ring-brand/10 disabled:bg-mist";
export const selectCls = inputCls + " pr-8";
export const areaCls = "min-h-[72px] w-full rounded-xl border border-line bg-white px-3 py-2 text-[14px] text-ink outline-none focus:border-brand focus:ring-4 focus:ring-brand/10";

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={cn("block min-w-0", className)}>
      <span className="mb-1 block text-[12.5px] font-medium text-ink/80">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11.5px] text-muted">{hint}</span>}
    </label>
  );
}
export const FormGrid = ({ children, cols = 3 }: { children: React.ReactNode; cols?: 2 | 3 | 4 }) => (
  <div className={cn("grid gap-3 sm:grid-cols-2", cols === 3 && "lg:grid-cols-3", cols === 4 && "lg:grid-cols-4")}>{children}</div>
);

export function Money({ v, dp = 2, className, signed }: { v: number; dp?: number; className?: string; signed?: boolean }) {
  return <span className={cn("tabular-nums", signed && v < 0 && "text-sale", className)}>{inr(v, dp)}</span>;
}

export function Empty({ title, body, action }: { title: string; body?: string; action?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line bg-white px-4 py-10 text-center">
      <p className="font-display text-[16px] font-bold text-ink">{title}</p>
      {body && <p className="mx-auto mt-1 max-w-md text-[13px] text-muted">{body}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

/** GET filter row: a search box + any selects, keeps everything in the URL. */
export function Filters({ action, children, q }: { action: string; children?: React.ReactNode; q?: string }) {
  return (
    <form action={action} className="mb-4 flex flex-wrap items-center gap-2">
      <input name="q" defaultValue={q ?? ""} placeholder="Search" className="h-9 min-w-0 flex-1 basis-40 rounded-full border border-line bg-white px-3.5 text-[13px] outline-none placeholder:text-faint focus:border-brand focus:ring-4 focus:ring-brand/10 sm:max-w-xs" />
      {children}
      <button className="h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-white">Apply</button>
    </form>
  );
}
export const selSm = "h-9 rounded-full border border-line bg-white px-3 pr-7 text-[13px] font-medium text-ink outline-none focus:border-brand";

export function Details({ title, children, open }: { title: string; children: React.ReactNode; open?: boolean }) {
  return (
    <details open={open} className="group mb-4 rounded-2xl border border-line bg-white">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-[14px] font-semibold text-ink [&::-webkit-details-marker]:hidden">
        {title}
        <span className="text-[12px] font-medium text-brand group-open:hidden">Open</span>
        <span className="hidden text-[12px] font-medium text-muted group-open:inline">Close</span>
      </summary>
      <div className="border-t border-line p-4">{children}</div>
    </details>
  );
}

export const STATUS_TONE: Record<string, "ok" | "warn" | "sale" | "muted" | "brand"> = { open: "warn", part: "brand", paid: "ok", void: "muted", posted: "ok", recorded: "warn", refunded: "ok", adjusted: "brand", deducted: "warn", deposited: "ok", certified: "ok", pending: "warn", filed: "ok", skipped: "muted" };
export const StatusBadge = ({ s }: { s: string }) => <Badge tone={STATUS_TONE[s] ?? "muted"}>{s}</Badge>;

export const q1 = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
export type SP = Record<string, string | string[] | undefined>;
