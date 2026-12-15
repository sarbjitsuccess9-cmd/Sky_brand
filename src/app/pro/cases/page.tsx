import Link from "next/link";
import { currentPro } from "@/features/pros/session";
import { Card, Empty, Heading, Pill, inr, when } from "@/features/pros/components/ui";
import { listCases } from "@/features/pros/cases";
import { getType, stagesOf } from "@/features/pros/queries";
import { cn } from "@/lib/utils";

export const metadata = { title: "My cases" };

const TABS = [{ k: "open", l: "Open" }, { k: "done", l: "Finished" }, { k: "released", l: "Handed back" }];

export default async function ProCases({ searchParams }: { searchParams: Promise<{ s?: string }> }) {
  const { pro, type } = await currentPro("/pro/cases");
  const sp = await searchParams;
  const tab = TABS.some((t) => t.k === sp.s) ? sp.s! : "open";
  const cases = await listCases(pro.id, tab);
  const stages = stagesOf(type ?? (await getType(pro.type_key)));
  const label = new Map(stages.map((s) => [s.key, s.label]));
  return (
    <div className="space-y-4">
      <Heading title="My cases" sub="Every enquiry you've picked becomes a case with its own checklist, chat, quotes and files." />
      <div className="flex gap-1.5">{TABS.map((t) => <Link key={t.k} href={`/pro/cases?s=${t.k}`} className={cn("rounded-full px-3.5 py-1.5 text-[13px] font-semibold", tab === t.k ? "bg-ink text-white" : "bg-white text-muted ring-1 ring-line")}>{t.l}</Link>)}</div>
      {cases.length === 0 ? <Empty title="Nothing here yet" body="Pick an enquiry and it becomes a case." href="/pro/leads" cta="See enquiries" /> : (
        <>
          {tab === "open" && (
            <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
              {stages.map((st) => {
                const col = cases.filter((c) => c.stage === st.key);
                return (
                  <div key={st.key} className="w-64 shrink-0 rounded-2xl bg-mist/70 p-2.5">
                    <p className="mb-2 flex items-center justify-between px-1.5 text-[12px] font-bold uppercase tracking-wide text-muted">{st.label}<span className="rounded-full bg-white px-1.5 text-[11px]">{col.length}</span></p>
                    <div className="space-y-2">{col.map((c) => (
                      <Link key={c.id} href={`/pro/cases/${c.id}`} className="block rounded-xl border border-line bg-white p-3 hover:border-brand">
                        <span className="block truncate text-[13.5px] font-semibold">{c.first_name}</span>
                        <span className="block truncate text-[12.5px] text-muted">{c.category_label ?? c.category ?? "Enquiry"}</span>
                        <span className="mt-1 block text-[11.5px] text-faint">{c.city ?? "—"}{c.due_at ? ` · due ${when(c.due_at)}` : ""}</span>
                      </Link>))}</div>
                  </div>
                );
              })}
            </div>
          )}
          <Card title={tab === "open" ? "List view" : undefined} className={tab === "open" ? "hidden sm:block" : ""}>
            <ul className="divide-y divide-line">{cases.map((c) => (
              <li key={c.id}><Link href={`/pro/cases/${c.id}`} className="flex items-center justify-between gap-3 py-3 hover:text-brand">
                <span className="min-w-0"><span className="block truncate text-[14.5px] font-semibold">{c.title}</span><span className="block text-[12.5px] text-faint">{c.code} · {c.city ?? "—"} · {when(c.created_at)}{c.fee_amount ? ` · fee ${inr(c.fee_amount)}` : ""}</span></span>
                <Pill tone={c.status === "won" ? "ok" : c.status === "open" ? "brand" : "muted"}>{c.status === "open" ? label.get(c.stage) ?? c.stage : c.status}</Pill></Link></li>
            ))}</ul>
          </Card>
        </>
      )}
    </div>
  );
}
