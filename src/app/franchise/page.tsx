import { redirect } from "next/navigation";
import { CalendarClock, Check, Clock, MapPin, Store } from "lucide-react";
import { requireRole } from "@/lib/session";
import { formatDate, formatINR, toNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Badge, Card, Img } from "@/components/ui/Bits";
import { getFranchise } from "@/features/accounts/franchise";
import { Checklist, StatTile } from "@/features/partners/components/PartnerShell";
import { ProfileForm } from "@/features/partners/components/ProfileForm";

const STATUS: Record<string, { tone: "ok" | "warn" | "sale" | "muted"; label: string }> = {
  pending: { tone: "warn", label: "Application under review" },
  approved: { tone: "ok", label: "Approved" },
  rejected: { tone: "sale", label: "Not approved" },
  suspended: { tone: "sale", label: "Suspended" },
};

const list = (v: string | null) => (v ?? "").split(/[,\n|]/).map((x) => x.trim()).filter(Boolean);

export default async function FranchiseHome() {
  const s = await requireRole("franchise", "/franchise");
  const f = await getFranchise(s.uid);
  if (!f) redirect("/login?as=franchise");

  const approved = f.approval_status === "approved";
  const steps = [
    { label: "Applied", done: true, date: f.registration_date },
    { label: "Approved", done: approved, date: null },
    { label: "Agreement signed", done: Boolean(f.franchise_agreement_number), date: f.agreement_valid_from },
    { label: "Outlet live", done: approved && Boolean(f.is_operational) && Boolean(f.franchise_agreement_number), date: null },
  ];
  const current = steps.findIndex((x) => !x.done);
  const daysLeft = f.agreement_valid_until ? Math.ceil((new Date(`${f.agreement_valid_until}T23:59:59`).getTime() - Date.now()) / 86_400_000) : null;
  const status = STATUS[f.approval_status] ?? STATUS.pending!;
  const cities = list(f.territory_cities);
  const states = list(f.territory_states);
  const pins = list(f.territory_pincodes);

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-3xl bg-night p-6 text-white sm:p-8">
        <Img src="/media/hero/hero-city-night.jpg" alt="" className="absolute inset-0 size-full animate-pan opacity-40" />
        <div className="absolute inset-0 bg-gradient-to-r from-night via-night/80 to-transparent" />
        <div className="relative">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={status.tone}>{status.label}</Badge>
            {f.franchisee_code && <Badge tone="glass">Code · {f.franchisee_code}</Badge>}
            {f.franchise_type && <Badge tone="glass">{f.franchise_type.replace(/_/g, " ")}</Badge>}
          </div>
          <h1 className="mt-4 font-display text-3xl font-extrabold tracking-[-0.03em] sm:text-4xl">
            {f.franchise_name} <span className="font-serif font-normal italic text-gradient">is on its way.</span>
          </h1>
          <p className="mt-2 flex items-center gap-1.5 text-[14.5px] text-white/65">
            <MapPin className="size-4" /> {[f.outlet_address, f.outlet_city, f.outlet_state, f.outlet_pincode].filter(Boolean).join(", ") || "Outlet location to be confirmed"}
          </p>
          {f.approval_status === "rejected" && f.rejection_reason && <p className="mt-3 max-w-xl rounded-xl bg-sale/20 px-4 py-2 text-[13.5px]">{f.rejection_reason}</p>}
        </div>

        <ol className="relative mt-8 grid grid-cols-4 gap-2">
          {steps.map((st, i) => (
            <li key={st.label} className="relative">
              <div className={cn("h-1.5 rounded-full", st.done ? "bg-gradient-to-r from-brand to-glow" : i === current ? "bg-white/40" : "bg-white/15")} />
              <p className="mt-2 flex items-center gap-1.5 text-[12px] font-semibold sm:text-[13px]">
                {st.done ? <Check className="size-3.5 text-glow" /> : i === current ? <Clock className="size-3.5 text-white/70" /> : null}
                <span className={st.done ? "text-white" : "text-white/55"}>{st.label}</span>
              </p>
              {st.done && st.date && <p className="text-[11px] text-white/45">{formatDate(st.date)}</p>}
            </li>
          ))}
        </ol>
      </section>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile tone="brand" label="Monthly target" value={f.minimum_monthly_target != null ? formatINR(f.minimum_monthly_target) : "—"} />
        <StatTile label="Royalty" value={f.royalty_percentage != null ? `${toNumber(f.royalty_percentage)}%` : "—"} hint="of monthly sales" />
        <StatTile label="Credit limit" value={f.credit_limit != null ? formatINR(f.credit_limit) : "—"} hint={`Outstanding ${formatINR(f.outstanding_balance ?? 0)}`} />
        <StatTile tone="dark" label="Agreement" value={daysLeft == null ? "Not signed" : daysLeft >= 0 ? `${daysLeft} days` : "Expired"} hint={f.agreement_valid_until ? `Valid until ${formatDate(f.agreement_valid_until)}` : "Signed after approval"} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <div className="space-y-6">
          <Card className="p-5 sm:p-6">
            <h2 className="flex items-center gap-2 font-display text-xl font-bold">
              <MapPin className="size-5 text-brand" /> Your territory
            </h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              {(
                [
                  ["Cities", cities],
                  ["States", states],
                  ["Pincodes", pins],
                ] as const
              ).map(([label, items]) => (
                <div key={label}>
                  <p className="text-[12px] font-bold uppercase tracking-[0.12em] text-muted">{label}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {items.length ? items.slice(0, 12).map((x) => <Badge key={x} tone="light">{x}</Badge>) : <span className="text-[13px] text-faint">Assigned on approval</span>}
                  </div>
                </div>
              ))}
            </div>
          </Card>
          <Card className="p-5 sm:p-6">
            <h2 className="flex items-center gap-2 font-display text-xl font-bold">
              <Store className="size-5 text-brand" /> Outlet
            </h2>
            <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 text-[14px] sm:grid-cols-3">
              {(
                [
                  ["Type", f.outlet_type?.replace(/_/g, " ")],
                  ["Area", f.outlet_area_sqft ? `${f.outlet_area_sqft} sq ft` : null],
                  ["Timings", f.outlet_timings],
                  ["Staff", f.staff_count ? String(f.staff_count) : null],
                  ["Manager", f.manager_name],
                  ["Investment", f.initial_investment != null ? formatINR(f.initial_investment) : null],
                  ["Security deposit", f.security_deposit != null ? formatINR(f.security_deposit) : null],
                  ["Category", f.franchise_category],
                  ["Plan", f.subscription_plan],
                ] as const
              ).map(([k, v]) => (
                <div key={k}>
                  <dt className="text-[12px] text-muted">{k}</dt>
                  <dd className="font-semibold capitalize">{v || "—"}</dd>
                </div>
              ))}
            </dl>
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="p-5 sm:p-6">
            <h2 className="flex items-center gap-2 font-display text-xl font-bold">
              <CalendarClock className="size-5 text-brand" /> Licences & KYC
            </h2>
            <p className="mt-1 text-[13px] text-muted">Your outlet opens once these are in place. Our team helps with every one.</p>
            <div className="mt-4">
              <Checklist
                items={[
                  { label: "PAN", done: Boolean(f.pan_number) },
                  { label: "Aadhaar", done: Boolean(f.aadhaar_number) },
                  { label: "GST registration", done: Boolean(f.gst_number) },
                  { label: "Business licence", done: Boolean(f.business_license_number) },
                  { label: "Shop & establishment licence", done: Boolean(f.shop_establishment_license) },
                  { label: "Trade licence", done: Boolean(f.trade_license_number) },
                  { label: "FSSAI (food outlets)", done: Boolean(f.fssai_license_number), hint: "Only if you sell food" },
                  { label: "Fire safety certificate", done: Boolean(f.fire_safety_certificate) },
                ]}
              />
            </div>
          </Card>
          <Card className="p-5 sm:p-6">
            <h2 className="font-display text-xl font-bold">Your details</h2>
            <p className="mb-4 mt-1 text-[13px] text-muted">
              {f.email} · Applied {formatDate(f.registration_date)}
            </p>
            <ProfileForm
              kind="franchise"
              fields={[
                { name: "mobile", label: "Mobile", value: f.mobile, type: "tel" },
                { name: "alternate_mobile", label: "Alternate mobile", value: f.alternate_mobile, type: "tel" },
                { name: "outlet_timings", label: "Outlet timings", value: f.outlet_timings, placeholder: "10 am – 9 pm" },
                { name: "manager_name", label: "Outlet manager", value: f.manager_name },
                { name: "manager_contact", label: "Manager's mobile", value: f.manager_contact, type: "tel" },
              ]}
            />
          </Card>
        </div>
      </div>
    </div>
  );
}
