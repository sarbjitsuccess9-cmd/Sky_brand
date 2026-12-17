import { UrgentCallButton } from "@/features/privacy/components/UrgentCallButton";
import Link from "next/link";
import { BadgeCheck, Boxes, CalendarDays, FileText, Lock, RotateCcw, ShieldCheck, Sparkles, Star, Store } from "lucide-react";
import { LiveChatButton } from "@/features/support/components/SupportActions";
import { Avatar } from "@/components/ui/Bits";
import { formatDate, formatINR } from "@/lib/format";
import type { SellerCard as SellerCardData } from "../queries";

/** Trust row: returns window, warranty, secure payment, GST invoice. */
export function TrustRow({ returnDays, warranty }: { returnDays: number; warranty: string | null }) {
  const items = [
    [RotateCcw, returnDays > 0 ? `${returnDays}-day returns` : "No-returns item", returnDays > 0 ? "Easy pickup" : "Final sale"],
    [ShieldCheck, warranty && warranty !== "0" ? warranty : "Genuine product", warranty && warranty !== "0" ? "Warranty" : "Sold by verified sellers"],
    [Lock, "Secure payment", "UPI · cards · COD"],
    [FileText, "GST invoice", "For your business"],
  ] as const;
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {items.map(([Icon, t, s]) => (
        <div key={t} className="flex items-center gap-3 rounded-2xl border border-line p-3">
          <Icon className="size-6 shrink-0 text-brand" />
          <span className="min-w-0">
            <span className="block truncate text-[13px] font-semibold">{t}</span>
            <span className="block truncate text-[11.5px] text-muted">{s}</span>
          </span>
        </div>
      ))}
    </div>
  );
}

/** Description with light structure: blank-line paragraphs, "- " / "• " bullets, and "Heading:" / ALL CAPS lines become sub-headings. */
export function RichDescription({ text }: { text: string }) {
  const blocks = text.replace(/\r/g, "").split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  return (
    <div className="max-w-[68ch] space-y-4 text-[15px] leading-relaxed text-ink/80">
      {blocks.map((b, i) => {
        const lines = b.split("\n").map((l) => l.trim()).filter(Boolean);
        const isHeading = lines.length === 1 && lines[0]!.length < 60 && (/:$/.test(lines[0]!) || (/^[A-Z0-9 &/\-]+$/.test(lines[0]!) && lines[0]!.length > 3));
        if (isHeading) return <h3 key={i} className="pt-2 font-display text-lg font-bold text-ink">{lines[0]!.replace(/:$/, "")}</h3>;
        if (lines.every((l) => /^[-•*]\s+/.test(l)))
          return (
            <ul key={i} className="space-y-1.5">
              {lines.map((l, k) => (
                <li key={k} className="flex gap-2"><BadgeCheck className="mt-1 size-4 shrink-0 text-brand" /> {l.replace(/^[-•*]\s+/, "")}</li>
              ))}
            </ul>
          );
        return <p key={i}>{lines.join(" ")}</p>;
      })}
    </div>
  );
}

/** Bulk price ladder for B2B products. Prices are the listed unit price (no hidden tiers); GST shown separately for input credit. */
export function BulkPricing({ price, moq, stock, taxPercent }: { price: number; moq: number; stock: number; taxPercent: number }) {
  const qtys = [...new Set([moq, moq * 2, moq * 5, moq * 10, moq * 25].filter((q) => q <= Math.max(moq, stock)))];
  return (
    <div className="overflow-hidden rounded-2xl border border-line">
      <div className="flex items-center gap-2 bg-mist px-4 py-3 text-[13px] font-semibold"><Boxes className="size-4 text-brand" /> Bulk / B2B pricing · minimum order {moq} units</div>
      <table className="w-full text-left text-[13.5px]">
        <thead className="text-[11px] uppercase tracking-wider text-faint">
          <tr>
            <th className="px-4 py-2 font-semibold">Quantity</th>
            <th className="px-4 py-2 font-semibold">Unit price</th>
            <th className="px-4 py-2 font-semibold">Order value</th>
            {taxPercent > 0 && <th className="hidden px-4 py-2 font-semibold sm:table-cell">GST ({taxPercent}%) incl.</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {qtys.map((q) => (
            <tr key={q}>
              <td className="px-4 py-3 font-semibold tabular-nums">{q.toLocaleString("en-IN")}{q === moq ? " (MOQ)" : ""}</td>
              <td className="px-4 py-3 tabular-nums">{formatINR(price)}</td>
              <td className="px-4 py-3 font-semibold tabular-nums">{formatINR(price * q)}</td>
              {taxPercent > 0 && <td className="hidden px-4 py-3 tabular-nums text-muted sm:table-cell">{formatINR(Math.round((price * q - (price * q) / (1 + taxPercent / 100)) * 100) / 100)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="border-t border-line px-4 py-3 text-[12px] text-muted">Need a better rate for a bigger order, or a custom quote? Ask the seller below — repeat buyers get priority.</p>
    </div>
  );
}

/** MLM-special note. Payout amounts are shown to signed-in network members only (`commission` is null for everyone else). */
export function MlmNote({ commission, kind }: { commission: number | null; kind?: string | null }) {
  return (
    <div className="rounded-2xl bg-gradient-to-r from-brand-50 to-white p-4 ring-1 ring-brand/15">
      <p className="flex items-center gap-2 text-[14px] font-bold text-brand"><Sparkles className="size-4" /> Earns MLM commission</p>
      <p className="mt-1 text-[13px] leading-relaxed text-ink/75">
        {kind === "service" ? "This service" : "This product"} counts towards a Sky Network member&apos;s 1:1 matching income when it&apos;s bought through their network.
        {commission != null ? <> Your commission: <b className="text-ink">{formatINR(commission)}</b> per unit.</> : null}
      </p>
      {commission == null && (
        <Link href="/signup?as=network" className="mt-2 inline-flex min-h-11 items-center text-[13px] font-semibold text-brand">Join the network to see your earnings →</Link>
      )}
    </div>
  );
}

/** Seller card — brand, rating, member since. No phone/email: contact goes through the platform chat. */
export function SellerCard({ s, id, storeHref, productId, productName, sample = false }: { s: SellerCardData; id: number; storeHref?: string | null; productId: number; productName: string; sample?: boolean }) {
  const official = s.role === "sky";
  return (
    <div className="rounded-3xl border border-line p-5">
      <div className="flex items-center gap-4">
        <Avatar name={s.name} size={52} className="rounded-2xl" />
        <div className="min-w-0 flex-1">
          <p className="text-[11px] uppercase tracking-wider text-faint">{official ? "Fulfilled by" : "Sold by"}</p>
          <p className="flex items-center gap-1.5 truncate font-display text-lg font-bold">
            {s.name} {official && <BadgeCheck className="size-4 shrink-0 text-brand" aria-label="Official" />}
          </p>
        </div>
      </div>
      {!sample && <dl className="mt-4 grid grid-cols-3 gap-2 text-center text-[12px]">
        <div className="rounded-xl bg-mist p-2.5">
          <dt className="flex items-center justify-center gap-1 text-muted"><Star className="size-3.5 fill-gold text-gold" /> Rating</dt>
          <dd className="mt-0.5 text-[14px] font-bold">{s.reviews ? s.rating.toFixed(1) : "New"}{s.reviews ? <span className="font-normal text-muted"> ({s.reviews})</span> : null}</dd>
        </div>
        <div className="rounded-xl bg-mist p-2.5">
          <dt className="flex items-center justify-center gap-1 text-muted"><Store className="size-3.5" /> Products</dt>
          <dd className="mt-0.5 text-[14px] font-bold">{s.products}</dd>
        </div>
        <div className="rounded-xl bg-mist p-2.5">
          <dt className="flex items-center justify-center gap-1 text-muted"><CalendarDays className="size-3.5" /> Member since</dt>
          <dd className="mt-0.5 text-[14px] font-bold">{s.since ? formatDate(s.since, { month: "short", year: "numeric" }) : "2024"}</dd>
        </div>
      </dl>}
      <div className="mt-4 flex flex-wrap gap-2">
        {!sample && <LiveChatButton topic={`seller:${id}`} context={`Product #${productId} · ${productName} · seller ${s.role}:${id}`} label="Ask the seller" variant="solid" className="flex-1" />}
        {storeHref && (
          <Link href={storeHref} className="inline-flex h-11 flex-1 items-center justify-center rounded-full border border-line px-5 text-[14px] font-semibold hover:border-ink">Visit store</Link>
        )}
        {!sample && (s.role === "entrepreneur" || s.role === "vendor" || s.role === "retailer") && (
          <UrgentCallButton targetRole={s.role} targetId={id} businessName={s.name} context={`Product #${productId} · ${productName}`} className="flex-1" />
        )}
      </div>
      {sample ? <p className="mt-3 text-[12.5px] text-muted">A labelled sample brand: it has no real seller to message, and no orders or reviews.</p> : <p className="mt-3 flex items-center gap-1.5 text-[11.5px] text-muted"><Lock className="size-3.5" /> Chat keeps your number and email private — only the team and the seller see messages about this order.</p>}
    </div>
  );
}

/** Questions buyers ask — answered from the product's own data; anything else goes to "Ask the seller". */
export function QuestionsList({ items }: { items: { q: string; a: string }[] }) {
  return (
    <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line">
      {items.map((x) => (
        <details key={x.q} className="group">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-[14px] font-semibold marker:hidden">
            {x.q}
            <span className="text-faint transition group-open:rotate-45">+</span>
          </summary>
          <p className="px-4 pb-4 text-[14px] leading-relaxed text-ink/75">{x.a}</p>
        </details>
      ))}
    </div>
  );
}

