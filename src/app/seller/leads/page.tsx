import Link from "next/link";
import { Inbox, Mail, MapPin, MessageSquareText, Package, Phone, Search, Sparkles, Target } from "lucide-react";
import { getSeller } from "@/features/seller/identity";
import { Badge, Card, EmptyState, PageHeader, Thumb, btnClass } from "@/features/seller/ui/kit";
import { myProductOptions } from "@/features/seller/ads/products";
import { buyerRequestFacets, findBuyerRequests, leadCounts, leadThread, listLeads, LEAD_STATUSES, type LeadRow, type LeadStatus } from "@/features/seller/leads/queries";
import { AddLead, LeadStatusForm, QuoteForm, ReplyBox } from "@/features/seller/leads/components/LeadsUI";
import { formatINR, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata = { title: "Leads · Seller Hub" };

const SOURCE_LABEL: Record<string, string> = {
  marketplace: "Marketplace",
  ad: "Ad",
  storefront: "Storefront",
  lead_finder: "Lead Finder",
  referral: "Referral",
  whatsapp: "WhatsApp",
  manual: "Phone / walk-in",
};
const QUICK_REPLIES = [
  "Thanks for reaching out! Sharing the price list now.",
  "We can deliver in 3–5 days with a GST invoice.",
  "How many units do you need, and by when?",
  "Samples are available before the bulk order.",
];

type SP = Promise<{ tab?: string; lead?: string; status?: string; q?: string; category?: string; city?: string }>;

export default async function LeadsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const seller = await getSeller();
  const tab = sp.tab === "finder" ? "finder" : "inbox";
  const [counts, facets, products] = await Promise.all([leadCounts(seller), buyerRequestFacets(), myProductOptions(seller)]);
  const productOpts = products.map((p) => ({ id: p.id, name: p.name }));

  return (
    <>
      <PageHeader
        eyebrow="Leads"
        title={tab === "finder" ? "Find buyers who are ready to order" : "Every enquiry, one inbox"}
        subtitle={
          tab === "finder"
            ? "Open requirements from retailers, distributors and businesses. Send a quote — it lands in your inbox as a lead."
            : "Leads from the marketplace, your ads, storefront and Lead Finder — grouped by product, with the whole conversation."
        }
        actions={<AddLead products={productOpts} />}
      />

      <nav className="glass mb-5 inline-flex gap-1 rounded-full p-1" aria-label="Leads sections">
        {(
          [
            ["inbox", "Inbox", counts.all, Inbox],
            ["finder", "Lead Finder", facets.open, Target],
          ] as const
        ).map(([key, label, n, Icon]) => (
          <Link
            key={key}
            href={key === "inbox" ? "/seller/leads" : "/seller/leads?tab=finder"}
            className={cn(btnClass(tab === key ? "primary" : "ghost", "sm"), "gap-2")}
            aria-current={tab === key ? "page" : undefined}
          >
            <Icon className="size-4" /> {label}
            <span className="rounded-full bg-black/10 px-1.5 text-[11px] tabular-nums">{n}</span>
          </Link>
        ))}
      </nav>

      {tab === "finder" ? (
        <Finder seller={seller} sp={sp} categories={facets.categories} products={productOpts} />
      ) : (
        <InboxView seller={seller} sp={sp} counts={counts} />
      )}
    </>
  );
}

async function InboxView({
  seller,
  sp,
  counts,
}: {
  seller: Awaited<ReturnType<typeof getSeller>>;
  sp: Awaited<SP>;
  counts: Record<LeadStatus | "all", number>;
}) {
  const status = LEAD_STATUSES.some((s) => s.value === sp.status) ? (sp.status as LeadStatus) : null;
  const leads = await listLeads(seller, status);
  const selectedId = Number(sp.lead) || leads[0]?.id || 0;
  const selected = leads.find((l) => l.id === selectedId) ?? (selectedId ? (await listLeads(seller)).find((l) => l.id === selectedId) : undefined);
  const thread = selected ? await leadThread(seller, selected.id) : [];
  const winRate = counts.won + counts.lost ? Math.round((counts.won / (counts.won + counts.lost)) * 100) : null;

  // Group the "messaging bar" by product.
  const groups = new Map<string, { name: string; image: string; leads: LeadRow[] }>();
  for (const l of leads) {
    const key = String(l.product_id ?? 0);
    if (!groups.has(key)) groups.set(key, { name: l.product_name ?? "General enquiries", image: l.product_image, leads: [] });
    groups.get(key)!.leads.push(l);
  }
  const qs = (extra: Record<string, string | number | null>) => {
    const p = new URLSearchParams();
    if (status) p.set("status", status);
    for (const [k, v] of Object.entries(extra)) if (v !== null && v !== "") p.set(k, String(v));
    const s = p.toString();
    return `/seller/leads${s ? `?${s}` : ""}`;
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {LEAD_STATUSES.map((s) => (
          <Link
            key={s.value}
            href={status === s.value ? "/seller/leads" : `/seller/leads?status=${s.value}`}
            className={cn("ph-card ph-hover p-3 transition", status === s.value && "ring-2")}
            style={status === s.value ? { boxShadow: "0 0 0 3px rgba(var(--phoenix-primary-rgb), .18)" } : undefined}
          >
            <p className="ph-muted text-[11px] font-bold uppercase tracking-wider">{s.label}</p>
            <p className="ph-strong mt-1 text-[22px] font-extrabold tabular-nums">{counts[s.value]}</p>
          </Link>
        ))}
        <div className="ph-card p-3">
          <p className="ph-muted text-[11px] font-bold uppercase tracking-wider">Win rate</p>
          <p className="ph-strong mt-1 text-[22px] font-extrabold tabular-nums">{winRate === null ? "—" : `${winRate}%`}</p>
        </div>
      </div>

      {!leads.length ? (
        <Card>
          <EmptyState
            icon={<MessageSquareText className="size-6" />}
            title={status ? `No ${status} leads` : "No leads yet"}
            body="Leads arrive when shoppers enquire about your products, click your ads or when you quote in the Lead Finder."
            action={
              <Link href="/seller/leads?tab=finder" className={btnClass("primary")}>
                <Target className="size-4" /> Open the Lead Finder
              </Link>
            }
          />
        </Card>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[340px_1fr]">
          {/* Messaging bar: leads grouped by product */}
          <aside className={cn("ph-card max-h-[72vh] overflow-y-auto p-2", selected && "order-2 lg:order-none")} aria-label="Leads by product">
            {[...groups.entries()].map(([key, g]) => (
              <div key={key} className="mb-2">
                <p className="sticky top-0 z-[1] flex items-center gap-2 rounded-xl px-2 py-2 text-[12px] font-extrabold" style={{ background: "var(--phoenix-card-bg)" }}>
                  {key === "0" ? <Package className="ph-primary size-4" /> : <Thumb src={g.image} size={22} rounded="rounded-md" />}
                  <span className="ph-strong truncate">{g.name}</span>
                  <span className="ph-badge ph-badge-primary ml-auto">{g.leads.length}</span>
                </p>
                {g.leads.map((l) => {
                  const active = selected?.id === l.id;
                  const tone = LEAD_STATUSES.find((s) => s.value === l.status)?.tone ?? "secondary";
                  return (
                    <Link
                      key={l.id}
                      href={qs({ lead: l.id })}
                      className={cn("ph-hover block rounded-xl px-3 py-2.5 transition", active && "ring-1")}
                      style={active ? { background: "rgba(var(--phoenix-primary-rgb), .08)", boxShadow: "inset 3px 0 0 var(--phoenix-primary)" } : undefined}
                    >
                      <span className="flex items-center gap-2">
                        <span className="ph-strong truncate text-[13.5px] font-bold">{l.buyer_name}</span>
                        {l.status === "new" && <span className="size-2 shrink-0 rounded-full" style={{ background: "var(--phoenix-primary)" }} />}
                        <span className="ph-faint ml-auto shrink-0 text-[11px]">{timeAgo(l.last_message_at ?? l.created_at)}</span>
                      </span>
                      <span className="ph-muted mt-0.5 line-clamp-1 text-[12.5px]">{l.last_body ?? l.requirement ?? "New enquiry"}</span>
                      <span className="mt-1 flex items-center gap-1.5">
                        <Badge tone={tone}>{l.status}</Badge>
                        <span className="ph-faint text-[11px]">{SOURCE_LABEL[l.source]}</span>
                      </span>
                    </Link>
                  );
                })}
              </div>
            ))}
          </aside>

          {/* Conversation */}
          {selected ? (
            <section className="ph-card flex min-h-[60vh] flex-col overflow-hidden">
              <header className="flex flex-wrap items-start gap-3 border-b p-4" style={{ borderColor: "var(--phoenix-border-color)" }}>
                <Thumb src={selected.product_image} size={52} />
                <div className="min-w-0 flex-1">
                  <p className="ph-strong text-[17px] font-extrabold">{selected.buyer_name}</p>
                  <p className="ph-muted text-[12.5px]">
                    {selected.product_name ?? "General enquiry"} · {SOURCE_LABEL[selected.source]} · {timeAgo(selected.created_at)}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2 text-[12.5px]">
                    {!selected.buyer_phone && !selected.buyer_email && selected.source !== "manual" && (
                      <span className="ph-muted">Buyer contact details stay private on Sky — reply below and the chat is recorded.</span>
                    )}
                    {selected.buyer_phone && (
                      <a href={`tel:${selected.buyer_phone}`} className={btnClass("soft-success", "sm")}>
                        <Phone className="size-3.5" /> {selected.buyer_phone}
                      </a>
                    )}
                    {selected.buyer_phone && (
                      <a href={`https://wa.me/${selected.buyer_phone.replace(/\D/g, "").replace(/^(\d{10})$/, "91$1")}`} target="_blank" rel="noreferrer" className={btnClass("soft-info", "sm")}>
                        WhatsApp
                      </a>
                    )}
                    {selected.buyer_email && (
                      <a href={`mailto:${selected.buyer_email}`} className={btnClass("soft-primary", "sm")}>
                        <Mail className="size-3.5" /> Email
                      </a>
                    )}
                  </div>
                </div>
                <Badge tone={LEAD_STATUSES.find((s) => s.value === selected.status)?.tone ?? "secondary"}>{selected.status}</Badge>
              </header>

              <div className="grid gap-2 border-b p-4 text-[12.5px] sm:grid-cols-4" style={{ borderColor: "var(--phoenix-border-color)" }}>
                <Detail label="Quantity" value={selected.quantity} />
                <Detail label="City" value={selected.city} icon={<MapPin className="size-3" />} />
                <Detail label="Quote" value={selected.quote_amount ? formatINR(selected.quote_amount) : null} />
                <Detail label="Messages" value={String(thread.length)} />
                {selected.requirement && (
                  <p className="ph-surface rounded-xl p-3 text-[13px] sm:col-span-4">
                    <b className="ph-strong">Requirement: </b>
                    {selected.requirement}
                  </p>
                )}
              </div>

              <div className="flex-1 space-y-2.5 overflow-y-auto p-4" style={{ background: "var(--phoenix-gray-soft)" }}>
                {thread.length ? (
                  thread.map((m) =>
                    m.sender === "system" ? (
                      <p key={m.id} className="ph-faint text-center text-[11.5px]">
                        {m.body} · {timeAgo(m.created_at)}
                      </p>
                    ) : (
                      <div key={m.id} className={cn("flex", m.sender === "seller" ? "justify-end" : "justify-start")}>
                        <div
                          className="max-w-[80%] whitespace-pre-line rounded-2xl px-3.5 py-2 text-[13.5px] shadow-sm"
                          style={
                            m.sender === "seller"
                              ? { background: "var(--phoenix-primary)", color: "#fff", borderBottomRightRadius: 6 }
                              : { background: "var(--phoenix-card-bg)", color: "var(--phoenix-emphasis-color)", borderBottomLeftRadius: 6, border: "1px solid var(--phoenix-border-color)" }
                          }
                        >
                          {m.body}
                          <span className="mt-1 block text-right text-[10.5px] opacity-70">{timeAgo(m.created_at)}</span>
                        </div>
                      </div>
                    ),
                  )
                ) : (
                  <p className="ph-muted py-10 text-center text-[13px]">
                    <Sparkles className="ph-primary mx-auto mb-2 size-5" />
                    Say hello first — replies inside an hour win most deals.
                  </p>
                )}
              </div>

              <footer className="space-y-4 border-t p-4" style={{ borderColor: "var(--phoenix-border-color)" }}>
                <ReplyBox leadId={selected.id} quick={QUICK_REPLIES} />
                <LeadStatusForm leadId={selected.id} status={selected.status} quote={selected.quote_amount} options={LEAD_STATUSES} />
              </footer>
            </section>
          ) : null}
        </div>
      )}
    </div>
  );
}

function Detail({ label, value, icon }: { label: string; value: string | null; icon?: React.ReactNode }) {
  return (
    <p>
      <span className="ph-muted block text-[10.5px] font-bold uppercase tracking-wider">{label}</span>
      <span className="ph-strong inline-flex items-center gap-1 font-bold">
        {icon}
        {value || "—"}
      </span>
    </p>
  );
}

async function Finder({
  seller,
  sp,
  categories,
  products,
}: {
  seller: Awaited<ReturnType<typeof getSeller>>;
  sp: Awaited<SP>;
  categories: string[];
  products: { id: number; name: string }[];
}) {
  const q = (sp.q ?? "").slice(0, 80);
  const category = categories.includes(sp.category ?? "") ? sp.category! : "";
  const city = (sp.city ?? "").slice(0, 60);
  const requests = await findBuyerRequests(seller, { q, category, city });

  return (
    <div className="space-y-5">
      <form className="glass grid gap-2 rounded-3xl p-3 sm:grid-cols-[1fr_220px_180px_auto]" action="/seller/leads">
        <input type="hidden" name="tab" value="finder" />
        <label className="relative">
          <Search className="ph-faint absolute left-3 top-1/2 size-4 -translate-y-1/2" />
          <input name="q" defaultValue={q} placeholder="What do you sell? e.g. kurtas, honey, solar" className="ph-input pl-9" />
        </label>
        <select name="category" defaultValue={category} className="ph-input">
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <input name="city" defaultValue={city} placeholder="City or state" className="ph-input" />
        <button className={btnClass("primary")}>
          <Search className="size-4" /> Find buyers
        </button>
      </form>

      {!requests.length ? (
        <Card>
          <EmptyState icon={<Target className="size-6" />} title="No open requirements match" body="Try a broader word or clear the city filter. New requirements arrive every day." />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {requests.map((r) => (
            <article key={r.id} className="ph-card ph-rise flex flex-col p-4">
              <div className="flex items-center gap-2">
                <Badge tone="info">{r.category}</Badge>
                <span className="ph-faint ml-auto text-[11.5px]">{timeAgo(r.created_at)}</span>
              </div>
              <h3 className="ph-strong mt-2 text-[15.5px] font-extrabold leading-snug">{r.title}</h3>
              {r.description && <p className="ph-muted mt-1 line-clamp-3 text-[13px]">{r.description}</p>}
              <dl className="mt-3 grid grid-cols-2 gap-2 text-[12.5px]">
                <div className="ph-surface rounded-xl p-2">
                  <dt className="ph-muted text-[10.5px] font-bold uppercase">Quantity</dt>
                  <dd className="ph-strong font-bold">{r.quantity ?? "—"}</dd>
                </div>
                <div className="ph-surface rounded-xl p-2">
                  <dt className="ph-muted text-[10.5px] font-bold uppercase">Budget</dt>
                  <dd className="ph-strong font-bold">
                    {r.budget_min || r.budget_max ? `${formatINR(r.budget_min ?? 0)}–${formatINR(r.budget_max ?? r.budget_min)}` : "Open"}
                  </dd>
                </div>
              </dl>
              <p className="ph-muted mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-3.5" /> {[r.city, r.state].filter(Boolean).join(", ") || "Pan-India"}
                </span>
                <span>{r.buyer_label}</span>
                {r.expires_at && <span>Closes {new Date(r.expires_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span>}
              </p>
              <div className="mt-auto pt-3">
                {r.quoted ? (
                  <Link href="/seller/leads?status=quoted" className={btnClass("soft-success", "sm")}>
                    Quoted ✓ — follow up
                  </Link>
                ) : (
                  <QuoteForm requestId={r.id} products={products} suggested={r.budget_min} />
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
