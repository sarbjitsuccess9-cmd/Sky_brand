import { currentPro } from "@/features/pros/session";
import { Card, Heading, Pill, when } from "@/features/pros/components/ui";
import { AvailabilityForm, KycForm, ProfileForm, RemoveService, ServiceForm } from "@/features/pros/components/Forms";
import { listTypes } from "@/features/pros/queries";
import { query } from "@/lib/db";
import Link from "next/link";

export const metadata = { title: "Profile & verification" };

export default async function ProProfile() {
  const { pro } = await currentPro("/pro/profile");
  const [types, cats, services, kyc, avail] = await Promise.all([
    listTypes(),
    query<{ cat_key: string; label: string; partner_types: string }>("SELECT cat_key, label, partner_types FROM sky_enquiry_categories WHERE is_active = 1 ORDER BY sort_order"),
    query<{ id: number; title: string; price_from: number; price_to: number; description: string | null }>("SELECT id, title, price_from, price_to, description FROM sky_pro_services WHERE pro_id = ? ORDER BY id", [pro.id]),
    query<{ id: number; kind: string; label: string | null; number_last4: string | null; original_name: string | null; status: string; note: string | null; created_at: string }>("SELECT id, kind, label, number_last4, original_name, status, note, created_at FROM sky_pro_kyc WHERE pro_id = ? ORDER BY id DESC", [pro.id]),
    query<{ weekday: number; is_on: number; start_time: string; end_time: string }>("SELECT weekday, is_on, start_time, end_time FROM sky_pro_availability WHERE pro_id = ?", [pro.id]),
  ]);
  const mine = cats.filter((c) => !c.partner_types || c.partner_types.split(",").includes(pro.type_key));
  return (
    <div className="space-y-5">
      <Heading title="Profile & verification" sub="This is your card on Sky. Clients see your name, firm, city, price bands and rating — never your phone or e-mail."
        right={pro.status === "verified" ? <Link href={`/pros/${pro.public_code}`} className="inline-flex h-9 items-center rounded-full border border-line bg-white px-4 text-[13px] font-semibold hover:border-ink">View my public card</Link> : undefined} />
      <Card title="About you"><ProfileForm pro={pro} types={types} cats={mine} canChangeType={pro.status === "pending"} /></Card>
      <div id="verify"><Card title="Verification papers">
        <p className="mb-3 text-[14px] text-muted">Send your licence or membership certificate and an ID. Sky staff review them; files are private and numbers are stored encrypted.</p>
        {kyc.length > 0 && <ul className="mb-4 divide-y divide-line">{kyc.map((k) => (
          <li key={k.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[14px]"><span className="min-w-0"><span className="block truncate font-semibold capitalize">{k.kind.replace(/_/g, " ")}{k.number_last4 ? ` · ••••${k.number_last4}` : ""}</span><span className="text-[12.5px] text-faint">{k.original_name ?? "number only"} · {when(k.created_at)}{k.note ? ` · ${k.note}` : ""}</span></span>
            <Pill tone={k.status === "approved" ? "ok" : k.status === "rejected" ? "sale" : "warn"}>{k.status}</Pill></li>))}</ul>}
        <KycForm />
      </Card></div>
      <div id="services"><Card title="Services & price bands">
        {services.length > 0 && <ul className="mb-4 divide-y divide-line">{services.map((s) => (
          <li key={s.id} className="flex items-center justify-between gap-3 py-2.5 text-[14px]"><span className="min-w-0"><span className="block truncate font-semibold">{s.title}</span><span className="text-[12.5px] text-faint">₹{s.price_from.toLocaleString("en-IN")} – ₹{s.price_to.toLocaleString("en-IN")}</span></span><RemoveService id={s.id} /></li>))}</ul>}
        <ServiceForm cats={mine} />
      </Card></div>
      <Card title="Working hours"><AvailabilityForm rows={avail} /></Card>
    </div>
  );
}
