import Link from "next/link";
import { notFound } from "next/navigation";
import { Download, ScanLine } from "lucide-react";
import { Badge } from "@/components/ui/Bits";
import { PageHeader, Panel, Table, td, th } from "@/features/admin/components/AdminUI";
import { formatINR } from "@/lib/format";
import { requireRole } from "@/lib/session";
import { saveWebinarAction } from "@/features/webinars/actions";
import { adminRegistrations, getWebinarById } from "@/features/webinars/queries";
import { agendaText, faqText, speakersText } from "@/features/webinars/schema";
import { WebinarForm } from "@/features/webinars/components/WebinarForm";
import { RegActions, StatusButtons } from "@/features/webinars/components/AdminBits";
import { utcToZonedInput } from "@/features/webinars/time";
import { utc } from "@/features/webinars/types";

export const metadata = { title: "Edit webinar" };
const RT = { registered: "ok", waitlist: "warn", cancelled: "muted" } as const;

export default async function EditWebinarPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole("admin", "/admin/webinars");
  const id = Number((await params).id);
  const w = id ? await getWebinarById(id) : null;
  if (!w) notFound();
  const regs = await adminRegistrations(id);
  const seats = regs.filter((r) => r.status === "registered").reduce((n, r) => n + 1 + r.guests, 0);
  const values = {
    id: w.id, title: w.title, subtitle: w.subtitle ?? "", summary: w.summary ?? "", description: w.description ?? "", kind: w.kind, topic: w.topic, language: w.language, mode: w.mode,
    country_code: w.country_code, state: w.state ?? "", city: w.city ?? "", venue: w.venue ?? "", address: w.address ?? "", map_url: w.map_url ?? "", timezone: w.timezone,
    starts_local: utcToZonedInput(w.starts_at, w.timezone), duration_min: Math.round((utc(w.ends_at).getTime() - utc(w.starts_at).getTime()) / 60000),
    price: Number(w.price), capacity: w.capacity, waitlist_enabled: w.waitlist_enabled ? "1" : "0", join_url: w.join_url ?? "", cover: w.cover ?? "", audience: w.audience ?? "", certificate: w.certificate ? "1" : "0",
    outcomes_text: w.outcomes.join("\n"), agenda_text: agendaText(w.agenda), speakers_text: speakersText(w.speakers), faq_text: faqText(w.faq),
    host_type: w.host_type, host_ref_id: w.host_ref_id ?? 0, host_name: w.host_name, host_title: w.host_title ?? "", host_photo: w.host_photo ?? "",
    replay_url: w.replay_url ?? "", slides_url: w.slides_url ?? "", transcript: w.transcript ?? "", is_featured: w.is_featured ? "1" : "0", is_promoted: w.is_promoted ? "1" : "0", promo_weight: w.promo_weight, status: w.status, review_note: w.review_note ?? "",
  };
  return (
    <div>
      <PageHeader
        eyebrow={`Webinar #${w.id}`}
        title={w.title}
        description={`${seats}${w.capacity ? ` / ${w.capacity}` : ""} seats booked · ${regs.filter((r) => r.status === "waitlist").length} on the waiting list`}
        actions={
          <>
            <Link href="/admin/webinars" className="text-[13px] font-semibold text-brand">← All</Link>
            <Link href={`/admin/webinars/${w.id}/checkin`} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-ink px-4 text-[13px] font-semibold text-white"><ScanLine className="size-4" /> Check-in screen</Link>
            <a href={`/admin/webinars/${w.id}/export`} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-4 text-[13px] font-semibold ring-1 ring-line hover:ring-ink"><Download className="size-4" /> CSV</a>
            <Link href={`/webinars/${w.slug}`} target="_blank" className="inline-flex h-9 items-center rounded-full bg-white px-4 text-[13px] font-semibold ring-1 ring-line hover:ring-ink">View page ↗</Link>
          </>
        }
      />
      <div className="mb-5 flex flex-wrap items-center gap-3"><Badge tone={w.status === "published" ? "ok" : w.status === "pending" ? "warn" : "muted"}>{w.status}</Badge><StatusButtons id={w.id} status={w.status} /></div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div><WebinarForm action={saveWebinarAction} staff values={values} submitLabel="Save changes" /></div>
        <Panel title={`Registrations (${regs.length})`} bodyClass="p-0" className="self-start">
          <Table head={<>{["Name", "Seats", "Status", "Pay", ""].map((h) => <th key={h} className={th}>{h}</th>)}</>}>
            {regs.map((r) => (
              <tr key={r.id}>
                <td className={td}><p className="font-semibold">{r.name}</p><p className="text-[12px] text-muted">{r.email}{r.phone ? ` · ${r.phone}` : ""}</p>{r.rating ? <p className="text-[12px] text-warn">★ {r.rating}{r.feedback ? ` · ${r.feedback}` : ""}</p> : null}</td>
                <td className={`${td} tabular-nums`}>{1 + r.guests}</td>
                <td className={td}><Badge tone={RT[r.status]}>{r.status}</Badge>{r.attended ? <p className="mt-1 text-[11px] text-ok">attended · {r.attend_via === "checkin" ? "checked in" : "joined"}</p> : null}</td>
                <td className={`${td} whitespace-nowrap text-[12px]`}>{r.pay_status === "free" ? "Free" : `${formatINR(r.amount)} · ${r.pay_status}`}</td>
                <td className={td}><RegActions r={r} /></td>
              </tr>
            ))}
            {!regs.length && <tr><td colSpan={5} className="px-3 py-10 text-center text-muted">No registrations yet.</td></tr>}
          </Table>
        </Panel>
      </div>
    </div>
  );
}
