import { BellRing, CalendarClock, CheckCircle2, Clock, History, ShieldCheck, XCircle } from "lucide-react";
import { getEngine } from "@/features/engine/shared/context";
import { Panel } from "@/features/engine/shared/ui";
import { DocsIllustration, HeroShell, HeroStat, ProgressRing } from "@/features/engine/shared/ui-visual";
import { listFilings, listRegTypes } from "@/features/engine/documents/queries";
import { DocumentsBoard } from "@/features/engine/documents/DocumentsUI";
import { docStatus, dueDate, metaFor } from "@/features/engine/documents/meta";
import { getBrandProfile } from "@/features/engine/brand/queries";
import { CallbackButton, LiveChatButton } from "@/features/support/components/SupportActions";
import { Reveal } from "@/components/motion/Motion";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { clientCases, clientStartable } from "@/features/docmgmt/queries"; // LD
import { syncRegistrations } from "@/features/docmgmt/core"; // LD
import { CaseCard } from "@/features/docmgmt/components/CaseTracker"; // LD
import { StartCase } from "@/features/docmgmt/components/ClientForms"; // LD

export const metadata = { title: "Documents" };

const ESSENTIAL = ["GST", "UDYAM", "TM"];

export default async function DocumentsPage() {
  const { me } = await getEngine();
  await syncRegistrations().catch(() => 0); // LD
  const [types, filings, p, cases, startable] = await Promise.all([listRegTypes(), listFilings(me.id), getBrandProfile(me.id), clientCases("entrepreneur", me.id), clientStartable(me.id)]); // LD
  const aadhaar = p?.aadhaar_number ? `XXXX XXXX ${p.aadhaar_number.slice(-4)}` : "";
  const kyc = {
    gstin: p?.gstin ?? "",
    pan: p?.pan_number ?? "",
    aadhaarMasked: aadhaar,
    hasDocs: { gst: Boolean(p?.gst_certificate_image), pan: Boolean(p?.pan_image), aadhaar: Boolean(p?.aadhaar_image) },
  };

  const statuses = types.map((t) => ({ t, ...docStatus(t.code, filings) }));
  const done = statuses.filter((s) => s.status === "verified" || s.status === "expiring").length;
  const inReview = statuses.filter((s) => s.status === "review").length;
  const essentialsDone =
    ESSENTIAL.filter((c) => ["verified", "expiring"].includes(docStatus(c, filings).status)).length +
    (kyc.pan && kyc.hasDocs.pan ? 1 : 0) +
    (kyc.aadhaarMasked && kyc.hasDocs.aadhaar ? 1 : 0);
  const essentialsTotal = ESSENTIAL.length + 2;
  const pct = Math.round((essentialsDone / essentialsTotal) * 100);

  const reminders = statuses
    .filter((s) => s.filing && (s.status === "verified" || s.status === "expiring"))
    .map((s) => ({ s, due: dueDate(s.t.code, s.filing!) }))
    .filter((r) => r.due)
    .sort((a, b) => a.due!.getTime() - b.due!.getTime());

  const events = filings
    .flatMap((f) => {
      const out: { at: string; tone: "ok" | "warn" | "sale"; title: string; body?: string }[] = [{ at: f.submitted_at, tone: "warn", title: `You submitted ${f.type_name}`, body: f.document_path ? "Document attached" : undefined }];
      if (f.approved_at && (f.status === "approved" || f.status === "completed")) out.push({ at: f.approved_at, tone: "ok", title: `${f.type_name} verified`, body: f.registration_number ? `No. ${f.registration_number}` : undefined });
      if (f.status === "rejected") out.push({ at: f.approved_at ?? f.submitted_at, tone: "sale", title: `${f.type_name} needs a fix`, body: f.notes ?? undefined });
      return out;
    })
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
    .slice(0, 8);

  return (
    <div className="space-y-6">
      <Reveal y={10}>
        <HeroShell glow="bg-ok/30">
          <div className="grid items-center gap-6 lg:grid-cols-[1.3fr_1fr]">
            <div>
              <p className="eyebrow text-glow">Run · Documents</p>
              <h1 className="mt-2 font-display text-[28px] font-extrabold leading-tight tracking-tight sm:text-4xl">
                Papers that open <span className="font-serif font-normal italic text-glow">doors</span>
              </h1>
              <p className="mt-2 max-w-lg text-[14.5px] text-white/70">GST, Udyam, trademark and more. Filed with a Sky advisor and tracked here until the certificate lands.</p>
              <div className="mt-4 flex items-center gap-4">
                <ProgressRing value={pct} size={92} stroke={9} from="#6ee7b7" to="#22d3ee" track="rgba(255,255,255,.15)">
                  <div>
                    <p className="font-display text-xl font-extrabold leading-none">{essentialsDone}<span className="text-[13px] text-white/50">/{essentialsTotal}</span></p>
                    <p className="mt-0.5 text-[9.5px] font-semibold uppercase tracking-wider text-white/50">essentials</p>
                  </div>
                </ProgressRing>
                <div className="grid grid-cols-2 gap-2">
                  <HeroStat value={done} label="verified" />
                  <HeroStat value={inReview} label="in review" />
                </div>
              </div>
              <div className="mt-5 flex flex-wrap items-center gap-2">
                <CallbackButton topic="documentation" context="Documents & registrations" label="Ask our CA" variant="solid" className="h-12 bg-white px-6 text-ink hover:bg-white/90" />
                <LiveChatButton topic="documentation" context="Documents & registrations" label="Chat now" variant="outline" className="h-12 border-white/25 bg-white/10 text-white hover:border-white" />
              </div>
            </div>
            <DocsIllustration className="hidden h-52 w-full lg:block" />
          </div>
        </HeroShell>
      </Reveal>

      {(cases.length > 0 || startable.length > 0) && ( // LD: step tracker for every filing, checklist uploads, and repeat filings
        <Panel title="Where your filings stand" description="Follow every step, send the papers we need, and download your certificates here.">
          {cases.length > 0 && <div className="grid gap-3 lg:grid-cols-2 [&>*]:min-w-0">{cases.map((c) => <CaseCard key={c.id} c={c} />)}</div>}
          {startable.length > 0 && (
            <div className={cases.length > 0 ? "mt-5 border-t border-line pt-4" : ""}>
              <p className="mb-2 text-[12px] font-semibold uppercase tracking-wider text-faint">Need something filed?</p>
              <div className="flex flex-wrap gap-2">{startable.map((t) => <StartCase key={t.code} code={t.code} name={t.name} />)}</div>
            </div>
          )}
        </Panel>
      )}

      <DocumentsBoard types={types} filings={filings} kyc={kyc} />

      <div className="grid gap-5 xl:grid-cols-2 [&>*]:min-w-0">
        <Panel title="Renewals & reminders" description="We watch the dates so nothing lapses." action={<BellRing className="size-5 text-gold" />}>
          <ul className="space-y-2.5">
            <li className="flex items-center gap-3 rounded-2xl bg-brand-50 p-3.5">
              <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-brand text-white"><CalendarClock className="size-5" /></span>
              <p className="text-[13px]"><b>GST returns</b> are due every month, on the 11th and the 20th. Share your sales sheet with your CA a few days early.</p>
            </li>
            {reminders.map(({ s, due }) => {
              const left = Math.ceil((due!.getTime() - Date.now()) / 86_400_000);
              const soon = left <= 60;
              const m = metaFor(s.t.code);
              return (
                <li key={s.t.id} className={cn("flex items-center gap-3 rounded-2xl p-3.5", soon ? "bg-sale/5 ring-1 ring-sale/20" : "bg-mist")}>
                  <span className="grid size-10 shrink-0 place-items-center rounded-2xl text-[10px] font-black text-white" style={{ background: m.color }}>{s.t.code.slice(0, 4)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px] font-semibold">{s.t.name}</p>
                    <p className="text-[12px] text-muted">Renew by {formatDate(due!.toISOString(), { day: "numeric", month: "short", year: "numeric" })}</p>
                  </div>
                  <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-bold", soon ? "bg-sale text-white" : "bg-white text-muted ring-1 ring-line")}>{left < 0 ? "Overdue" : `${left} days`}</span>
                </li>
              );
            })}
            {reminders.length === 0 && <li className="flex items-center gap-2 px-1 text-[13px] text-muted"><ShieldCheck className="size-4 text-ok" /> Nothing expires soon. Verified licences with an end date will show up here.</li>}
          </ul>
        </Panel>

        <Panel title="Review timeline" description="Every step our team takes on your papers." action={<History className="size-5 text-faint" />}>
          {events.length === 0 ? (
            <p className="text-[13.5px] text-muted">Nothing filed yet. Start with GST if you sell online across states. It takes about three days.</p>
          ) : (
            <ol className="relative space-y-4 border-l-2 border-line pl-6">
              {events.map((e, i) => (
                <li key={i} className="relative">
                  <span className={cn("absolute -left-[33px] grid size-6 place-items-center rounded-full text-white ring-4 ring-white", e.tone === "ok" ? "bg-ok" : e.tone === "sale" ? "bg-sale" : "bg-warn")}>
                    {e.tone === "ok" ? <CheckCircle2 className="size-3.5" /> : e.tone === "sale" ? <XCircle className="size-3.5" /> : <Clock className="size-3.5" />}
                  </span>
                  <p className="text-[13.5px] font-semibold">{e.title}</p>
                  {e.body && <p className="text-[12.5px] text-muted">{e.body}</p>}
                  <p className="text-[11.5px] text-faint">{formatDate(e.at, { day: "numeric", month: "short", year: "numeric" })}</p>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </div>
    </div>
  );
}
