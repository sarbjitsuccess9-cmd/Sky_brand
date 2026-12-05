import Link from "next/link";
import QRCode from "qrcode";
import { QrCode } from "lucide-react";
import { requireRole } from "@/lib/session";
import { env } from "@/lib/env";
import { formatINR } from "@/lib/format";
import { getMemberSummary, shopProducts } from "@/features/mlm/queries";
import { CopyLink } from "@/features/partners/components/CopyLink";
import { Glass, PageTitle } from "@/features/mlm/components/ui";

export const metadata = { title: "Share a product" };

/** Pick a product → get a referral link and QR that pre-selects it at sign-up. The new member's order is created at sign-up. */
export default async function SharePage({ searchParams }: { searchParams: Promise<{ product?: string }> }) {
  const s = await requireRole("network", "/network/share");
  const sp = await searchParams;
  const [m, products] = await Promise.all([getMemberSummary(s.uid), shopProducts("mlm")]);
  if (!m) return null;
  const picked = products.find((p) => String(p.id) === sp.product) ?? products[0];
  const url = `${env.appUrl}/signup?as=network&sponsor=${encodeURIComponent(m.code)}${picked ? `&product=${picked.id}` : ""}`;
  const qr = await QRCode.toDataURL(url, { margin: 1, width: 360, color: { dark: "#060a14", light: "#ffffff" } });
  return (
    <>
      <PageTitle eyebrow="Share & earn" title="Pick a product," accent="share the link." />
      <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
        <Glass>
          <h2 className="font-display text-xl font-bold">1 · Choose what they join with</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {products.map((p) => (
              <Link key={p.id} href={`/network/share?product=${p.id}`} scroll={false}
                className={`flex gap-3 rounded-2xl border p-3 transition ${picked?.id === p.id ? "border-glow bg-glow/10" : "border-white/10 bg-white/5 hover:border-white/30"}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.image} alt="" className="size-16 shrink-0 rounded-xl object-cover" />
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-semibold">{p.name}</p>
                  <p className="text-[13px] text-white/60">{formatINR(p.price)}</p>
                  <p className="mt-1 flex flex-wrap gap-1 text-[10.5px] font-semibold">
                    <span className="rounded-full bg-glow/15 px-2 py-0.5 text-glow">Binary ₹{p.commission}</span>
                    {p.directBonus > 0 && <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-amber-300">Direct ₹{p.directBonus}</span>}
                    {p.spill > 0 && <span className="rounded-full bg-[#a78bfa]/20 px-2 py-0.5 text-[#c4b5fd]">Spill ₹{p.spill}</span>}
                  </p>
                </div>
              </Link>
            ))}
            {products.length === 0 && <p className="text-white/55">No MLM products are live yet.</p>}
          </div>
        </Glass>
        <Glass className="text-center">
          <h2 className="font-display text-xl font-bold">2 · Send this</h2>
          {picked && <p className="mt-1 text-[13px] text-white/60">They join with <b className="text-white">{picked.name}</b> and sponsor <b className="text-white">{m.code}</b>.</p>}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt="QR code for your referral link" className="mx-auto mt-4 size-56 rounded-2xl bg-white p-2" />
          <p className="mt-2 flex items-center justify-center gap-1.5 text-[12px] text-white/50"><QrCode className="size-3.5" /> Scan to open sign-up with the product pre-selected</p>
          <div className="mt-4 flex justify-center"><CopyLink url={url} label="Copy / share this link" /></div>
          <p className="mt-3 break-all rounded-xl bg-white/5 p-2.5 font-mono text-[11px] text-white/50">{url}</p>
        </Glass>
      </div>
    </>
  );
}
