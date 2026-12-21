import Link from "next/link";
import { Mail, MapPin, Phone } from "lucide-react";
import { getSettings } from "@/lib/settings";
import { OccasionLogo } from "./OccasionLogo";
import { NewsletterForm } from "./NewsletterForm";
import { getSocialHandles } from "@/features/seo/social";
import { SocialLinks } from "@/features/seo/components/SocialIcons";
import { BecomeInfluencerBanner } from "@/features/influencers/components/BecomeInfluencerBanner";

const COLS = [
  {
    title: "Shop",
    links: [
      ["/shop", "All products"],
      ["/shop/deals", "Today's deals"],
      ["/shop?sort=new", "New arrivals"],
      ["/shop?sort=rating", "Best sellers"],
      ["/shop?b2b=1", "B2B bulk orders"],
      ["/account/wishlist", "Wishlist"],
    ],
  },
  {
    title: "Business",
    links: [
      ["/start", "Start your business"],
      ["/business", "Start any business — 300+ types"],
      ["/ideas", "Business ideas by budget"],
      ["/services", "Services — GST, brand, ads, funding"],
      ["/pricing", "Plans and pricing"],
      ["/insights", "Business insights"],
      ["/stores", "Storefronts"],
      ["/mlm", "MLM & network business"],
      ["/warehousing", "Warehousing"],
      ["/sales", "Upcoming sales"],
      ["/signup?as=vendor", "Sell in bulk (B2B)"],
      ["/signup?as=retailer", "Sell retail"],
      ["/signup?as=franchise", "Franchise & distribution"],
      ["/learn/affiliate-income", "Affiliate program"],
    ],
  },
  {
    title: "Degrees & Courses",
    links: [
      ["/learn", "All degrees & courses"],
      ["/webinars", "Upcoming webinars"],
      ["/experts", "Talk to an expert"],
      ["/learn/start-in-five-steps", "Start in five steps"],
      ["/learn/which-gst-do-i-need", "GST made simple"],
      ["/learn/first-import-export-order", "Import & export"],
      ["/learn/funding-for-small-business", "Funding options"],
    ],
  },
  {
    title: "Support",
    links: [
      ["/track", "Track order"],
      ["/support", "Help centre"],
      ["/support#returns", "Returns & refunds"],
      ["/support#shipping", "Shipping"],
      ["/partner", "Partner with us"],
    ],
  },
] as const;

export async function SiteFooter() {
  const [s, handles] = await Promise.all([getSettings(), getSocialHandles()]);
  return (
    <footer className="relative overflow-hidden bg-night pb-24 text-white lg:pb-0">
      <div className="absolute -top-40 left-1/3 size-[600px] rounded-full bg-brand/15 blur-[140px]" />
      <div className="wrap relative">
        <div className="pt-10"><BecomeInfluencerBanner variant="footer" /></div>
        {/* Big CTA strip */}
        <div className="grid gap-6 border-b border-white/10 py-12 md:grid-cols-[1.2fr_1fr] md:items-center">
          <div>
            <p className="eyebrow text-glow">Newsletter · every Friday</p>
            <h3 className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl">
              Deals, founder stories and <span className="font-serif font-normal italic text-gradient">one idea a week.</span>
            </h3>
          </div>
          <NewsletterForm />
        </div>

        <div className="grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-[1.4fr_repeat(4,1fr)]">
          <div>
            <OccasionLogo dark />
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-white/60">
              A global platform for products, services, education and business solutions. Shop, learn, build and grow with Sky Brand.
            </p>
            <ul className="mt-5 space-y-2 text-sm text-white/70">
              <li><a href={`tel:${(s.support_phone || "+91 80 4718 2026").replace(/[^\d+]/g, "")}`} className="flex items-center gap-2 hover:text-white"><Phone className="size-4 text-glow" /> {s.support_phone || "+91 80 4718 2026"}</a></li>
              <li><a href={`mailto:${s.support_email || "support@skybrand.in"}`} className="flex items-center gap-2 hover:text-white"><Mail className="size-4 text-glow" /> {s.support_email || "support@skybrand.in"}</a></li>
              <li className="flex items-center gap-2"><MapPin className="size-4 text-glow" /> Mumbai · Bengaluru · Dubai · London</li>
            </ul>
            <SocialLinks handles={handles} className="mt-5" />
          </div>
          {COLS.map((c) => (
            <div key={c.title}>
              <h4 className="mb-4 text-sm font-semibold">{c.title}</h4>
              <ul className="space-y-2.5">
                {c.links.map(([href, label]) => (
                  <li key={label}>
                    <Link href={href} className="text-sm text-white/60 transition hover:text-white">
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="flex flex-col gap-4 border-t border-white/10 py-6 text-[12px] text-white/50 md:flex-row md:items-center md:justify-between">
          <p>© {new Date().getFullYear()} Sky Brand. All rights reserved.</p>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/legal/terms" className="hover:text-white">Terms & conditions</Link>
            <Link href="/legal/privacy" className="hover:text-white">Privacy policy</Link>
            <Link href="/legal/shipping" className="hover:text-white">Shipping policy</Link>
            <Link href="/legal/refund-cancellation" className="hover:text-white">Refunds</Link>
            <Link href="/about" className="hover:text-white">About</Link>
            <Link href="/what-we-provide" className="hover:text-white">What we provide</Link>
            <Link href="/why-sky-brand" className="hover:text-white">Why Sky Brand</Link>
            <Link href="/compare" className="hover:text-white">Compare</Link>
            <Link href="/faq" className="hover:text-white">FAQ</Link>
            <Link href="/blog" className="hover:text-white">Blog</Link>
            <Link href="/opportunities" className="hover:text-white">Opportunities</Link>
            <Link href="/in" className="hover:text-white">Local guides</Link>
          </div>
          <div className="flex items-center gap-2" aria-label="Payment methods">
            {["VISA", "Mastercard", "RuPay", "UPI", "COD"].map((p) => (
              <span key={p} className="rounded-md bg-white/10 px-2 py-1 font-mono text-[10px] font-semibold tracking-wider text-white/80">
                {p}
              </span>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
