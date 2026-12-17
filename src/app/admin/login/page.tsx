import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { getSession } from "@/lib/session";
import { Wordmark } from "@/components/layout/Logo";
import { getStaffAccess } from "@/features/admin/rbac";
import { AdminLoginForm } from "@/features/admin/components/AdminLoginForm";
import { LOGIN_REASONS } from "@/features/admin/staff/legacy";
import { safePath } from "@/lib/safeRedirect";

export const metadata: Metadata = { title: "Staff sign in", robots: { index: false } };

/** Why the console sent someone back here (?blocked=…): suspended / invite pending (RB) and the shift, holiday, leave and network rules (STF). */
function blockedMessage(b: string): string | null {
  const key = b === "invited" ? "invite_pending" : b === "shift_end" ? "outside_hours" : b;
  const r = LOGIN_REASONS[key];
  return r && r.message ? (b === "shift_end" ? `Your shift has ended, so you were signed out. ${r.message}` : r.message) : null;
}

export default async function AdminLoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const s = await getSession();
  // A signed-in staff member who has been suspended must not bounce between here and the console.
  const access = s?.role === "admin" ? await getStaffAccess() : null;
  if (s?.role === "admin" && access?.status === "active") { const n = safePath(sp.next, "/admin"); redirect(n === "/admin" || n.startsWith("/admin/") ? n : "/admin"); }
  const blocked = access && access.status !== "active" ? access.status : sp.blocked;
  return (
    <div className="relative grid min-h-dvh place-items-center overflow-hidden bg-night px-4 py-10">
      <div className="grid-lines absolute inset-0 opacity-50" />
      <div className="absolute -left-40 top-10 size-[520px] rounded-full bg-brand/25 blur-[140px]" />
      <div className="absolute -right-40 bottom-0 size-[420px] rounded-full bg-glow/15 blur-[140px]" />
      <div className="relative w-full max-w-[420px]">
        <div className="mb-6 flex flex-col items-center">
          <Wordmark dark />
          <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.2em] text-glow">Staff console</p>
        </div>
        <div className="rounded-3xl border border-white/10 bg-white p-7 shadow-lift sm:p-8">
          <div className="mb-6 flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand">
              <ShieldCheck className="size-5" />
            </span>
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight">Staff sign in</h1>
            </div>
          </div>
          {sp.set === "1" && <p role="status" className="mb-4 rounded-xl border border-ok/30 bg-ok/5 px-4 py-3 text-sm text-ok">Password saved. Sign in with it now — you will be asked to set up your 2-step code next if you hold full access.</p>}
          {blocked && (blockedMessage(blocked) ?? null) && (
            <p role="alert" className="mb-4 rounded-xl border border-warn/30 bg-warn/5 px-4 py-3 text-sm">{blockedMessage(blocked)}</p>
          )}
          <AdminLoginForm next={safePath(sp.next, "")} />
          {process.env.NODE_ENV !== "production" && (
            <p className="mt-5 rounded-xl bg-mist px-3 py-2 text-center text-[12px] text-muted">Dev account: admin@skybrand.in · admin1234</p>
          )}
        </div>
        <p className="mt-5 text-center text-[12px] text-white/40">Authorised Sky Brand staff only.</p>
      </div>
    </div>
  );
}
