import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { getSession } from "@/lib/session";
import { Mark } from "@/components/layout/Logo";
import { AdminLoginForm } from "@/features/admin/components/AdminLoginForm";

export const metadata: Metadata = { title: "Staff sign in", robots: { index: false } };

export default async function AdminLoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const s = await getSession();
  if (s?.role === "admin") redirect(sp.next?.startsWith("/admin") ? sp.next : "/admin");
  return (
    <div className="relative grid min-h-dvh place-items-center overflow-hidden bg-night px-4 py-10">
      <div className="grid-lines absolute inset-0 opacity-50" />
      <div className="absolute -left-40 top-10 size-[520px] rounded-full bg-brand/25 blur-[140px]" />
      <div className="absolute -right-40 bottom-0 size-[420px] rounded-full bg-glow/15 blur-[140px]" />
      <div className="relative w-full max-w-[420px]">
        <div className="mb-6 flex items-center justify-center gap-3">
          <Mark className="size-11" />
          <div className="leading-tight">
            <p className="font-display text-xl font-extrabold tracking-tight text-white">SKY BRAND</p>
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-glow">Staff console</p>
          </div>
        </div>
        <div className="rounded-3xl border border-white/10 bg-white p-7 shadow-lift sm:p-8">
          <div className="mb-6 flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand">
              <ShieldCheck className="size-5" />
            </span>
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight">Staff sign in</h1>
              <p className="text-sm text-muted">Orders, entrepreneurs, documents and content.</p>
            </div>
          </div>
          <AdminLoginForm next={sp.next} />
          {process.env.NODE_ENV !== "production" && (
            <p className="mt-5 rounded-xl bg-mist px-3 py-2 text-center text-[12px] text-muted">Dev account: admin@skybrand.in · admin1234</p>
          )}
        </div>
        <p className="mt-5 text-center text-[12px] text-white/40">Authorised Sky Brand staff only.</p>
      </div>
    </div>
  );
}
