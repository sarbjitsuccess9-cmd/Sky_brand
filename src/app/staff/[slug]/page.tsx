import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { ipFromHeaders } from "@/lib/clientIp";
import { ipAllowed, parseAllowList } from "@/lib/ipAllow";
import { getSession } from "@/lib/session";
import { Wordmark } from "@/components/layout/Logo";
import { AdminLoginForm } from "@/features/admin/components/AdminLoginForm";
import { getLoginTypeBySlug } from "@/features/admin/roles/service";

export const metadata: Metadata = { title: "Staff sign in", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

// A custom login type (Admin → Roles → Login types): the same staff sign-in (same password, lockout, 2-step and login-hours checks) behind its own
// address. After sign-in /admin/door/<slug> checks that the person's role belongs to this door and sends them to its landing page.
export default async function LoginDoor({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const lt = /^[a-z0-9-]{3,40}$/.test(slug) ? await getLoginTypeBySlug(slug) : null;
  if (!lt || !lt.is_active) notFound();
  const allow = parseAllowList(process.env.ADMIN_ALLOWED_IPS);
  if (allow.length) { const h = await headers(); if (!ipAllowed(ipFromHeaders((n) => h.get(n)), allow)) notFound(); }
  const s = await getSession();
  if (s?.role === "admin") redirect(`/admin/door/${lt.slug}`);
  return (
    <div className="relative grid min-h-dvh place-items-center overflow-hidden bg-night px-4 py-10">
      <div className="grid-lines absolute inset-0 opacity-50" />
      <div className="absolute -left-40 top-10 size-[520px] rounded-full bg-brand/25 blur-[140px]" />
      <div className="relative w-full max-w-[420px]">
        <div className="mb-6 flex flex-col items-center"><Wordmark dark /><p className="mt-1 font-mono text-[10px] uppercase tracking-[0.2em] text-glow">{lt.label}</p></div>
        <div className="rounded-3xl border border-white/10 bg-white p-7 shadow-lift sm:p-8">
          <div className="mb-6 flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand"><ShieldCheck className="size-5" /></span>
            <div><h1 className="font-display text-2xl font-bold tracking-tight">{lt.label}</h1>{lt.tagline && <p className="text-sm text-muted">{lt.tagline}</p>}</div>
          </div>
          <AdminLoginForm next={`/admin/door/${lt.slug}`} />
        </div>
      </div>
    </div>
  );
}
