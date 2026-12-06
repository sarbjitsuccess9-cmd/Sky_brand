import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/features/engine/shared/ui";
import type { InvoicingAccess } from "../owner";
import { getInvoice, getProfile, getSavedDesign } from "../queries";
import { nextNumbers } from "../render";
import { skyFontFilesPresent } from "../doc/skyFonts";
import { InvoiceEditor } from "../components/InvoiceEditor";
import { invoicingBase } from "../types";
import { InvoicingTabs } from "./Tabs";
import { stateFromFull } from "./state";

/** Edit an ISSUED bill (a reason is required and logged). Drafts open in /new?draft=ID. */
export async function EditInvoicePage({ access, id }: { access: InvoicingAccess; id: number }) {
  const { owner } = access;
  const base = invoicingBase(owner);
  const full = await getInvoice(owner, id);
  if (!full) notFound();
  if (full.invoice.status === "draft") redirect(`${base}/new?draft=${id}`);
  if (full.invoice.status === "cancelled" || full.invoice.isDeleted) redirect(`${base}/${id}`);
  // The bill keeps the seller details it was issued with.
  const profile = { ...(await getProfile(owner)), ...full.seller };
  const [savedDesign, nextNos] = await Promise.all([getSavedDesign(owner), nextNumbers(owner, profile)]);
  return (
    <>
      <PageHeader eyebrow="Sell · Bill generator" title={`Edit ${full.invoice.invoiceNo}`} description="Changes are recorded in the audit log. For returns or corrections after sharing, a credit note is cleaner." />
      <InvoicingTabs base={base} active="bills" admin={owner.role === "admin"} />
      <InvoiceEditor
        base={base} profile={profile} isAdmin={owner.role === "admin"} savedDesign={savedDesign} initial={stateFromFull(full)} invoiceId={id} mode="edit" nextNos={nextNos}
        invoiceNo={full.invoice.invoiceNo} refInvoiceNo={full.refInvoiceNo ?? null} skyFonts={skyFontFilesPresent()}
      />
    </>
  );
}
