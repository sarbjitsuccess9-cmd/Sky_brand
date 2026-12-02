"use client";

import Link from "next/link";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowUpRight } from "lucide-react";
import { Tabs } from "@/components/ui/Interactive";
import { media } from "@/lib/media";

type Card = { title: string; sub: string; img: string; href: string };
type Tab = "everyone" | "startups" | "owners" | "pros" | "students" | "homemakers" | "distributors" | "investors";

const P = media.people;
const B = media.banner;
const BIZ = media.business;

const PURPOSES: Record<Tab, Card[]> = {
  everyone: [
    { title: "Start a business", sub: "Turn ideas into reality", img: P.startup, href: "/start" },
    { title: "Work with a business", sub: "Jobs, partnerships, freelance", img: P.professional, href: "/partner" },
    { title: "Automate a business", sub: "Online & offline", img: B.automation, href: "/you" },
    { title: "Learn & get certified", sub: "Courses & workshops", img: P.student, href: "/learn" },
    { title: "Invest & earn", sub: "Multiple opportunities", img: P.investor, href: "/partner" },
    { title: "Buy trusted products", sub: "For everyday needs", img: P.homemaker, href: "/shop" },
  ],
  startups: [
    { title: "Name your idea", sub: "Or pick from 112 types", img: media.wizard.idea, href: "/start" },
    { title: "Brand & logo", sub: "Free logo if you need one", img: media.wizard.brand, href: "/start" },
    { title: "GST & incorporation", sub: "Filed with a CA", img: media.wizard.docs, href: "/shop/category/9-business-services" },
    { title: "Your storefront", sub: "Live in minutes", img: media.wizard.market, href: "/start" },
    { title: "Funding desk", sub: "MUDRA, SIDBI, PMEGP", img: B.handshake, href: "/learn/funding-for-small-business" },
    { title: "Founder school", sub: "Zero to ten orders", img: P.startup, href: "/learn" },
  ],
  owners: [
    { title: "Automate operations", sub: "Orders, stock, invoices", img: B.automation, href: "/you" },
    { title: "Sell on marketplaces", sub: "Amazon, Flipkart, ONDC", img: BIZ.ecommerce, href: "/learn/sell-on-amazon-flipkart" },
    { title: "Bulk & B2B buying", sub: "Tiered wholesale prices", img: B.b2bWarehouse, href: "/shop?b2b=1" },
    { title: "Private label", sub: "Your logo, proven products", img: B.privateLabel, href: "/partner" },
    { title: "Business loans", sub: "Up to ₹1 crore", img: P.investor, href: "/learn/funding-for-small-business" },
    { title: "Hire & train staff", sub: "Skill programmes", img: BIZ.workshops, href: "/learn" },
  ],
  pros: [
    { title: "Side business", sub: "Run it on weekends", img: P.professional, href: "/start" },
    { title: "Consult in your field", sub: "Services storefront", img: BIZ.legal, href: "/start?type=consulting" },
    { title: "Affiliate income", sub: "Earn 22% per order", img: B.affiliate, href: "/learn/affiliate-income" },
    { title: "Upskill", sub: "Certified courses", img: media.banner.education, href: "/learn" },
    { title: "Invest smart", sub: "Real estate & green energy", img: BIZ.realEstate, href: "/shop/category/8-real-estate" },
    { title: "Work gear", sub: "Laptops, audio, bags", img: media.product.laptop, href: "/shop/category/5-electronics-gadgets" },
  ],
  students: [
    { title: "Learn business basics", sub: "Free tutorials", img: P.student, href: "/learn" },
    { title: "Start small", sub: "Spark from ₹1,299/month", img: media.wizard.idea, href: "/start" },
    { title: "Earn while studying", sub: "Affiliate program", img: B.affiliate, href: "/learn/affiliate-income" },
    { title: "Internships", sub: "Work with Sky founders", img: P.employee, href: "/partner" },
    { title: "Student essentials", sub: "Books, laptops, bags", img: media.product.backpack, href: "/shop/category/16-books-education" },
    { title: "Build a portfolio site", sub: "Web + hosting", img: BIZ.software, href: "/shop/category/10-tech-hosting" },
  ],
  homemakers: [
    { title: "Home business", sub: "Food, crafts, beauty", img: P.homemaker, href: "/start" },
    { title: "Sell what you make", sub: "Storefront in minutes", img: media.wizard.market, href: "/start" },
    { title: "FSSAI & licences", sub: "Done with you", img: media.wizard.docs, href: "/learn" },
    { title: "Home essentials", sub: "Kitchen & living", img: media.category.kitchen, href: "/shop/category/13-kitchen-dining" },
    { title: "Wellness picks", sub: "Clean nutrition", img: media.category.healthWellness, href: "/shop/category/1-health-wellness" },
    { title: "Affiliate income", sub: "Share & earn", img: B.affiliate, href: "/learn/affiliate-income" },
  ],
  distributors: [
    { title: "Become a distributor", sub: "Exclusive territories", img: P.distributor, href: "/partner" },
    { title: "Wholesale catalogue", sub: "MOQ-friendly packs", img: B.b2bWarehouse, href: "/shop?b2b=1" },
    { title: "Logistics partners", sub: "Pan-India freight", img: BIZ.logistics, href: "/partner" },
    { title: "Import & export", sub: "IEC, HSN, documents", img: BIZ.importExport, href: "/learn/first-import-export-order" },
    { title: "Franchise", sub: "Open a Sky outlet", img: B.handshake, href: "/partner" },
    { title: "Credit lines", sub: "Working capital", img: P.investor, href: "/learn/funding-for-small-business" },
  ],
  investors: [
    { title: "Back founders", sub: "Curated deal flow", img: P.investor, href: "/partner" },
    { title: "Real estate", sub: "RERA-verified projects", img: BIZ.realEstate, href: "/shop/category/8-real-estate" },
    { title: "Green energy", sub: "Solar & EV assets", img: BIZ.solar, href: "/shop/category/7-green-energy-solar" },
    { title: "Franchise ownership", sub: "Proven formats", img: B.handshake, href: "/partner" },
    { title: "Manufacturing", sub: "Contract & OEM", img: BIZ.manufacturing, href: "/partner" },
    { title: "Global network", sub: "50+ countries", img: B.globalNetwork, href: "/partner" },
  ],
};

const TABS: { value: Tab; label: string }[] = [
  { value: "everyone", label: "For everyone" },
  { value: "startups", label: "Startups" },
  { value: "owners", label: "Business owners" },
  { value: "pros", label: "Working professionals" },
  { value: "students", label: "Students" },
  { value: "homemakers", label: "Homemakers" },
  { value: "distributors", label: "Distributors" },
  { value: "investors", label: "Investors" },
];

export function PurposeTabs() {
  const [tab, setTab] = useState<Tab>("everyone");
  return (
    <div>
      <Tabs tabs={TABS} value={tab} onChange={setTab} className="mb-5" />
      <AnimatePresence mode="wait">
        <motion.div
          key={tab}
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.35 }}
          className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:grid lg:grid-cols-6 lg:gap-4 lg:overflow-visible lg:px-0"
        >
          {PURPOSES[tab].map((c, k) => (
            <motion.div key={c.title} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: k * 0.05 }} className="w-[62%] shrink-0 snap-start sm:w-[38%] lg:w-auto">
              <Link href={c.href} className="group block overflow-hidden rounded-2xl border border-line bg-white transition-all duration-500 hover:-translate-y-1 hover:border-ink/15 hover:shadow-lift">
                <span className="relative block aspect-[4/3] overflow-hidden bg-mist">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={c.img} alt="" loading="lazy" className="size-full object-cover transition-transform duration-700 group-hover:scale-110" />
                  <span className="absolute right-2 top-2 grid size-8 translate-y-1 place-items-center rounded-full bg-white text-ink opacity-0 shadow-card transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100">
                    <ArrowUpRight className="size-4" />
                  </span>
                </span>
                <span className="block p-3.5">
                  <span className="block text-[14px] font-semibold leading-tight group-hover:text-brand">{c.title}</span>
                  <span className="mt-0.5 block text-[12px] text-muted">{c.sub}</span>
                </span>
              </Link>
            </motion.div>
          ))}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
