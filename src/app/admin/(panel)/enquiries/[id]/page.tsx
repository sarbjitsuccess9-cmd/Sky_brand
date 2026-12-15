import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Eye, EyeOff, ShieldCheck } from "lucide-react";
import { can, requirePermission } from "@/features/admin/access";
import { PageHeader, Panel } from "@/features/admin/components/AdminUI";
import { Badge } from "@/components/ui/Bits";
import { budgetLabel, urgencyLabel } from "@/features/enquiries/anonymise";
import { eligiblePartners } from "@/features/enquiries/core";
import { enquiryDetail, getEnquiry, listPartners } from "@/features/enquiries/queries";
import { AssignForm, CloseForm, OfferForm, PartnerAction } from "@/features/enquiries/components/AdminForms";
import { formatDate } from "@/lib/format";

export const metadata = { title: "Enquiry" };
const fmt = (v: string | null) => (v ? formatDate(v, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "—");

export default async function EnquiryPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("leads", "view");
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const e = await getEnquiry(id);
  if (!e) notFound();
  const [{ offers, picks, events }, partners, canEdit] = await Promise.all([enquiryDetail(id), listPartners(), can("leads", "edit")]);
  const eligible = e.status === "open" ? await eligiblePartners(e, offers.map((o) => ({ role: o.partner_role, id: o.partner_id }))) : [];
  const opts = partners.filter((p) => p.is_active && p.partner_role === e.partner_role).map((p) => ({ value: `${p.partner_role}:${p.partner_id}`, label: `${p.display_name} (${p.partner_type || p.partner_role})` }));
  const activePicks = picks.filter((k) => k.state === "active");
  return (
    <div>
      <Link href="/admin/enquiries" className="mb-3 inline-flex items-center gap-1 text-[13px] font-medium text-muted hover:text-ink"><ArrowLeft className="size-3.5" /> All enquiries</Link>
      <PageHeader title={`${e.code} · ${e.cat_label ?? e.category}`} description={`Posted ${fmt(e.created_at)} from ${e.source_key}${e.source_ref ? ` (${e.source_ref})` : ""}`} actions={<Badge tone={e.status === "open" ? "warn" : e.status === "assigned" ? "ok" : "muted"} className="capitalize">{e.status}</Badge>} />
      <div className="grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        <Panel title="What partners see" action={<span className="inline-flex items-center gap-1 text-[12px] text-ok"><Eye className="size-3.5" /> anonymised</span>}>
          <dl className="grid grid-cols-[7rem_1fr] gap-y-1.5 text-[13.5px]">
            <dt className="text-muted">Name</dt><dd className="font-medium">{e.first_name}</dd>
            <dt className="text-muted">Need</dt><dd className="whitespace-pre-wrap break-words">{e.need_text}</dd>
            <dt className="text-muted">Where</dt><dd>{[e.city, e.state].filter(Boolean).join(", ") || "—"}</dd>
            <dt className="text-muted">Budget</dt><dd>{budgetLabel(e.budget_band) ?? "—"}</dd>
            <dt className="text-muted">How soon</dt><dd>{urgencyLabel(e.urgency) ?? "—"}</dd>
          </dl>
        </Panel>
        <Panel title="Private — Sky staff only" action={<span className="inline-flex items-center gap-1 text-[12px] text-muted"><EyeOff className="size-3.5" /> never shown to partners</span>}>
          <dl className="grid grid-cols-[7rem_1fr] gap-y-1.5 text-[13.5px]">
            <dt className="text-muted">Full name</dt><dd>{e.full_name ?? "—"}</dd>
            <dt className="text-muted">Phone</dt><dd>{e.phone ?? "—"}</dd>
            <dt className="text-muted">E-mail</dt><dd className="break-all">{e.email ?? "—"}</dd>
            <dt className="text-muted">Account</dt><dd>{e.owner_role && e.owner_id ? <Link className="font-semibold text-brand" href={`/admin/users/${e.owner_role}/${e.owner_id}`}>{e.owner_role} #{e.owner_id}</Link> : "Guest"}</dd>
            <dt className="text-muted">CRM lead</dt><dd>{e.lead_id ? <Link className="font-semibold text-brand" href={`/admin/leads/${e.lead_id}`}>Lead #{e.lead_id}</Link> : "—"}</dd>
            <dt className="text-muted">Chat</dt><dd>{e.thread_id ? `Recorded chat #${e.thread_id} (see Message audit)` : activePicks.length ? "Opens once the requester has an account" : "Opens when a partner picks it"}</dd>
            <dt className="text-muted">Expires</dt><dd>{fmt(e.expires_at)}{e.close_reason ? ` · ${e.close_reason}` : ""}</dd>
          </dl>
        </Panel>

        <Panel title={`Offers (${offers.length})`} bodyClass="p-0">
          {offers.length === 0 ? <p className="p-4 text-[13px] text-muted">Not offered to anyone yet.</p> : (
            <ul className="divide-y divide-line">
              {offers.map((o) => (
                <li key={`${o.partner_role}${o.partner_id}`} className="flex flex-wrap items-center gap-2 px-4 py-2.5 text-[13px]">
                  <div className="min-w-0 flex-1"><p className="font-medium">{o.name ?? `${o.partner_role}:${o.partner_id}`}</p><p className="text-[11.5px] text-muted">{o.reason ?? ""} · offered {fmt(o.offered_at)}{o.viewed_at ? ` · seen ${fmt(o.viewed_at)}` : ""}</p></div>
                  <Badge tone={o.state === "picked" ? "ok" : o.state === "offered" || o.state === "viewed" ? "brand" : "muted"} className="capitalize">{o.state}</Badge>
                  {canEdit && (o.state === "offered" || o.state === "viewed") && <PartnerAction id={e.id} partner={`${o.partner_role}:${o.partner_id}`} kind="withdraw" />}
                </li>
              ))}
            </ul>
          )}
          {canEdit && e.status === "open" && (
            <div className="space-y-3 border-t border-line p-4">
              <OfferForm id={e.id} partners={opts} />
              <AssignForm id={e.id} partners={opts} />
            </div>
          )}
        </Panel>
        <div className="space-y-4">
          <Panel title="Picks" bodyClass="p-0">
            {picks.length === 0 ? <p className="p-4 text-[13px] text-muted">Nobody has picked it yet. It is assigned the moment a partner does.</p> : (
              <ul className="divide-y divide-line">
                {picks.map((k) => (
                  <li key={`${k.partner_role}${k.partner_id}`} className="flex flex-wrap items-center gap-2 px-4 py-2.5 text-[13px]">
                    <div className="min-w-0 flex-1"><p className="font-medium">{k.name ?? `${k.partner_role}:${k.partner_id}`}</p><p className="text-[11.5px] text-muted">picked {fmt(k.picked_at)} · {k.credits} credit(s){k.released_at ? ` · released ${fmt(k.released_at)}${k.refunded ? " (refunded)" : ""}${k.release_reason ? ` — ${k.release_reason}` : ""}` : ""}</p></div>
                    <Badge tone={k.state === "active" ? "ok" : "muted"} className="capitalize">{k.state}</Badge>
                    {canEdit && k.state === "active" && <PartnerAction id={e.id} partner={`${k.partner_role}:${k.partner_id}`} kind="release" />}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          {e.status === "open" && (
            <Panel title="Who would be offered next" action={<ShieldCheck className="size-4 text-ok" />}>
              {eligible.length === 0 ? <p className="text-[13px] text-muted">No eligible partner right now — check categories, cities, ratings and credits under Partners.</p> : (
                <ul className="space-y-1.5 text-[13px]">{eligible.slice(0, 8).map((c) => <li key={`${c.partner.role}${c.partner.id}`} className="flex justify-between gap-3"><span><b>{c.name}</b> <span className="text-muted">· {c.reason}</span></span><span className="tabular-nums text-muted">{c.score}</span></li>)}</ul>
              )}
            </Panel>
          )}
          {canEdit && <Panel title="Close or reopen"><CloseForm id={e.id} status={e.status} /></Panel>}
        </div>
        <Panel title="History" className="lg:col-span-2" bodyClass="p-0">
          <ol className="divide-y divide-line">
            {events.map((v, i) => <li key={i} className="flex gap-3 px-4 py-2 text-[13px]"><span className="w-20 shrink-0 text-[11px] font-semibold uppercase tracking-wider text-faint">{v.kind}</span><span className="min-w-0 flex-1 break-words">{v.detail ?? ""}{v.actor_role ? <span className="text-muted"> · {v.actor_role}:{v.actor_id}</span> : null}</span><span className="shrink-0 text-[11.5px] text-faint">{fmt(v.created_at)}</span></li>)}
          </ol>
        </Panel>
      </div>
    </div>
  );
}
