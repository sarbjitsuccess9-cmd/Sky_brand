import Link from "next/link";
import { buildMetadata } from "@/features/seo/metadata";
import { ArrowRight, BadgeCheck, Calculator, Network, ShieldCheck, Users } from "lucide-react";
import { getSession } from "@/lib/session";
import { SectionHeading } from "@/components/ui/Bits";
import { ButtonLink } from "@/components/ui/Button";

export const metadata = buildMetadata({
  title: "Network business: join Sky's network or build your own",
  description: "Join Sky's network, or build and run your own network-marketing business with a plan you design yourself, from 26 ready templates with worked examples.",
  path: "/mlm", kicker: "Network",
});

const STEPS = [
  ["Pick a plan style", "26 ready templates — binary, unilevel, matrix, stair-step, hybrid and more, each with a worked example."],
  ["Tune it", "Ratios, levels, caps, flush or carry-forward, who qualifies, spill income — in plain words."],
  ["Add your own bonus", "Custom extras: your trigger, your percentage or amount, your condition."],
  ["Simulate", "Drag sample members into a tree and watch every payout live before you spend a rupee."],
  ["Get your bill", "Priced by what the plan uses — roughly ₹9,000–15,000 for a normal plan, ₹20,000–25,000 for a powerful one."],
  ["Go live", "Members join on your own page, orders land in your panel, suppliers and repurchase products are ready."],
];

const NOTES = [
  { Icon: Calculator, title: "One program at a time", body: "A person can be in one program at a time. Switching keeps your old data for 15 days." },
  { Icon: BadgeCheck, title: "Needs Summit or higher", body: "Not on Summit yet? Upgrade from Plan & billing, or ask us to call you." },
  {
    Icon: ShieldCheck,
    title: "Built on real product sales",
    body: "Income should come from genuine product sales and repurchase, not joining fees alone. You are responsible for following the rules in your state — talk to an expert first.",
  },
];

export default async function MlmLanding() {
  const s = await getSession();
  // One destination per visitor, because a person can be in one program at a time.
  const build = !s
    ? { href: "/signup?as=entrepreneur", label: "Create a business account to start" }
    : s.role === "entrepreneur"
      ? { href: "/engine/mlm", label: "Open the NICI engine" }
      : s.role === "admin"
        ? { href: "/admin/mlm-programs", label: "Open MLM programmes" }
        : { href: "/programs", label: "Switch to a business account to start" };

  return (
    <div className="wrap space-y-14 py-10">
      <section className="relative overflow-hidden rounded-3xl bg-night p-8 text-white sm:p-12">
        <div className="absolute -right-24 -top-24 size-80 rounded-full bg-brand/40 blur-[100px]" />
        <div className="relative max-w-2xl">
          <p className="eyebrow text-glow">MLM &amp; network business</p>
          <h1 className="mt-3 font-display text-4xl font-extrabold tracking-tight sm:text-5xl">
            Build a network that grows <span className="font-serif font-normal italic text-gradient">upward.</span>
          </h1>
          <p className="mt-4 text-[16px] leading-relaxed text-white/70">
            Join Sky&apos;s own network and earn from product sales — or design your own plan and run your own network-marketing business on Sky.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <ButtonLink href={build.href} arrow>
              {build.label}
            </ButtonLink>
            <ButtonLink href="/signup?as=network" variant="glass">
              Join Sky&apos;s network
            </ButtonLink>
          </div>
        </div>
      </section>

      <section className="grid gap-5 md:grid-cols-2">
        <div className="rounded-3xl border border-line bg-white p-6">
          <Users className="size-7 text-brand" />
          <h2 className="mt-3 font-display text-2xl font-bold">Join Sky&apos;s network</h2>
          <p className="mt-2 text-[14px] text-muted">
            For people who want to buy and refer. You need a sponsor&apos;s referral ID. Earn through 1:1 left–right matching on special MLM products, plus optional direct bonuses.
          </p>
          <Link href="/signup?as=network" className="mt-4 inline-flex items-center gap-1.5 text-[14px] font-semibold text-brand">
            Join with a referral ID <ArrowRight className="size-4" />
          </Link>
        </div>
        <div className="rounded-3xl border border-brand/30 bg-gradient-to-b from-brand-50 to-white p-6">
          <Network className="size-7 text-brand" />
          <h2 className="mt-3 font-display text-2xl font-bold">Run your own network with NICI</h2>
          <p className="mt-2 text-[14px] text-muted">
            For brands. Needs the <strong>Summit plan or higher</strong>. Design the plan, get the bill, go live — your members, orders, suppliers and payouts all in your own panel.
          </p>
          <Link href={build.href} className="mt-4 inline-flex items-center gap-1.5 text-[14px] font-semibold text-brand">
            {build.label} <ArrowRight className="size-4" />
          </Link>
        </div>
      </section>

      <section>
        <SectionHeading eyebrow="The builder" title="Six steps from idea to" accent="live plan." />
        <ol className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {STEPS.map(([t, d], i) => (
            <li key={t} className="rounded-2xl border border-line bg-white p-5">
              <span className="font-mono text-[11px] uppercase tracking-widest text-brand">Step 0{i + 1}</span>
              <p className="mt-1 font-display text-lg font-bold">{t}</p>
              <p className="mt-1 text-[13.5px] text-muted">{d}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="grid gap-5 md:grid-cols-3">
        {NOTES.map(({ Icon, title, body }) => (
          <div key={title} className="rounded-2xl bg-mist p-5">
            <Icon className="size-6 text-ink" />
            <p className="mt-2 font-semibold">{title}</p>
            <p className="mt-1 text-[13.5px] text-muted">{body}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
