import { CheckCircle2, Clock, FileCheck2, FileText, XCircle } from "lucide-react";
import { getEngine } from "@/features/engine/shared/context";
import { PageHeader, Panel } from "@/features/engine/shared/ui";
import { listFilings, listRegTypes } from "@/features/engine/documents/queries";
import { ApplyButton, KycForm } from "@/features/engine/documents/DocumentsUI";
import { getBrandProfile } from "@/features/engine/brand/queries";
import { Badge, EmptyState } from "@/components/ui/Bits";
import { formatDate, formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata = { title: "Documents" };

const TONE = { pending: "warn", approved: "ok", completed: "ok", rejected: "sale" } as const;
const ICON = { pending: Clock, approved: CheckCircle2, completed: CheckCircle2, rejected: XCircle } as const;

export default async function DocumentsPage() {
  const { me } = await getEngine();
  const [types, filings, p] = await Promise.all([listRegTypes(), listFilings(me.id), getBrandProfile(me.id)]);
  const onFile = new Set(filings.filter((f) => f.status !== "rejected").map((f) => f.registration_type_id));
  const done = filings.filter((f) => f.status === "approved" || f.status === "completed").length;
  const aadhaar = p?.aadhaar_number ? `XXXX XXXX ${p.aadhaar_number.slice(-4)}` : "";

  return (
    <>
      <PageHeader
        eyebrow="Run · Documents"
        title="Registrations & documents"
        description="GST, Udyam, trademark, IEC and more — filed with a Sky advisor, tracked here until the certificate lands."
        actions={<Badge tone={done ? "ok" : "warn"}><FileCheck2 className="size-3.5" /> {done} approved · {filings.filter((f) => f.status === "pending").length} in review</Badge>}
      />

      <div className="grid gap-5 xl:grid-cols-[1fr_1.1fr] [&>*]:min-w-0">
        <Panel title="Your filings" description="Most filings complete in 3–10 working days." bodyClass="p-0">
          {filings.length === 0 ? (
            <div className="p-5">
              <EmptyState icon={<FileText className="size-5" />} title="Nothing filed yet" body="Start with GST if you sell online across states — it takes about three days." />
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {filings.map((f) => {
                const Icon = ICON[f.status];
                const steps = [
                  { label: "Submitted", at: f.submitted_at, done: true },
                  { label: "In review", at: null, done: f.status !== "pending" || true },
                  { label: f.status === "rejected" ? "Rejected" : "Approved", at: f.approved_at, done: f.status !== "pending" },
                ];
                return (
                  <li key={f.id} className="p-5">
                    <div className="flex items-start gap-3">
                      <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", f.status === "pending" ? "bg-warn/10 text-warn" : f.status === "rejected" ? "bg-sale/10 text-sale" : "bg-ok/10 text-ok")}>
                        <Icon className="size-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold">{f.type_name}</p>
                          <Badge tone={TONE[f.status]}>{f.status}</Badge>
                        </div>
                        {f.registration_number && <p className="mt-0.5 font-mono text-[12px] text-muted">{f.registration_number}</p>}
                        {f.notes && <p className="mt-1 text-[13px] text-ink/80">{f.notes}</p>}
                        <ol className="mt-3 flex items-center gap-1.5 text-[11px]">
                          {steps.map((s, i) => (
                            <li key={s.label} className="flex items-center gap-1.5">
                              <span className={cn("rounded-full px-2 py-0.5 font-semibold", s.done && (i < 2 || f.status !== "pending") ? (f.status === "rejected" && i === 2 ? "bg-sale/10 text-sale" : "bg-ok/10 text-ok") : "bg-mist text-faint")}>
                                {s.label}
                                {s.at ? ` · ${formatDate(s.at, { day: "numeric", month: "short" })}` : ""}
                              </span>
                              {i < steps.length - 1 && <span className="h-px w-3 bg-line" />}
                            </li>
                          ))}
                        </ol>
                        {f.document_path && (
                          <a href={f.document_path} target="_blank" rel="noreferrer" className="mt-2 inline-block text-[12px] font-semibold text-brand">
                            View uploaded document →
                          </a>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        <Panel title="File something new" description="Pick what you need — an advisor completes it with you." bodyClass="p-0">
          <ul className="divide-y divide-line">
            {types.map((t) => (
              <li key={t.id} className="flex items-start gap-3 p-4 transition hover:bg-mist/50">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 font-mono text-[10px] font-bold text-brand">{t.code.slice(0, 5)}</span>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-[14px] font-semibold">
                    {t.name} {t.is_mandatory ? <Badge tone="warn">Often required</Badge> : null}
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-[12.5px] text-muted">{t.description}</p>
                  <p className="mt-1 text-[12px] font-semibold">{t.price ? `${formatINR(t.price)} service fee` : "Free with Sky"}</p>
                </div>
                <ApplyButton type={t} disabled={onFile.has(t.id)} />
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <Panel title="Business IDs (KYC)" description="Needed for invoices, payouts and marketplace onboarding." className="mt-5">
        <KycForm gstin={p?.gstin ?? ""} pan={p?.pan_number ?? ""} aadhaarMasked={aadhaar} hasDocs={{ gst: Boolean(p?.gst_certificate_image), pan: Boolean(p?.pan_image), aadhaar: Boolean(p?.aadhaar_image) }} />
      </Panel>
    </>
  );
}
