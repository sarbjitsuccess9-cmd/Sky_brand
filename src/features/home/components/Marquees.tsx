import { Marquee } from "@/components/motion/Motion";

const MARKETPLACES = ["Amazon", "Flipkart", "Meesho", "ONDC", "Shopify", "WooCommerce", "Instagram Shop", "JioMart", "Razorpay", "UPI", "Delhivery", "Shiprocket"];
const INDUSTRIES = [
  "E-commerce", "Electric vehicles", "Green energy", "Real estate", "Pharmacy", "CA & legal", "Hosting & servers", "Import · export",
  "Fashion", "Beauty", "Home decor", "Health & wellness", "Marine tech", "Workshops", "Trading", "Education",
];

/** Kinetic type band (Motex vibe) + "sell everywhere" marketplace strip. */
export function Marquees() {
  return (
    <section className="overflow-hidden">
      <div className="-rotate-1 bg-brand py-4 text-white shadow-glow">
        <Marquee speed={45}>
          {INDUSTRIES.map((w, k) => (
            <span key={w} className="flex items-center whitespace-nowrap px-6 font-display text-3xl font-extrabold uppercase tracking-tight sm:text-5xl">
              <span className={k % 2 ? "text-transparent [-webkit-text-stroke:1.5px_white]" : ""}>{w}</span>
              <span className="ml-12 text-glow">✦</span>
            </span>
          ))}
        </Marquee>
      </div>
      <div className="relative rotate-[0.6deg] border-y border-line bg-white py-5">
        <Marquee reverse speed={55}>
          {MARKETPLACES.map((m) => (
            <span key={m} className="flex items-center gap-3 whitespace-nowrap px-8 text-xl font-bold tracking-tight text-ink/35 transition hover:text-ink">
              <span className="size-2 rounded-full bg-brand/40" /> {m}
            </span>
          ))}
        </Marquee>
      </div>
    </section>
  );
}
