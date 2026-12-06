import { Check, Lock } from "lucide-react";
import { ButtonLink } from "@/components/ui/Button";
import { PageHeader } from "@/features/engine/shared/ui";
import { InvoiceDoc } from "../doc/InvoiceDoc";
import { sampleDoc } from "../doc/sample";
import { Fit } from "../components/Fit";
import { presetDesign } from "../templates";

const POINTS = [
  "GST-ready tax invoices, bills of supply, credit notes and receipts",
  "GSTIN check, automatic CGST/SGST or IGST and amount in words",
  "700+ ready products and services with HSN/SAC codes",
  "8 bill designs you can colour, brand and print as PDF",
  "Share by WhatsApp, email or a secure link — track payments",
];

/** What people below the Ignite plan see: a real sample bill, a blur, and one clear way to unlock it. */
export function InvoicingLocked({ plan }: { plan: string }) {
  const sample = sampleDoc({ businessName: "Your Business", gstin: "", pan: "", gstRegistered: true, stateCode: "07", address: "", phone: "", email: "", website: "", bankHolder: "", bankName: "", bankBranch: "", bankAccount: "", bankIfsc: "", upiId: "you@upi", logo: "", signature: "" });
  return (
    <>
      <PageHeader eyebrow="Sell · Bill generator" title="Bills your customers will remember" description="Create GST invoices in under a minute, share them anywhere and see who has paid." />
      <div className="grid items-center gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)]">
        <div className="rounded-3xl border border-line bg-white p-6 sm:p-8">
          <span className="grid size-11 place-items-center rounded-2xl bg-brand/10 text-brand"><Lock className="size-5" /></span>
          <h2 className="mt-4 font-display text-2xl font-bold tracking-[-0.03em]">Included from the <span className="font-serif font-normal italic text-brand">Ignite</span> plan</h2>
          <p className="mt-1 text-[14px] text-muted">You are on {plan ? plan.charAt(0).toUpperCase() + plan.slice(1) : "a free"} plan. Upgrade to start billing — your first bill is a minute away.</p>
          <ul className="mt-5 space-y-2.5">
            {POINTS.map((p) => (
              <li key={p} className="flex items-start gap-2.5 text-[14px]"><Check className="mt-0.5 size-4 shrink-0 text-ok" />{p}</li>
            ))}
          </ul>
          <div className="mt-6 flex flex-wrap gap-2">
            <ButtonLink href="/engine/billing" arrow>See plans &amp; upgrade</ButtonLink>
            <ButtonLink href="/you#plans" variant="outline">Compare plans</ButtonLink>
          </div>
        </div>
        <div className="pointer-events-none select-none overflow-hidden rounded-2xl border border-line bg-[#eef1f6] p-2 opacity-95 [mask-image:linear-gradient(to_bottom,black_55%,transparent)]" aria-hidden>
          <Fit><InvoiceDoc data={sample} design={presetDesign("modern")} /></Fit>
        </div>
      </div>
    </>
  );
}
