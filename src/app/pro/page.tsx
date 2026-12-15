import Link from "next/link";
import { StatTile } from "@/features/partners/components/PartnerShell";
import { currentPro } from "@/features/pros/session";
import { Card, Empty, Heading, Pill, inr, when } from "@/features/pros/components/ui";
import { countOffers, creditsFor } from "@/features/pros/enquiryAdapter";
import { listCases, proDashboardCounts } from "@/features/pros/cases";
import { balanceOf } from "@/features/pros/money";
import { effectivePlan } from "@/features/pros/queries";
import { AcceptingToggle } from "@/features/pros/components/Forms";
import { PRO_STATUS_LABEL, PRO_STATUS_TONE } from "@/features/pros/types";
import { one } from "@/lib/db";

export const metadata = { title: "Home" };

export default async function ProHome() {
  const { pro, type } = await currentPro("/pro");
  const [counts, offers, credits, money, plan, cases, kyc] = await Promise.all([
    proDashboardCounts(pro.id), countOffers(pro.id), creditsFor(pro.id), balanceOf(pro.id), effectivePlan(pro), listCases(pro.id, "open"),
    one<{ n: number }>("SELECT COUNT(*) AS n FROM sky_pro_kyc WHERE pro_id = ?", [pro.id]),
  ]);
  const todo = [
    { label: "Add your registration number", done: Boolean(pro.registration_no), href: "/pro/profile" },
    { label: "Upload a licence or ID paper", done: (kyc?.n ?? 0) > 0, href: "/pro/profile#verify" },
    { label: "Write a line about your work", done: Boolean(pro.bio), href: "/pro/profile" },
    { label: "Add a service with a price band", done: Boolean(await one("SELECT id FROM sky_pro_services WHERE pro_id = ? LIMIT 1", [pro.id])), href: "/pro/profile#services" },
  ];
  return (
    <div className="space-y-5">
      <Heading
        title={`Welcome, ${pro.name.split(" ")[0]}`}
        sub={`${type?.label ?? "Professional"} · ${pro.city ?? "your city"} · partner ID ${pro.public_code}`}
        right={<div className="flex items-center gap-2"><Pill tone={PRO_STATUS_TONE[pro.status]}>{PRO_STATUS_LABEL[pro.status]}</Pill>{pro.status === "verified" && <AcceptingToggle accepting={pro.accepting === 1} />}</div>}
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="New enquiries" value={String(offers)} hint="waiting for you" tone="brand" />
        <StatTile label="Open cases" value={String(counts.open)} hint={`${counts.won} won so far`} />
        <StatTile label="Credits left" value={String(credits.left)} hint={`${plan?.label ?? "Free"} plan · resets monthly`} />
        <StatTile label="Ready to withdraw" value={inr(money.available)} hint={money.pending ? `${inr(money.pending)} being paid` : "after Sky's cut"} tone="dark" />
      </div>
      {pro.status === "pending" && (
        <Card title="Get verified faster">
          <ul className="space-y-2">{todo.map((t) => (
            <li key={t.label} className="flex items-center gap-3"><span className={`grid size-5 place-items-center rounded-full text-[11px] font-bold ${t.done ? "bg-ok text-white" : "border border-line"}`}>{t.done ? "✓" : ""}</span>
              <Link href={t.href} className={`text-[14px] ${t.done ? "text-faint line-through" : "font-semibold text-ink hover:text-brand"}`}>{t.label}</Link></li>
          ))}</ul>
        </Card>
      )}
      <Card title="Your open cases" action={<Link href="/pro/cases" className="text-[13px] font-semibold text-brand">All cases</Link>}>
        {cases.length === 0 ? (
          <Empty title="No open cases yet" body={pro.status === "verified" ? "Pick an enquiry and your first case starts here, with a checklist ready." : "Once you're verified, the enquiries that match you appear here."} href={pro.status === "verified" ? "/pro/leads" : "/pro/profile"} cta={pro.status === "verified" ? "See enquiries" : "Finish my profile"} />
        ) : (
          <ul className="divide-y divide-line">{cases.slice(0, 5).map((c) => (
            <li key={c.id}><Link href={`/pro/cases/${c.id}`} className="flex items-center justify-between gap-3 py-3 hover:text-brand">
              <span className="min-w-0"><span className="block truncate text-[14.5px] font-semibold">{c.title}</span><span className="block text-[12.5px] text-faint">{c.city ?? "—"} · started {when(c.created_at)}{c.due_at ? ` · due ${when(c.due_at)}` : ""}</span></span>
              <Pill tone="brand">{c.stage.replace(/_/g, " ")}</Pill></Link></li>
          ))}</ul>
        )}
      </Card>
      <p className="text-[12.5px] text-faint">Clients are shown to you by first name only. Contact opens in the recorded chat after you pick an enquiry — never by phone or e-mail.</p>
    </div>
  );
}
