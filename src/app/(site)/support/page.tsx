import type { Metadata } from "next";
import { buildMetadata } from "@/features/seo/metadata";
import Link from "next/link";
import { ChevronDown, CreditCard, FileText, Headphones, Mail, MessageCircle, PackageSearch, Phone, RotateCcw, Rocket, ShieldCheck, Truck } from "lucide-react";
import { getSettings } from "@/lib/settings";
import { getAppConfig } from "@/features/appConfig/queries";
import { getSession } from "@/lib/session";
import { SupportForm } from "@/features/shop/components/SupportForm";
import { CallbackButton, LiveChatButton, SupportAnchors } from "@/features/support/components/SupportActions";
import { ContactHubServer } from "@/features/support/components/ContactHubServer";
import { Img } from "@/components/ui/Bits";
import { media } from "@/lib/media";

export const metadata: Metadata = buildMetadata({ title: "Help centre: orders, delivery, returns and payments", description: "Orders, delivery, returns, payments and the Business Engine: clear answers, live chat and a real person when you need one. Find help articles and contact options.", path: "/support", kicker: "Help" });

const SECTIONS: { id: string; title: string; icon: typeof Truck; faqs: [string, string][] }[] = [
  {
    id: "orders",
    title: "Orders & tracking",
    icon: PackageSearch,
    faqs: [
      ["How do I track my order?", "Open My orders if you're signed in, or use Track order with your order number (SKY-xxxx) and the email or phone you checked out with."],
      ["Can I change or cancel an order?", "You can cancel from My orders while it's Pending or Confirmed. Once packed, contact us and we'll intercept it if the courier allows."],
      ["I checked out as a guest — can I still see my order?", "Yes. Use Track order. To keep everything in one place next time, create a free account with the same email."],
    ],
  },
  {
    id: "shipping",
    title: "Shipping & delivery",
    icon: Truck,
    faqs: [
      ["How much is delivery?", "Free on orders over ₹999. Below that it's a flat ₹79. Express same/next-day delivery in metros is ₹99 extra."],
      ["How long does delivery take?", "Metro cities: 1–2 days (same day with Express). Rest of India: 2–5 working days. Remote pincodes can take up to 7 days."],
      ["Do you deliver outside India?", "Selected sellers ship to the UAE, Singapore and the UK. International shipping costs are shown at checkout when available."],
    ],
  },
  {
    id: "returns",
    title: "Returns & refunds",
    icon: RotateCcw,
    faqs: [
      ["What's the return policy?", "Most items can be returned within 7 days of delivery in original condition with tags and packaging. Personal care, food and custom/private-label orders are non-returnable unless damaged."],
      ["How do refunds work?", "Online payments are refunded to the original method within 5–7 working days after pickup. Cash on Delivery orders are refunded to your UPI or bank account."],
      ["My item arrived damaged.", "We're sorry! Send us photos within 48 hours through the form below with your order number and we'll replace or refund it."],
    ],
  },
  {
    id: "payments",
    title: "Payments",
    icon: CreditCard,
    faqs: [
      ["Which payment methods do you accept?", "Cash on Delivery on every order. UPI, cards and net-banking through Razorpay where available. GST invoices are issued for every order."],
      ["Is it safe to pay online?", "Card and UPI details are handled by Razorpay (PCI-DSS compliant). Sky Brand never sees or stores your card number."],
      ["How do coupons work?", "Enter the code in your cart. SKYFIRST gives 10% off your first order, up to ₹500."],
    ],
  },
  {
    id: "business",
    title: "Selling & the Business Engine",
    icon: Rocket,
    faqs: [
      ["How do I start selling on Sky Brand?", "Tap YOU at the top, then Start your business. The wizard registers your brand, lists your first product and opens your storefront in minutes."],
      ["Is it really free?", "New businesses start with a free trial period, and some plans include free months. After that you pay monthly — see the pricing page for the current plans and prices, or call us about Empire."],
      ["Can you help with GST, trademark and documents?", "Yes. Engine → Documents lets you file GST, Udyam, trademark, IEC, FSSAI and more with an advisor."],
    ],
  },
  {
    id: "programs",
    title: "Programs, plans & growth",
    icon: Rocket,
    faqs: [
      ["Can I be in more than one program?", "One at a time. You can be a shopper, a business, a B2B or retail seller, a network member or a franchise partner — but only one at once. Open My program (/programs) to switch."],
      ["What happens to my data when I switch programs?", "Nothing is deleted on the day. We keep your old program's data for 15 days — switch back within that time and it is all there. After 15 days it is cleared, and only a Sky Brand agent can recover it. Shoppers' order history is never deleted."],
      ["How does the network (MLM) 1:1 matching work?", "Every product has its own commission. Your left and right sides each collect commission from the products bought under them. We match the two sides 1:1 and pay you the smaller amount to your wallet — for example ₹800 on the left and ₹900 on the right pays ₹800, and the extra ₹100 waits on the right. When the next ₹100 lands on the left it matches and you are paid again. No cap, no pyramid: the network grows upwards and across states."],
      ["Is the lead generator free?", "Your first month is free — try any lead generator programme. After that it needs the Summit plan or higher, or you can buy leads separately by impressions."],
      ["What does it cost if you create my ad accounts?", "If you already have Amazon, Facebook/Instagram or YouTube/Google Ads accounts, tracking your ad history is free. If you don't, our agents create and set up each platform profile for ₹150 + GST per platform."],
      ["Can I pay after the job is done?", "Only on the Summit plan or higher. On Spark, Ignite and Ascend, services are paid before the work starts. Sellers who list a service can also choose whether they take money before or after the job."],
      ["Do you offer warehousing?", "Yes. If you are near one of our stores you can use Sky Brand warehousing. Our first location is Kewal Park, New Delhi 110033 — contact details are on the warehousing page in your Seller Hub or Business Engine."],
      ["Can you help me get funding or a loan?", "Yes — open Funding in the Business Engine and send an application. If an application is not approved you can apply again after 15 days."],
      ["Which plan includes what?", "Documents filed: Spark 1, Ignite 2–3, Ascend 3, Summit 4, Titan 5, Empire 6+. Android and iOS apps for your brand start at Titan (Ignite to Summit get an installable web app). Lead generator, supply pipelines and the MLM business builder start at Summit. See every difference under Compare every plan on the YOU page."],
    ],
  },
];

export default async function SupportPage({ searchParams }: { searchParams: Promise<{ order?: string }> }) {
  const [{ order }, baseSettings, session, config] = await Promise.all([searchParams, getSettings(), getSession(), getAppConfig()]);
  // Admin → App settings → Support contacts wins over the older settings keys when filled in.
  const settings = { ...baseSettings, support_phone: config.support.phone || baseSettings.support_phone, support_email: config.support.email || baseSettings.support_email, support_whatsapp: config.support.whatsapp || baseSettings.support_whatsapp };
  return (
    <div className="pb-16">
      <SupportAnchors />
      <section className="wrap pt-4 sm:pt-6">
        <div className="relative overflow-hidden rounded-3xl bg-night text-white">
          <Img src={media.people.advisor1} alt="" className="absolute inset-y-0 right-0 hidden h-full w-[45%] object-cover opacity-70 lg:block" loading="eager" />
          <div className="absolute inset-0 bg-gradient-to-r from-night via-night/95 to-night/30" />
          <div className="relative grid gap-8 p-6 sm:p-12 lg:grid-cols-[1.2fr_1fr]">
            <div>
              <p className="eyebrow text-glow">Help centre · humans on call</p>
              <h1 className="mt-2 font-display text-4xl font-extrabold leading-[1] tracking-[-0.035em] sm:text-6xl">
                How can we <span className="font-serif font-normal italic text-gradient">help you</span> today?
              </h1>
              <p className="mt-3 max-w-lg text-[15px] text-white/70">Quick answers below. Still stuck? A real person replies within 2 hours, 9 am – 9 pm IST, every day.</p>
              <div className="mt-6 grid gap-2 sm:grid-cols-3">
                <a href={`tel:${(settings.support_phone ?? "").replace(/\s/g, "")}`} className="glass flex items-center gap-2 rounded-2xl px-4 py-3 text-[13px] hover:bg-white/20"><Phone className="size-4 text-glow" /> {settings.support_phone || "+91 80 4718 2026"}</a>
                <a href={`mailto:${settings.support_email || "support@skybrand.in"}`} className="glass flex items-center gap-2 rounded-2xl px-4 py-3 text-[13px] hover:bg-white/20"><Mail className="size-4 text-glow" /> {settings.support_email || "support@skybrand.in"}</a>
                <a href={`https://wa.me/${(settings.support_whatsapp || "+91 98200 12026").replace(/\D/g, "")}`} target="_blank" rel="noreferrer" className="glass flex items-center gap-2 rounded-2xl px-4 py-3 text-[13px] hover:bg-white/20"><MessageCircle className="size-4 text-glow" /> WhatsApp us</a>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="wrap mt-6">
        <div className="no-scrollbar flex gap-2 overflow-x-auto">
          {SECTIONS.map((s) => (
            <a key={s.id} href={`#${s.id}`} className="flex shrink-0 items-center gap-2 rounded-full bg-white px-4 py-2 text-[13px] font-semibold ring-1 ring-line transition hover:ring-ink/30">
              <s.icon className="size-4 text-brand" /> {s.title}
            </a>
          ))}
          <Link href="/track" className="flex shrink-0 items-center gap-2 rounded-full bg-ink px-4 py-2 text-[13px] font-semibold text-white">
            <PackageSearch className="size-4" /> Track an order
          </Link>
        </div>
      </section>

      <section className="wrap mt-8 grid gap-8 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-8">
          {SECTIONS.map((s) => (
            <div key={s.id} id={s.id} className="scroll-mt-48">
              <h2 className="mb-3 flex items-center gap-2.5 font-display text-2xl font-bold tracking-tight">
                <span className="grid size-9 place-items-center rounded-xl bg-brand-50 text-brand"><s.icon className="size-5" /></span> {s.title}
              </h2>
              <div className="divide-y divide-line overflow-hidden rounded-3xl border border-line bg-white">
                {s.faqs.map(([q, a]) => (
                  <details key={q} className="group">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 font-semibold transition hover:bg-mist/60 [&::-webkit-details-marker]:hidden">
                      {q}
                      <ChevronDown className="size-5 shrink-0 text-muted transition group-open:rotate-180" />
                    </summary>
                    <p className="px-5 pb-5 text-[14px] leading-relaxed text-ink/75">{a}</p>
                  </details>
                ))}
              </div>
            </div>
          ))}

          <div id="terms" className="scroll-mt-48 rounded-3xl bg-mist p-6">
            <h2 className="flex items-center gap-2 font-display text-xl font-bold"><FileText className="size-5 text-brand" /> Terms & conditions</h2>
            <p className="mt-2 text-[14px] leading-relaxed text-ink/75">
              Sky Brand is a marketplace: products are sold by Sky Brand and by independent verified sellers, each responsible for the accuracy of their listings and for fulfilling orders.
              Prices include GST unless stated. Orders are confirmed when the seller accepts them; we may cancel orders affected by pricing errors or stock issues and refund in full.
              Use of the Business Engine is subject to the plan you choose; when free months end, your store and data stay — you simply choose a paid plan to keep selling.
            </p>
          </div>
          <div id="privacy" className="scroll-mt-48 rounded-3xl bg-mist p-6">
            <h2 className="flex items-center gap-2 font-display text-xl font-bold"><ShieldCheck className="size-5 text-brand" /> Privacy policy</h2>
            <p className="mt-2 text-[14px] leading-relaxed text-ink/75">
              We collect only what we need to deliver your orders and run your account: name, contact details, address and order history. Sellers receive the details required to ship your order.
              Payments are processed by Razorpay; we never store card numbers. We don&apos;t sell your data. You can ask us to export or delete your account at any time through the form on this page.
            </p>
          </div>
        </div>

        <aside id="contact" className="scroll-mt-48 lg:sticky lg:top-[184px] lg:self-start">
          <div className="rounded-3xl border border-line bg-white p-5 shadow-card sm:p-6">
            <div className="flex items-center gap-3">
              <span className="grid size-11 place-items-center rounded-2xl bg-brand text-white"><Headphones className="size-5" /></span>
              <div>
                <h2 className="font-display text-xl font-bold">Talk to a person</h2>
                <p className="text-[13px] text-muted">Average reply: under 2 hours</p>
              </div>
            </div>
            <div id="chat" className="mt-4 grid grid-cols-2 gap-2 scroll-mt-32">
              <LiveChatButton topic="general" label="Live chat" />
              <CallbackButton topic="general" label="Call me" />
            </div>
            <div className="mt-5">
              <SupportForm order={order} name={session?.name} email={session?.email} />
            </div>
          </div>
        </aside>
      </section>

      {/* Every contact option the signed-in visitor may use — from the registry (Admin → Support → Contact options) */}
      <section id="talk" className="wrap mt-12 scroll-mt-32">
        <p className="eyebrow text-brand">Talk to us</p>
        <h2 className="mt-1 font-display text-3xl font-extrabold tracking-tight">Pick how you want to reach us</h2>
        <p className="mb-5 mt-1 max-w-2xl text-[14px] text-muted">Chat, a call-back, a CA for your documents or a meeting with a motivator — we route it to the right specialist. Sign in to see everything meant for you.</p>
        <ContactHubServer />
      </section>
    </div>
  );
}
