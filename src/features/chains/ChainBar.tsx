import Link from "next/link";
import { chainTotals } from "./queries";

/** Headcount strip that links the chains together (franchise → B2B → retail → entrepreneurs → network → professionals). */
export async function ChainBar({ current }: { current: "franchise" | "b2b" | "b2c" }) {
  const t = await chainTotals();
  const items = [
    { k: "franchise", label: "Franchise", n: t.franchise, href: "/admin/franchise" },
    { k: "b2b", label: "B2B sellers", n: t.b2b, href: "/admin/b2b" },
    { k: "b2c", label: "Retail sellers", n: t.retail, href: "/admin/b2c" },
    { k: "b2c", label: "Entrepreneurs", n: t.entrepreneurs, href: "/admin/b2c?tab=entrepreneurs" },
    { k: "x", label: "Network members", n: t.network, href: "/admin/mlm" },
    { k: "x", label: "Professionals", n: t.pros, href: "/admin/pros" },
  ];
  return (
    <div className="mb-5 flex flex-wrap gap-2">
      {items.map((i) => (
        <Link key={i.label} href={i.href} className={`rounded-full border px-3.5 py-1.5 text-[12.5px] ${i.k === current ? "border-ink bg-ink text-white" : "border-line bg-white text-muted hover:border-ink hover:text-ink"}`}>
          <span className="font-bold tabular-nums">{i.n}</span> {i.label}
        </Link>
      ))}
    </div>
  );
}
