import { env } from "@/lib/env";
import Link from "next/link";
import { MessageCircle, Phone, Wrench } from "lucide-react";
import { Mark } from "@/components/layout/Logo";
import type { Maintenance, Support } from "../schema";

/** Shown instead of the website while the "maintenance" setting has site = on (staff are let through). */
export function MaintenanceScreen({ m, support }: { m: Maintenance; support: Support }) {
  return (
    <main className="relative grid min-h-dvh place-items-center overflow-hidden bg-night px-6 text-center text-white">
      <div className="grid-lines absolute inset-0 opacity-40" />
      <div className="absolute -left-32 top-1/4 size-[480px] rounded-full bg-brand/30 blur-[130px]" />
      <div className="relative max-w-lg">
        <Mark className="mx-auto size-14" />
        <span className="mx-auto mt-8 grid size-14 place-items-center rounded-2xl bg-white/10 text-glow">
          <Wrench className="size-6" />
        </span>
        <h1 className="mt-5 font-display text-4xl font-extrabold tracking-tight sm:text-5xl">
          Back <span className="font-serif font-normal italic text-gradient">soon.</span>
        </h1>
        <p className="mt-4 text-[16px] leading-relaxed text-white/70">{m.message}</p>
        {m.until && <p className="mt-2 text-[14px] font-semibold text-glow">Expected back: {m.until}</p>}
        <div className="mt-8 flex flex-wrap justify-center gap-3 text-[14px]">
          {support.phone && (
            <a href={`tel:${support.phone}`} className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 font-semibold text-ink">
              <Phone className="size-4" /> {support.phone}
            </a>
          )}
          {support.whatsapp && (
            <a href={`https://wa.me/${support.whatsapp.replace(/\D/g, "")}`} className="inline-flex h-11 items-center gap-2 rounded-full border border-white/25 px-5 font-semibold">
              <MessageCircle className="size-4" /> WhatsApp
            </a>
          )}
        </div>
        {env.adminLoginPath === "/admin/login" && (
          <Link href="/admin/login" className="mt-10 inline-block text-[12px] text-white/35 hover:text-white/70">
            Staff sign in
          </Link>
        )}
      </div>
    </main>
  );
}
