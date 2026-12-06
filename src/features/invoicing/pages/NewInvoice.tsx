import { PageHeader } from "@/features/engine/shared/ui";
import type { InvoicingAccess } from "../owner";
import { getCustomer, getInvoice, getProfile, getSavedDesign } from "../queries";
import { nextNumbers } from "../render";
import { skyFontFilesPresent } from "../doc/skyFonts";
import { InvoiceEditor } from "../components/InvoiceEditor";
import { DOC_TYPES, invoicingBase, type DocType } from "../types";
import { InvoicingTabs } from "./Tabs";
import { blankState, stateFromFull } from "./state";

/** New bill (blank, resumed draft, or pre-filled for a customer). Shared by /engine/invoices/new and /admin/invoices/new. */
export async function NewInvoicePage({ access, sp }: { access: InvoicingAccess; sp: Record<string, string | undefined> }) {
  const { owner } = access;
  const base = invoicingBase(owner);
  const profile = await getProfile(owner);
  const type = (sp.type && sp.type in DOC_TYPES ? sp.type : "tax_invoice") as DocType;
  let initial = blankState(profile, type);
  let id: number | undefined;
  let mode: "new" | "draft" = "new";
  let refNo: string | null = null;
  if (sp.draft) {
    const full = await getInvoice(owner, Number(sp.draft));
    if (full && full.invoice.status === "draft" && !full.invoice.isDeleted) {
      initial = stateFromFull(full);
      id = full.invoice.id;
      mode = "draft";
      refNo = full.refInvoiceNo ?? null;
    }
  } else if (sp.customer) {
    const c = await getCustomer(owner, Number(sp.customer));
    if (c) initial = { ...initial, customer: { id: c.id, name: c.name, gstin: c.gstin, pan: c.pan, mobile: c.mobile, email: c.email, stateCode: c.stateCode, billing: c.billing, shipping: c.shipping }, sameShip: !c.shipping || c.shipping === c.billing, placeOfSupply: c.stateCode };
  }
  const [savedDesign, nextNos] = await Promise.all([getSavedDesign(owner), nextNumbers(owner, profile)]);
  return (
    <>
      <PageHeader eyebrow="Sell · Bill generator" title={mode === "draft" ? "Continue your bill" : "New bill"} description="Fill it in on the left — the finished bill builds itself on the right." />
      <InvoicingTabs base={base} active="new" admin={owner.role === "admin"} />
      <InvoiceEditor
        key={id ?? "new"} base={base} profile={profile} isAdmin={owner.role === "admin"} savedDesign={savedDesign} initial={initial} invoiceId={id} mode={mode} nextNos={nextNos}
        refInvoiceNo={refNo} skyFonts={skyFontFilesPresent()}
      />
    </>
  );
}
