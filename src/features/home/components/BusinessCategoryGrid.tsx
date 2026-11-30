import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Img } from "@/components/ui/Bits";
import { media } from "@/lib/media";

const B = media.business;
// Each tile opens the Business Engine wizard pre-set to that business type (business_modules.module_key).
export const FEATURED_BUSINESSES = [
  { name: "E-Commerce & Retail", img: B.ecommerce, type: "ecommerce" },
  { name: "Business Hosting & Servers", img: B.hosting, type: "cloud_services" },
  { name: "CA & Legal Services", img: B.legal, type: "accounting_tax" },
  { name: "Pharmacy & Healthcare", img: B.healthcare, type: "pharmacy" },
  { name: "Education & Skill Development", img: B.education, type: "education" },
  { name: "Import & Export", img: B.importExport, type: "import_export" },
  { name: "Trading & Investment", img: B.trading, type: "b2b" },
  { name: "Real Estate", img: B.realEstate, type: "real_estate" },
  { name: "Electric Vehicles", img: B.ev, type: "ev_charging" },
  { name: "Green Energy Solutions", img: B.solar, type: "solar_installation" },
  { name: "Manufacturing Support", img: B.manufacturing, type: "manufacturing" },
  { name: "Workshops & Seminars", img: B.workshops, type: "skill_development" },
] as const;

export function BusinessCategoryGrid() {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 lg:gap-4">
      {FEATURED_BUSINESSES.map((b) => (
        <Link key={b.type} href={`/start?type=${b.type}`} className="group relative block overflow-hidden rounded-2xl bg-night">
          <span className="relative block aspect-[4/3.4] overflow-hidden">
            <Img src={b.img} alt="" className="size-full transition-transform duration-700 group-hover:scale-110" />
            <span className="absolute inset-0 bg-gradient-to-t from-night via-night/20 to-transparent" />
          </span>
          <span className="absolute inset-x-0 bottom-0 p-3">
            <span className="block text-[13.5px] font-semibold leading-tight text-white">{b.name}</span>
            <span className="mt-1 flex max-h-0 items-center gap-1 overflow-hidden text-[12px] font-semibold text-glow opacity-0 transition-all duration-300 group-hover:max-h-6 group-hover:opacity-100">
              Start this business <ArrowRight className="size-3.5" />
            </span>
          </span>
        </Link>
      ))}
    </div>
  );
}
