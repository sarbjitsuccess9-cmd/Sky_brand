import "server-only";
import { r2 } from "./money";
import { getEffectiveDesign } from "./queries";
import { docFromFull } from "./doc/build";
import { paymentQr } from "./doc/qr";
import { skyFontFilesPresent } from "./doc/skyFonts";
import type { Design, DocData, InvoiceFull, Owner } from "./types";

export type DocProps = { data: DocData; design: Design; qr: string; skyFonts: boolean };

/** Everything <InvoiceDoc> needs for a stored bill: data, the effective design (owner default + per-bill override), the UPI QR and the font flag. */
export async function docPropsFor(owner: Owner, full: InvoiceFull): Promise<DocProps> {
  const design = await getEffectiveDesign(owner, full.designOverride, full.invoice.template);
  const data = docFromFull(full);
  const balance = r2(Math.max(0, full.invoice.grandTotal - full.invoice.paidAmount));
  const qr = design.showQr && design.template !== "sky-classic" && full.invoice.status === "issued" ? await paymentQr(full.seller, balance, full.invoice.invoiceNo ?? "") : "";
  return { data, design, qr, skyFonts: design.template === "sky-classic" ? skyFontFilesPresent() : false };
}

import { financialYear, formatInvoiceNo, todayISO } from "./money";
import { peekNextNumber } from "./queries";
import { DOC_TYPE_IDS, type DocType, type OwnerProfile } from "./types";

/** Preview of the next number of every bill type for today's financial year (not reserved until issued). */
export async function nextNumbers(owner: Owner, profile: OwnerProfile, date = todayISO()): Promise<Record<DocType, string>> {
  const fy = financialYear(date, "long");
  const out = {} as Record<DocType, string>;
  await Promise.all(DOC_TYPE_IDS.map(async (t) => void (out[t] = formatInvoiceNo(profile.numbering, t, fy, await peekNextNumber(owner, t, fy)))));
  return out;
}
