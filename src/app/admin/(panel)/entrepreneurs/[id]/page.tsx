import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BadgeCheck, ExternalLink, Mail, MapPin, MessageSquare, Phone, Star } from "lucide-react";
import { getEntrepreneurDetail } from "@/features/admin/queries";
import { Panel, StatCard, Thumb, td, th } from "@/features/admin/components/AdminUI";
import { EntrepreneurActions } from "@/features/admin/components/EntrepreneurActions";
import { Badge } from "@/components/ui/Bits";
import { planDaysLeft } from "@/features/accounts/entrepreneurs";
import { statusLabel, statusTone } from "@/features/orders/status";
import { DOC_TONE } from "@/features/admin/types";
import { formatDate, formatINR, timeAgo } from "@/lib/format";

export const metadata = { title: "Entrepreneur" };

export default async function EntrepreneurDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await getEntrepreneurDetail(Number(id));
  if (!data) notFound();
  const { e, site, products, orders, documents, modules, advisor, stats } = data;
  const days = planDaysLeft(e);
  const trial = Boolean(e.subscription_id?.startsWith("TRIAL"));

  const info: [string, React.ReactNode][] = [
    ["Account ID", e.user_id],
    ["Legal entity", e.business_type?.replace(/_/g, " ") ?? "—"],
    ["Business type", e.business_category?.replace(/_/g, " ") ?? "—"],
    ["Focus", e.business_subcategory ?? "—"],
    ["GSTIN", e.gstin ?? "—"],
    ["PAN", e.pan_number ?? "—"],
    ["Google sign-in", e.google_id ? "Linked" : "Not linked"],
    ["Profile complete", `${e.profile_completion_percentage}%`],
    ["Joined", formatDate(e.registration_date)],
    ["Last sign-in", e.last_login_at ? timeAgo(e.last_login_at) : "Never"],
  ];

  return (
    <div>
      <Link href="/admin/entrepreneurs" className="mb-3 inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-ink">
        <ArrowLeft className="size-4" /> All entrepreneurs
      </Link>

      {/* Header card */}
      <div className="relative mb-4 overflow-hidden rounded-3xl bg-night p-5 text-white sm:p-6">
        {e.banner_image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={e.banner_image} alt="" className="absolute inset-0 size-full object-cover opacity-25" />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-night via-night/85 to-night/40" />
        <div className="relative flex flex-wrap items-center gap-4">
          <Thumb src={e.profile_image} className="size-16 rounded-2xl ring-2 ring-white/15" />
          <div className="min-w-0 flex-1">
            <p className="eyebrow text-glow">{e.business_name ?? "Business not set up yet"}</p>
            <h1 className="mt-1 flex flex-wrap items-center gap-2 font-display text-2xl font-bold tracking-tight sm:text-3xl">
              {e.name}
              {e.is_verified === 1 && <BadgeCheck className="size-6 text-glow" aria-label="Verified" />}
              {e.is_featured === 1 && <Star className="size-5 fill-gold text-gold" aria-label="Featured" />}
            </h1>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-white/70">
              <span className="flex items-center gap-1.5"><Mail className="size-3.5" /> {e.email}</span>
              {e.mobile && <span className="flex items-center gap-1.5"><Phone className="size-3.5" /> {e.mobile}</span>}
              <span className="flex items-center gap-1.5"><MapPin className="size-3.5" /> {[e.business_city, e.business_state, e.business_country].filter(Boolean).join(", ") || "Location not set"}</span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge tone="glass" className="capitalize">
              {e.subscription_plan}
              {trial ? " · free trial" : ""}
            </Badge>
            {days !== null && <Badge tone={days < 0 ? "sale" : days <= 14 ? "gold" : "glass"}>{days < 0 ? `Ended ${Math.abs(days)}d ago` : `${days} days left`}</Badge>}
            {!e.is_active && <Badge tone="sale">Deactivated</Badge>}
          </div>
        </div>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Revenue" value={formatINR(stats.revenue)} />
        <StatCard label="Orders" value={stats.orders} />
        <StatCard label="Products" value={products.length} />
        <StatCard label="Ideas" value={stats.ideas} />
        <StatCard label="Suppliers" value={stats.suppliers} />
        <StatCard label="Messages" value={stats.messages} href={`/admin/messages?u=${e.id}`} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Profile">
              {e.business_description && <p className="mb-3 text-[13px] leading-relaxed text-muted">{e.business_description}</p>}
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-[13px]">
                {info.map(([k, v]) => (
                  <div key={k} className="min-w-0">
                    <dt className="text-[11px] uppercase tracking-wider text-faint">{k}</dt>
                    <dd className="truncate font-medium first-letter:uppercase">{v}</dd>
                  </div>
                ))}
              </dl>
            </Panel>
            <div className="space-y-4">
              <Panel title="Storefront">
                {site ? (
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{site.title}</p>
                      <p className="text-[12px] text-muted">
                        /store/{site.subdomain} · {site.template ?? "Template"} · {site.is_published ? "Published" : "Draft"}
                      </p>
                    </div>
                    <Link href={`/store/${site.subdomain}`} target="_blank" className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-ink px-3 text-[12px] font-semibold text-white">
                      Open <ExternalLink className="size-3.5" />
                    </Link>
                  </div>
                ) : (
                  <p className="text-[13px] text-muted">No storefront yet — they haven't finished the Business Engine wizard.</p>
                )}
              </Panel>
              <Panel title="Business types & platforms">
                {modules.length ? (
                  <div className="flex flex-wrap gap-1.5">
                    {modules.map((m) => (
                      <Badge key={m.id} tone="muted">{m.name}</Badge>
                    ))}
                  </div>
                ) : (
                  <p className="text-[13px] text-muted">None selected.</p>
                )}
              </Panel>
              <Panel title="Advisor">
                {advisor ? (
                  <div className="flex items-center justify-between gap-2 text-[13px]">
                    <div>
                      <p className="font-semibold">{advisor.name}</p>
                      <p className="text-[12px] text-muted">{advisor.specialization}</p>
                    </div>
                    <Link href={`/admin/messages?u=${e.id}`} className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line px-3 text-[12px] font-semibold hover:border-ink">
                      <MessageSquare className="size-3.5" /> Message
                    </Link>
                  </div>
                ) : (
                  <p className="text-[13px] text-muted">No advisor assigned.</p>
                )}
              </Panel>
            </div>
          </div>

          <Panel title={`Products (${products.length})`} bodyClass="p-0">
            {products.length === 0 ? (
              <p className="p-4 text-[13px] text-muted">No products listed yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-[13px]">
                  <thead className="border-b border-line bg-mist/60">
                    <tr>
                      <th className={th}>Product</th>
                      <th className={`${th} text-right`}>Price</th>
                      <th className={`${th} text-right`}>Stock</th>
                      <th className={th}>Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {products.map((p) => (
                      <tr key={p.id}>
                        <td className={td}>
                          <div className="flex items-center gap-3">
                            <Thumb src={p.image_path} />
                            <span className="font-medium">{p.name}</span>
                            {p.is_featured === 1 && <Star className="size-3.5 fill-gold text-gold" />}
                          </div>
                        </td>
                        <td className={`${td} text-right tabular-nums`}>{formatINR(p.price)}</td>
                        <td className={`${td} text-right tabular-nums`}>{p.stock}</td>
                        <td className={td}>{p.status ? <Badge tone="ok">Live</Badge> : <Badge tone="muted">Hidden</Badge>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          <Panel title="Recent orders with their products" bodyClass="p-0">
            {orders.length === 0 ? (
              <p className="p-4 text-[13px] text-muted">No orders yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-[13px]">
                  <thead className="border-b border-line bg-mist/60">
                    <tr>
                      <th className={th}>Order</th>
                      <th className={th}>Customer</th>
                      <th className={`${th} text-right`}>Their share</th>
                      <th className={th}>Status</th>
                      <th className={th}>Placed</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {orders.map((o) => (
                      <tr key={o.id} className="hover:bg-mist/50">
                        <td className={td}>
                          <Link href={`/admin/orders/${o.id}`} className="font-mono font-semibold text-brand">
                            {o.code}
                          </Link>
                        </td>
                        <td className={td}>{o.customer_name ?? "Guest"}</td>
                        <td className={`${td} text-right font-semibold tabular-nums`}>{formatINR(o.total)}</td>
                        <td className={td}>
                          <Badge tone={statusTone(o.status)}>{statusLabel(o.status)}</Badge>
                        </td>
                        <td className={`${td} text-muted`}>{timeAgo(o.date_created)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          <Panel title="Documents & registrations" action={<Link href="/admin/documents" className="text-[12px] font-semibold text-brand">Queue →</Link>} bodyClass="p-0">
            {documents.length === 0 ? (
              <p className="p-4 text-[13px] text-muted">No registrations filed.</p>
            ) : (
              <ul className="divide-y divide-line">
                {documents.map((d) => (
                  <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[13px]">
                    <div className="min-w-0">
                      <p className="font-semibold">{d.name}</p>
                      <p className="text-[12px] text-muted">
                        {d.registration_number ?? "No number yet"} · submitted {formatDate(d.submitted_at)}
                        {d.notes ? ` · ${d.notes}` : ""}
                      </p>
                    </div>
                    <Badge tone={DOC_TONE[d.status] ?? "muted"} className="capitalize">{d.status}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <aside className="space-y-4">
          <Panel title="Account controls">
            <EntrepreneurActions
              id={e.id}
              verified={e.is_verified === 1}
              active={e.is_active === 1}
              featured={e.is_featured === 1}
              plan={e.subscription_plan}
              trial={trial}
              endDate={e.subscription_end_date}
            />
          </Panel>
          <Panel title="Subscription">
            <dl className="space-y-2 text-[13px]">
              <div className="flex justify-between"><dt className="text-muted">Plan</dt><dd className="font-semibold capitalize">{e.subscription_plan}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Type</dt><dd className="font-semibold">{trial ? "Free trial" : "Paid / admin"}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Started</dt><dd className="font-semibold">{formatDate(e.subscription_start_date)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Ends</dt><dd className="font-semibold">{formatDate(e.subscription_end_date)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Reference</dt><dd className="font-mono text-[12px]">{e.subscription_id ?? "—"}</dd></div>
            </dl>
          </Panel>
        </aside>
      </div>
    </div>
  );
}
