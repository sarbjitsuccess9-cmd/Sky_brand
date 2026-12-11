import Link from "next/link";
import { HelpCircle, Landmark, LogOut } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { logoutAction } from "@/features/auth/actions";
import { PanelBell } from "@/features/notifications/components/PanelBell";

/** Slim app frame for network partners and franchise owners (no shop header, app-like on phones). */
export function PartnerShell({ label, name, fundingHref, children }: { label: string; name: string; fundingHref?: string; children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-mist/50">
      <header className="sticky top-0 z-40 border-b border-line bg-white/85 pt-safe backdrop-blur-xl">
        <div className="wrap flex h-16 items-center gap-3">
          <Logo href="/" compact />
          <span className="rounded-full bg-ink px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-white">{label}</span>
          <div className="ml-auto flex items-center gap-1">
            {fundingHref && (
              <Link href={fundingHref} className="flex h-10 items-center gap-2 rounded-full bg-brand px-3.5 text-[13px] font-semibold text-white shadow-glow transition hover:bg-brand-600">
                <Landmark className="size-4" /> <span><span className="hidden sm:inline">Funding &amp; loans</span><span className="sm:hidden">Funding</span></span>
              </Link>
            )}
            <Link href="/support" className="hidden h-10 items-center gap-2 rounded-full px-3 text-[13px] font-semibold text-muted transition hover:bg-mist hover:text-ink sm:flex">
              <HelpCircle className="size-4" /> Help
            </Link>
            <PanelBell tone="light" />
            <span className="hidden max-w-40 truncate px-2 text-[13px] font-semibold sm:block">{name}</span>
            <form action={logoutAction}>
              <button className="flex h-10 items-center gap-2 rounded-full px-3 text-[13px] font-semibold text-sale transition hover:bg-sale/5">
                <LogOut className="size-4" /> <span className="hidden sm:inline">Sign out</span>
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="wrap pb-24 pt-5 sm:pt-8">{children}</main>
    </div>
  );
}

export function StatTile({ label, value, hint, tone = "light" }: { label: string; value: string; hint?: string; tone?: "light" | "dark" | "brand" }) {
  const t = tone === "dark" ? "bg-night text-white" : tone === "brand" ? "bg-brand text-white shadow-glow" : "border border-line bg-white";
  return (
    <div className={`rounded-2xl p-4 transition hover:-translate-y-0.5 sm:p-5 ${t}`}>
      <p className={`text-[12px] font-semibold ${tone === "light" ? "text-muted" : "text-white/70"}`}>{label}</p>
      <p className="mt-1.5 font-display text-2xl font-extrabold tracking-tight sm:text-[28px]">{value}</p>
      {hint && <p className={`mt-1 text-[12px] ${tone === "light" ? "text-faint" : "text-white/60"}`}>{hint}</p>}
    </div>
  );
}

export function Checklist({ items }: { items: { label: string; done: boolean; hint?: string }[] }) {
  const done = items.filter((i) => i.done).length;
  return (
    <div>
      <div className="flex items-center gap-3">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-mist">
          <div className="h-full rounded-full bg-gradient-to-r from-brand to-glow transition-all" style={{ width: `${Math.round((done / Math.max(items.length, 1)) * 100)}%` }} />
        </div>
        <span className="text-[12px] font-bold text-muted">
          {done}/{items.length}
        </span>
      </div>
      <ul className="mt-4 space-y-2">
        {items.map((i) => (
          <li key={i.label} className="flex items-start gap-3 rounded-xl px-1 py-1">
            <span className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-bold ${i.done ? "bg-ok text-white" : "border border-line bg-white text-faint"}`}>{i.done ? "✓" : ""}</span>
            <span>
              <span className={`block text-[14px] font-semibold ${i.done ? "text-ink" : "text-muted"}`}>{i.label}</span>
              {i.hint && <span className="block text-[12px] text-faint">{i.hint}</span>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
