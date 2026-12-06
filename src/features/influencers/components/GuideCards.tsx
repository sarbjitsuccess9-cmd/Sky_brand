import { Camera, Clapperboard, Megaphone, ShieldCheck, Target, TrendingUp } from "lucide-react";
import { cn } from "@/lib/utils";

// Free "make videos to grow your brand" guides. Plain content, no tables — safe on every surface (site, Engine, Seller Hub).
const GUIDES = [
  { icon: Clapperboard, title: "Hook them in 3 seconds", tips: ["Show the product in use first, logo later", "Start mid-action — no 'hi guys' intros", "Put the main benefit in the first caption line"] },
  { icon: Camera, title: "Shoot it on your phone", tips: ["Vertical 9:16, window light, clean audio", "Hold for 20–40 seconds — shorter wins", "Add captions: most people watch muted"] },
  { icon: Target, title: "Brief a creator well", tips: ["One goal per video: sales, leads or awareness", "Share 3 things to show and 2 to avoid", "Give a deadline and the exact link to use"] },
  { icon: Megaphone, title: "Post when your buyers scroll", tips: ["Evenings 7–10 pm and weekend mornings work best", "Reply to every comment in the first hour", "Pin the buy link in the caption and bio"] },
  { icon: ShieldCheck, title: "Keep it honest and legal", tips: ["Paid posts must say #ad or #paidpartnership", "No made-up health, income or 'guaranteed' claims", "Use only music you're licensed to use"] },
  { icon: TrendingUp, title: "Measure what worked", tips: ["Give each creator their own tracking link", "Compare clicks, leads and sales per creator", "Re-hire the best two, rest the others"] },
];

export function GuideCards({ className, dark }: { className?: string; dark?: boolean }) {
  return (
    <div className={cn("grid gap-3 sm:grid-cols-2 xl:grid-cols-3", className)}>
      {GUIDES.map(({ icon: Icon, title, tips }) => (
        <article key={title} className={cn("rounded-2xl border p-5 transition hover:-translate-y-1 hover:shadow-lift", dark ? "border-white/10 bg-white/5 text-white" : "border-line bg-white")}>
          <div className="mb-3 flex items-center justify-between">
            <span className={cn("grid size-10 place-items-center rounded-xl", dark ? "bg-white/10 text-glow" : "bg-brand/10 text-brand")}><Icon className="size-5" /></span>
            <span className="rounded-full bg-ok/12 px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wide text-ok">Free guide</span>
          </div>
          <h3 className="font-display text-[16px] font-bold tracking-tight">{title}</h3>
          <ul className={cn("mt-2 space-y-1.5 text-[13.5px] leading-snug", dark ? "text-white/70" : "text-muted")}>
            {tips.map((t) => <li key={t} className="flex gap-2"><span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-brand" />{t}</li>)}
          </ul>
        </article>
      ))}
    </div>
  );
}
