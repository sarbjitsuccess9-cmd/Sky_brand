import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getInvoiceByToken } from "@/features/invoicing/queries";
import { docPropsFor } from "@/features/invoicing/render";
import { InvoiceDoc } from "@/features/invoicing/doc/InvoiceDoc";
import { Fit } from "@/features/invoicing/components/Fit";
import { AutoPrint, PrintBar, PrintStyle } from "@/features/invoicing/components/PrintBar";
import { DOC_TYPES } from "@/features/invoicing/types";

export const metadata: Metadata = { title: "Your bill", robots: { index: false, follow: false } };

// Public, read-only view of one bill — reached only through its unguessable share token. No login.
export default async function SharedInvoicePage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ print?: string }> }) {
  const [{ token }, sp] = await Promise.all([params, searchParams]);
  const full = await getInvoiceByToken(token);
  if (!full) notFound();
  const props = await docPropsFor(full.owner, full);
  const i = full.invoice;
  return (
    <div className="min-h-dvh bg-[#eef1f6]">
      <PrintStyle paper={props.design.paper} />
      <PrintBar title={`${DOC_TYPES[i.docType].label} ${i.invoiceNo ?? ""} · ${full.seller.businessName}`} />
      <main className="print-root mx-auto max-w-[860px] px-3 py-5 sm:py-8">
        <Fit className="rounded-lg shadow-lift">
          <InvoiceDoc {...props} />
        </Fit>
        <p className="no-print mt-5 text-center text-[12px] text-muted">Shared securely by {full.seller.businessName || "the seller"} · Made with Sky Brand</p>
      </main>
      <AutoPrint enabled={sp.print === "1"} />
    </div>
  );
}
