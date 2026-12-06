import { PageHeader } from "@/features/engine/shared/ui";
import type { InvoicingAccess } from "../owner";
import { addDaysISO } from "../money";
import { getCustomer, getInvoice, getProfile, getSavedDesign } from "../queries";
import { nextNumbers } from "../render";
import { skyFontFilesPresent } from "../doc/skyFonts";
import { InvoiceEditor } from "../components/InvoiceEditor";
import { OrderPicker } from "../components/OrderPicker";
import { buildBillFromOrders, ordersOfInvoice } from "../orders";
import { emptyLine } from "../components/editorState";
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
  let orders: { id: number; code: string }[] = [];
  let warnings: string[] = [];
  let orderError = "";
  if (sp.draft) {
    const full = await getInvoice(owner, Number(sp.draft));
    if (full && full.invoice.status === "draft" && !full.invoice.isDeleted) {
      initial = stateFromFull(full);
      id = full.invoice.id;
      mode = "draft";
      refNo = full.refInvoiceNo ?? null;
      orders = await ordersOfInvoice(owner, full.invoice.id);
    }
  } else if (sp.orders) {
    const ids = sp.orders.split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 50);
    const b = await buildBillFromOrders(owner, ids, { inclusive: sp.incl !== "0" });
    if ("error" in b) orderError = b.error;
    else {
      const base0 = blankState(profile, b.input.docType);
      initial = { ...base0, ...b.input, dueDate: b.input.dueDate ?? "", sameShip: true, showCess: false, paymentMethod: b.input.paymentMethod, refInvoiceId: null, refReason: "", template: "", lines: b.input.lines.map((l) => ({ ...emptyLine(), ...l })), customer: { ...b.input.customer, id: null } } as typeof initial;
      orders = b.orders;
      warnings = b.warnings;
      if (!b.sameCustomer) warnings.push("These orders are for different customers — the bill uses the first customer's details.");
    }
  } else if (sp.customer) {
    const c = await getCustomer(owner, Number(sp.customer));
    if (c) initial = { ...initial, customer: { id: c.id, name: c.name, gstin: c.gstin, pan: c.pan, mobile: c.mobile, email: c.email, stateCode: c.stateCode, billing: c.billing, shipping: c.shipping }, sameShip: !c.shipping || c.shipping === c.billing, placeOfSupply: c.stateCode, ...(c.paymentTermsDays != null ? { dueDate: addDaysISO(initial.invoiceDate, c.paymentTermsDays) } : {}), ...(c.preferredTemplate ? { template: c.preferredTemplate } : {}) };
  }
  const [savedDesign, nextNos] = await Promise.all([getSavedDesign(owner), nextNumbers(owner, profile)]);
  return (
    <>
      <PageHeader eyebrow="Sell · Bill generator" title={mode === "draft" ? "Continue your bill" : "New bill"} description="Fill it in on the left — the finished bill builds itself on the right." />
      <InvoicingTabs base={base} active="new" admin={owner.role === "admin"} />
      {orderError ? <p role="alert" className="mb-4 rounded-xl bg-sale/10 px-4 py-3 text-[13.5px] text-sale">{orderError}</p> : null}
      {mode === "new" && !orders.length ? (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white p-4">
          <div><p className="font-display text-[15px] font-bold">Already have the order?</p><p className="text-[13px] text-muted">Pick one or many real orders — customer, items, prices and GST fill in for you. Or bill every unbilled order in one go.</p></div>
          <OrderPicker base={base} isAdmin={owner.role === "admin"} />
        </div>
      ) : null}
      <InvoiceEditor
        key={id ?? (orders.map((o) => o.id).join("-") || "new")} base={base} profile={profile} isAdmin={owner.role === "admin"} savedDesign={savedDesign} initial={initial} invoiceId={id} mode={mode} nextNos={nextNos}
        refInvoiceNo={refNo} skyFonts={skyFontFilesPresent()} orders={orders} orderWarnings={warnings}
      />
    </>
  );
}
