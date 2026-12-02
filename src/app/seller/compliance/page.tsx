import { AlertTriangle, BadgeCheck, CalendarClock, FileText, Info, Landmark, ShieldCheck } from "lucide-react";
import { getSeller } from "@/features/seller/identity";
import { Badge, Card, Meter, PageHeader, Table } from "@/features/seller/ui/kit";
import { CA_SERVICES, DOC_TYPES, GST_THRESHOLD, currentGstin, listCaRequests, listDocuments, turnover } from "@/features/seller/compliance/queries";
import { CaRequestForm, DeleteDocument, DeleteTurnover, DocumentUpload, GstinForm, TurnoverForm } from "@/features/seller/compliance/components/ComplianceUI";
import { formatDate, formatINR, timeAgo } from "@/lib/format";

export const metadata = { title: "Compliance · Seller Hub" };

const STATUS_TONE = { uploaded: "info", verified: "success", rejected: "danger", expired: "warning" } as const;
const CA_TONE: Record<string, "primary" | "info" | "warning" | "success" | "secondary"> = {
  requested: "primary",
  assigned: "info",
  in_progress: "warning",
  done: "success",
  cancelled: "secondary",
};

const lakh = (n: number) => `₹${(n / 1_00_000).toLocaleString("en-IN", { maximumFractionDigits: 1 })} lakh`;

export default async function CompliancePage() {
  const seller = await getSeller();
  const [docs, gstin, requests, t] = await Promise.all([listDocuments(seller), currentGstin(seller), listCaRequests(seller), turnover(seller)]);

  const has = (type: string) => docs.some((d) => d.doc_type === type && d.status !== "rejected");
  const recommended = DOC_TYPES.filter((d) => d.recommended);
  const done = recommended.filter((d) => has(d.value) || (d.value === "gstin" && gstin)).length;
  const score = Math.round((done / recommended.length) * 100);
  const soon = docs.filter((d) => d.expires_on && d.status !== "expired" && new Date(d.expires_on).getTime() - Date.now() < 30 * 864e5);
  const expired = docs.filter((d) => d.status === "expired");

  const pct = (t.total / GST_THRESHOLD) * 100;
  const tone = gstin ? "success" : pct >= 100 ? "danger" : pct >= 75 ? "warning" : "primary";
  const maxMonth = Math.max(1, ...t.months.map((m) => m.marketplace + m.offline));
  const today = new Date().toISOString().slice(0, 10);

  return (
    <>
      <PageHeader
        eyebrow="Compliance"
        title="Stay legal, keep growing"
        subtitle="Your certificates, GSTIN, turnover against the GST limit — and a CA on call when you need one."
        actions={
          <a href="#ca" className="ph-btn ph-btn-primary">
            <Landmark className="size-4" /> Hire a CA
          </a>
        }
      />

      {(expired.length > 0 || soon.length > 0) && (
        <div className="ph-card ph-rise mb-5 flex items-start gap-3 p-4" style={{ borderColor: "rgba(var(--phoenix-warning-rgb), .45)", background: "rgba(var(--phoenix-warning-rgb), .08)" }}>
          <CalendarClock className="mt-0.5 size-5 shrink-0" style={{ color: "var(--phoenix-warning)" }} />
          <p className="text-[13.5px]">
            <b className="ph-strong">
              {expired.length ? `${expired.length} document${expired.length > 1 ? "s have" : " has"} expired` : ""}
              {expired.length && soon.length ? " · " : ""}
              {soon.length ? `${soon.length} expiring within 30 days` : ""}
            </b>{" "}
            — renew early so buyers and marketplaces don&apos;t pause your listings.{" "}
            <a href="#ca" className="ph-primary font-bold">
              A CA can renew it for you →
            </a>
          </p>
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        {/* MSME / turnover manager */}
        <Card
          title={<span className="inline-flex items-center gap-2"><Landmark className="ph-primary size-4" /> MSME manager · {t.fy.label}</span>}
          subtitle="Delivered Sky Brand orders + sales you log from elsewhere"
        >
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="ph-muted text-[12px] font-bold uppercase tracking-wider">Turnover this year</p>
              <p className="ph-strong text-[32px] font-extrabold leading-none tabular-nums">{formatINR(t.total)}</p>
              <p className="ph-muted mt-1 text-[12.5px]">
                Sky Brand {formatINR(t.marketplaceTotal)} · Elsewhere {formatINR(t.offlineTotal)}
              </p>
            </div>
            <div className="text-right">
              <p className="ph-muted text-[12px] font-bold uppercase tracking-wider">GST limit</p>
              <p className="ph-strong text-[18px] font-extrabold">{lakh(GST_THRESHOLD)}</p>
            </div>
          </div>
          <div className="mt-4">
            <Meter value={Math.min(t.total, GST_THRESHOLD)} max={GST_THRESHOLD} tone={tone} />
            <div className="ph-faint mt-1 flex justify-between text-[11px] font-bold">
              <span>₹0</span>
              <span>{lakh(GST_THRESHOLD * 0.75)}</span>
              <span>{lakh(GST_THRESHOLD)}</span>
            </div>
          </div>

          <div
            className="mt-4 flex gap-3 rounded-2xl p-3.5 text-[13px]"
            style={{ background: `rgba(var(--phoenix-${tone}-rgb), .09)`, border: `1px solid rgba(var(--phoenix-${tone}-rgb), .28)` }}
          >
            {gstin ? (
              <BadgeCheck className="mt-0.5 size-5 shrink-0" style={{ color: "var(--phoenix-success)" }} />
            ) : pct >= 75 ? (
              <AlertTriangle className="mt-0.5 size-5 shrink-0" style={{ color: `var(--phoenix-${tone})` }} />
            ) : (
              <Info className="mt-0.5 size-5 shrink-0" style={{ color: "var(--phoenix-primary)" }} />
            )}
            <div>
              {gstin ? (
                <p>
                  <b className="ph-strong">You&apos;re GST registered ({gstin}).</b> You can sell beyond {lakh(GST_THRESHOLD)} — just keep filing your GST returns on time.
                </p>
              ) : pct >= 100 ? (
                <p>
                  <b className="ph-strong">You&apos;ve crossed {lakh(GST_THRESHOLD)} this year.</b> Above this turnover GST registration becomes mandatory for most goods sellers, so working on
                  MSME/Udyam alone is no longer enough. Register for GST now to keep selling without penalties.
                </p>
              ) : pct >= 75 ? (
                <p>
                  <b className="ph-strong">You&apos;re at {Math.round(pct)}% of {lakh(GST_THRESHOLD)}.</b> Above this turnover GST registration becomes mandatory for most goods sellers — MSME/Udyam
                  alone won&apos;t be enough. Plan your GST registration now; it takes about a week.
                </p>
              ) : (
                <p>
                  <b className="ph-strong">You can do about {lakh(Math.max(0, GST_THRESHOLD - t.total))} more this year without GST</b> (goods; the limit is ₹20 lakh for services and some
                  states). Udyam/MSME registration is free and helps with loans — but it doesn&apos;t replace GST once you cross the limit.
                </p>
              )}
              {!gstin && (
                <a href="#ca" className="ph-primary mt-1 inline-block font-bold">
                  Get GST registered by a CA →
                </a>
              )}
            </div>
          </div>

          {/* Monthly bars */}
          <div className="mt-5 flex h-28 items-end gap-1.5" role="img" aria-label="Turnover by month">
            {t.months.map((m) => {
              const total = m.marketplace + m.offline;
              return (
                <div key={m.ym} className="group flex flex-1 flex-col items-center gap-1" title={`${m.label}: ${formatINR(total)}`}>
                  <div className="flex w-full flex-1 flex-col justify-end overflow-hidden rounded-md" style={{ background: "var(--phoenix-gray-100)" }}>
                    <div style={{ height: `${(m.offline / maxMonth) * 100}%`, background: "rgba(var(--phoenix-info-rgb), .75)" }} />
                    <div style={{ height: `${(m.marketplace / maxMonth) * 100}%`, background: "var(--phoenix-primary)" }} />
                  </div>
                  <span className="ph-faint text-[10px] font-bold">{m.label}</span>
                </div>
              );
            })}
          </div>
          <div className="mt-2 flex gap-4 text-[11.5px]">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm" style={{ background: "var(--phoenix-primary)" }} /> Sky Brand
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm" style={{ background: "rgba(var(--phoenix-info-rgb), .75)" }} /> Elsewhere
            </span>
          </div>

          <div className="mt-5 border-t pt-4" style={{ borderColor: "var(--phoenix-border-color)" }}>
            <p className="ph-strong mb-2 text-[13.5px] font-extrabold">Sold somewhere else too? Add it so the tracker sees your whole business.</p>
            <TurnoverForm min={t.fy.start} max={today} />
            {t.entries.length > 0 && (
              <ul className="ph-divide mt-3 text-[12.5px]">
                {t.entries.map((e) => (
                  <li key={e.id} className="flex items-center gap-3 py-2">
                    <span className="ph-strong w-24 font-bold tabular-nums">{formatINR(e.amount)}</span>
                    <span className="ph-muted flex-1">
                      {e.channel} · {formatDate(e.entry_date)}
                    </span>
                    <DeleteTurnover id={e.id} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>

        <div className="space-y-5">
          <Card title={<span className="inline-flex items-center gap-2"><ShieldCheck className="ph-primary size-4" /> Compliance score</span>} subtitle="The documents buyers and marketplaces ask for first">
            <div className="flex items-center gap-4">
              <div
                className="grid size-20 shrink-0 place-items-center rounded-full text-[20px] font-extrabold"
                style={{ background: `conic-gradient(var(--phoenix-success) ${score * 3.6}deg, var(--phoenix-gray-100) 0)` }}
              >
                <span className="ph-strong grid size-16 place-items-center rounded-full" style={{ background: "var(--phoenix-card-bg)" }}>
                  {score}%
                </span>
              </div>
              <ul className="space-y-1.5 text-[13px]">
                {recommended.map((d) => {
                  const ok = has(d.value) || (d.value === "gstin" && Boolean(gstin));
                  return (
                    <li key={d.value} className="flex items-center gap-2">
                      <span className="grid size-5 place-items-center rounded-full text-[11px] font-extrabold" style={ok ? { background: "var(--phoenix-success)", color: "#fff" } : { background: "var(--phoenix-gray-200)", color: "var(--phoenix-gray-600)" }}>
                        {ok ? "✓" : ""}
                      </span>
                      <span className={ok ? "ph-strong font-bold" : "ph-muted"}>{d.label}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </Card>
          <Card title="Your GSTIN" subtitle={seller.role === "retailer" ? "Saved on your seller profile and invoices" : "Saved with your documents and invoices"}>
            <GstinForm current={gstin} />
          </Card>
        </div>
      </div>

      <section className="mt-6 grid gap-5 xl:grid-cols-[1fr_1fr]">
        <Card title={<span className="inline-flex items-center gap-2"><FileText className="ph-primary size-4" /> Certificates & documents</span>} subtitle="Upload once — verified within a day, reminders before anything expires">
          <DocumentUpload types={DOC_TYPES} />
        </Card>
        <Card title="On file" subtitle={`${docs.length} document${docs.length === 1 ? "" : "s"}`} bodyClassName="pt-1">
          {docs.length ? (
            <Table>
              <thead>
                <tr>
                  <th>Document</th>
                  <th>Number</th>
                  <th>Valid until</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {docs.map((d) => (
                  <tr key={d.id}>
                    <td className="font-bold">
                      {d.file_path ? (
                        <a href={d.file_path} target="_blank" rel="noreferrer" className="ph-primary hover:underline">
                          {DOC_TYPES.find((x) => x.value === d.doc_type)?.label}
                        </a>
                      ) : (
                        DOC_TYPES.find((x) => x.value === d.doc_type)?.label
                      )}
                    </td>
                    <td className="font-mono text-[12px]">{d.doc_number ?? "—"}</td>
                    <td>{d.expires_on ? formatDate(d.expires_on) : "—"}</td>
                    <td>
                      <Badge tone={STATUS_TONE[d.status]}>{d.status}</Badge>
                    </td>
                    <td>{d.status !== "verified" && <DeleteDocument id={d.id} />}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <p className="ph-muted py-8 text-center text-[13px]">Nothing on file yet. Start with GST, PAN and Udyam.</p>
          )}
        </Card>
      </section>

      <section id="ca" className="mt-6 grid scroll-mt-28 gap-5 xl:grid-cols-[1.4fr_1fr]">
        <Card
          title={<span className="inline-flex items-center gap-2"><Landmark className="ph-primary size-4" /> Hire a CA</span>}
          subtitle="No GST yet? Need a licence? A chartered accountant calls you, collects the papers and files it."
        >
          <CaRequestForm services={CA_SERVICES} phone={seller.mobile} shop={seller.shop} initialService={gstin ? "gst_returns" : "gst_registration"} />
        </Card>
        <Card title="Your requests" subtitle="Track every filing in one place">
          {requests.length ? (
            <ul className="ph-divide">
              {requests.map((r) => (
                <li key={r.id} className="flex items-start gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="ph-strong text-[13.5px] font-extrabold">{CA_SERVICES.find((s) => s.value === r.service)?.label ?? r.service}</p>
                    <p className="ph-muted text-[12px]">
                      {timeAgo(r.created_at)} · {r.contact_phone}
                      {r.assigned_to ? ` · ${r.assigned_to}` : ""}
                    </p>
                  </div>
                  <Badge tone={CA_TONE[r.status] ?? "secondary"}>{r.status.replace("_", " ")}</Badge>
                </li>
              ))}
            </ul>
          ) : (
            <p className="ph-muted py-8 text-center text-[13px]">No requests yet. A CA usually calls within one working day.</p>
          )}
        </Card>
      </section>
    </>
  );
}
