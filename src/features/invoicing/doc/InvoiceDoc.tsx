import type { CSSProperties, ReactNode } from "react";
import { amountInWords, fmtDate, formatMoney, formatQty, paymentStatusFor, r2 } from "../money";
import { sgstLabel, stateByCode, stateLabel } from "../gst";
import { DOC_TYPES, paymentMethodLabel, type Design, type DocData, type LineCalc } from "../types";
import { DOC_CSS } from "./css";
import { SkyClassic } from "./SkyClassic";

// One bill renderer for every design. Pure (no hooks) so it works in server pages, client previews and print.
// 'sky-classic' is a separate pixel-faithful component. Docs: docs/modules/invoicing.md → Designs.

const fontHref = (d: Design) => {
  const fams = [...new Set([d.font, d.headingFont])].map((f) => `family=${encodeURIComponent(f).replace(/%20/g, "+")}:wght@400;500;600;700`);
  return `https://fonts.googleapis.com/css2?${fams.join("&")}&display=swap`;
};

export type InvoiceDocProps = { data: DocData; design: Design; /** UPI QR data URL (see doc/qr.ts) */ qr?: string; /** only for 'sky-classic' (see doc/skyFonts.ts) */ skyFonts?: boolean };

export function InvoiceDoc({ data, design: d, qr, skyFonts }: InvoiceDocProps) {
  if (d.template === "sky-classic") return <SkyClassic data={data} skyFonts={skyFonts} />;
  const vars = { "--p": d.primary, "--a": d.accent, "--t": d.text, "--m": d.muted, "--r": `${d.radius}px`, "--f": `"${d.font}"`, "--hf": `"${d.headingFont}"` } as CSSProperties;
  return (
    <>
      <style href="ivd-css" precedence="default">{DOC_CSS}</style>
      <link rel="stylesheet" href={fontHref(d)} precedence="default" />
      {d.template === "thermal" ? <Thermal data={data} design={d} qr={qr} vars={vars} /> : <Sheet data={data} design={d} qr={qr} vars={vars} />}
    </>
  );
}

const money = (n: number) => `₹${formatMoney(n)}`;
const stampText = (data: DocData, d: Design) => (d.watermark.trim() ? d.watermark.trim() : data.status === "draft" ? "DRAFT" : data.status === "cancelled" ? "CANCELLED" : "");
const chip = (data: DocData) => (data.status === "draft" ? "draft" : data.status === "cancelled" ? "cancelled" : data.paymentStatus);
const chipLabel = (s: string) => ({ paid: "PAID", partial: "PART PAID", pending: "DUE", draft: "DRAFT", cancelled: "CANCELLED" })[s] ?? s.toUpperCase();

type Col = { key: string; label: string; cls?: string; cell: (l: LineCalc, i: number) => ReactNode };

function Sheet({ data, design: d, qr, vars }: { data: DocData; design: Design; qr?: string; vars: CSSProperties }) {
  const T = DOC_TYPES[data.docType];
  const s = data.seller;
  const t = data.totals;
  const gstDoc = T.gst && s.gstRegistered;
  const detailed = d.template === "gst" && gstDoc;
  const on = d.columns;
  const hasDisc = t.lines.some((l) => l.discount > 0);
  const hasNames = t.lines.length > 0;
  const sg = sgstLabel(s.stateCode);
  const cols: Col[] = [];
  if (on.sno) cols.push({ key: "sno", label: "#", cls: "c", cell: (_l, i) => i + 1 });
  cols.push({
    key: "name", label: "Item", cls: "l",
    cell: (l) => (
      <>
        {l.name}
        {l.description ? <small>{l.description}</small> : null}
        {on.disc && l.discount > 0 ? <small>Discount {l.discType === "pct" ? `${l.discValue}%` : money(l.discount)}</small> : null}
      </>
    ),
  });
  if (on.hsn && gstDoc) cols.push({ key: "hsn", label: "HSN/SAC", cls: "c", cell: (l) => l.hsn || "—" });
  if (on.qty) cols.push({ key: "qty", label: "Qty", cell: (l) => `${formatQty(l.qty)}${on.unit ? ` ${l.unit}` : ""}` });
  if (on.rate) cols.push({ key: "rate", label: "Rate", cell: (l) => formatMoney(l.rate) });
  if (detailed) {
    cols.push({ key: "tax", label: "Taxable", cell: (l) => formatMoney(l.taxable) });
    if (data.isIntra) {
      cols.push({ key: "cgst", label: "CGST", cell: (l) => <>{formatMoney(l.cgst)}<small>{l.gstRate / 2}%</small></> });
      cols.push({ key: "sgst", label: sg, cell: (l) => <>{formatMoney(l.sgst)}<small>{l.gstRate / 2}%</small></> });
    } else cols.push({ key: "igst", label: "IGST", cell: (l) => <>{formatMoney(l.igst)}<small>{l.gstRate}%</small></> });
  } else if (on.gst && gstDoc) cols.push({ key: "gst", label: "GST", cell: (l) => <>{l.gstRate}%<small>{formatMoney(l.cgst + l.sgst + l.igst)}</small></> });
  if (on.amount) cols.push({ key: "amt", label: "Amount", cell: (l) => formatMoney(detailed ? l.total : l.total) });

  const gross = r2(t.lines.reduce((a, l) => a + l.gross, 0));
  const paid = data.status === "draft" ? 0 : data.paidAmount;
  const balance = r2(Math.max(0, t.grand - paid));
  const status = data.status === "issued" ? paymentStatusFor(paid, t.grand) : data.paymentStatus;
  const sh = data.customer.shipping.trim() && data.customer.shipping.trim() !== data.customer.billing.trim() ? data.customer.shipping : "";
  const cust = data.customer;
  const wm = stampText(data, d);
  const showQr = d.showQr && qr && balance > 0 && data.status !== "cancelled";
  const bank = d.showBank && (s.bankAccount || s.upiId);

  // tax summary rows (by HSN+rate for the GST-detailed design, otherwise by rate)
  const sum = new Map<string, { hsn: string; rate: number; taxable: number; cgst: number; sgst: number; igst: number; cess: number }>();
  for (const l of t.lines) {
    const k = `${detailed ? l.hsn : ""}|${l.gstRate}`;
    const r = sum.get(k) ?? { hsn: detailed ? l.hsn : "", rate: l.gstRate, taxable: 0, cgst: 0, sgst: 0, igst: 0, cess: 0 };
    r.taxable = r2(r.taxable + l.taxable); r.cgst = r2(r.cgst + l.cgst); r.sgst = r2(r.sgst + l.sgst); r.igst = r2(r.igst + l.igst); r.cess = r2(r.cess + l.cess);
    sum.set(k, r);
  }

  return (
    <article className="ivd" data-layout={d.template} data-paper={d.paper} style={vars}>
      {wm ? <div className="ivd-wm">{wm}</div> : null}
      <header className="ivd-head">
        <div className="ivd-brand">
          {d.showLogo && s.logo ? /* eslint-disable-next-line @next/next/no-img-element */ <img className="ivd-logo" src={s.logo} alt="" /> : null}
          <div>
            <h1>{s.businessName || "Your business"}</h1>
            <p className="ivd-pre">{s.address}</p>
            <p>{[s.phone, s.email, s.website].filter(Boolean).join(" · ")}</p>
            {gstDoc && s.gstin ? <p>GSTIN: <b>{s.gstin}</b></p> : s.pan ? <p>PAN: <b>{s.pan}</b></p> : null}
          </div>
        </div>
        <div className="ivd-title">
          <h2>{T.title}</h2>
          <dl>
            <dt>No.</dt><dd>{data.invoiceNo || "—"}</dd>
            <dt>Date</dt><dd>{fmtDate(data.invoiceDate)}</dd>
            {data.dueDate && !T.isNote ? (<><dt>Due</dt><dd>{fmtDate(data.dueDate)}</dd></>) : null}
            {data.refInvoiceNo ? (<><dt>Against</dt><dd>{data.refInvoiceNo}</dd></>) : null}
          </dl>
          {data.docType !== "credit_note" && data.docType !== "refund_voucher" ? <span className="ivd-chip" data-s={chip({ ...data, paymentStatus: status })}>{chipLabel(chip({ ...data, paymentStatus: status }))}</span> : null}
          {data.isReturned ? <span className="ivd-chip" data-s="pending" style={{ marginLeft: 6 }}>RETURNED</span> : null}
        </div>
      </header>
      {d.headerText ? <p className="ivd-htext">{d.headerText}</p> : null}

      <section className="ivd-parties">
        <div className="ivd-box">
          <h3>Billed to</h3>
          <p><b>{cust.name || "Walk-in customer"}</b></p>
          {cust.billing ? <p className="ivd-pre">{cust.billing}</p> : null}
          {cust.mobile ? <p>{cust.mobile}</p> : null}
          {cust.email ? <p>{cust.email}</p> : null}
          {gstDoc && cust.gstin ? <p>GSTIN: <b>{cust.gstin}</b></p> : cust.pan ? <p>PAN: <b>{cust.pan}</b></p> : null}
        </div>
        <div className="ivd-box">
          <h3>{sh ? "Ship to" : "Supply"}</h3>
          {sh ? <p className="ivd-pre">{sh}</p> : null}
          {gstDoc ? <p>Place of supply: <b>{stateLabel(data.placeOfSupply) || "—"}</b></p> : cust.stateCode ? <p>State: <b>{stateLabel(cust.stateCode)}</b></p> : null}
          {gstDoc ? <p>{data.isIntra ? `Intra-state · CGST + ${sg}` : "Inter-state · IGST"}</p> : null}
        </div>
        <div className="ivd-box">
          <h3>Payment</h3>
          <p>Status: <b>{chipLabel(status)}</b></p>
          {data.paymentMethod ? <p>Method: <b>{paymentMethodLabel(data.paymentMethod)}</b></p> : null}
          {gstDoc ? <p>Reverse charge: <b>{data.reverseCharge ? "Yes" : "No"}</b></p> : null}
          {data.refReason ? <p>Reason: <b>{data.refReason}</b></p> : null}
        </div>
      </section>

      <table className="ivd-items">
        <thead><tr>{cols.map((c) => <th key={c.key} className={c.cls}>{c.label}</th>)}</tr></thead>
        <tbody>
          {hasNames ? t.lines.map((l, i) => <tr key={i}>{cols.map((c) => <td key={c.key} className={c.cls}>{c.cell(l, i)}</td>)}</tr>) : <tr><td colSpan={cols.length} className="c ivd-muted">No items yet</td></tr>}
        </tbody>
      </table>

      <section className="ivd-bottom">
        <div className="ivd-left">
          {d.showWords ? <div className="ivd-words"><b>Amount in words</b><span>{amountInWords(t.grand)}</span></div> : null}
          {showQr || bank ? (
            <div className="ivd-pay">
              {showQr ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={qr} alt="UPI QR" /> : null}
              <dl>
                {showQr ? (<><dt>Scan</dt><dd>Pay {money(balance)} by UPI</dd></>) : null}
                {s.upiId ? (<><dt>UPI</dt><dd>{s.upiId}</dd></>) : null}
                {bank && s.bankAccount ? (<>{s.bankName || s.bankBranch ? (<><dt>Bank</dt><dd>{[s.bankName, s.bankBranch].filter(Boolean).join(", ")}</dd></>) : null}<dt>A/c</dt><dd>{s.bankAccount}{s.bankHolder ? ` · ${s.bankHolder}` : ""}</dd>{s.bankIfsc ? (<><dt>IFSC</dt><dd>{s.bankIfsc}</dd></>) : null}</>) : null}
              </dl>
            </div>
          ) : null}
          {d.showNotes && data.notes.trim() ? <div className="ivd-note"><b>Notes: </b><span className="ivd-pre">{data.notes}</span></div> : null}
        </div>
        <div className="ivd-totals">
          <div className="sub"><span>Subtotal</span><span>{money(gross)}</span></div>
          {t.discount > 0 ? <div className="sub"><span>Discount</span><span>− {money(t.discount)}</span></div> : null}
          {gstDoc ? <div><span>Taxable value</span><span>{money(t.taxable)}</span></div> : null}
          {gstDoc && data.isIntra && t.cgst > 0 ? (<><div className="sub"><span>CGST</span><span>{money(t.cgst)}</span></div><div className="sub"><span>{sg}</span><span>{money(t.sgst)}</span></div></>) : null}
          {gstDoc && !data.isIntra && t.igst > 0 ? <div className="sub"><span>IGST</span><span>{money(t.igst)}</span></div> : null}
          {gstDoc && t.cess > 0 ? <div className="sub"><span>Cess</span><span>{money(t.cess)}</span></div> : null}
          {data.reverseCharge && gstDoc ? <div className="sub"><span>Tax on reverse charge (payable by you)</span><span>{money(t.tax)}</span></div> : null}
          {t.roundOff !== 0 ? <div className="sub"><span>Round off</span><span>{t.roundOff > 0 ? "+" : "−"} {money(Math.abs(t.roundOff))}</span></div> : null}
          <div className="grand"><span>Total</span><span>{money(t.grand)}</span></div>
          {paid > 0 && balance > 0 ? (<><div className="sub"><span>Received</span><span>{money(paid)}</span></div><div className="bal"><span>Balance due</span><span>{money(balance)}</span></div></>) : null}
        </div>
      </section>

      {d.showTaxSummary && gstDoc && t.tax > 0 ? (
        <table className="ivd-taxsum">
          <thead><tr>{detailed ? <th className="l">HSN/SAC</th> : null}<th className="l">GST rate</th><th>Taxable</th>{data.isIntra ? (<><th>CGST</th><th>{sg}</th></>) : <th>IGST</th>}{t.cess > 0 ? <th>Cess</th> : null}</tr></thead>
          <tbody>
            {[...sum.values()].sort((a, b) => a.rate - b.rate).map((r, i) => (
              <tr key={i}>{detailed ? <td className="l">{r.hsn || "—"}</td> : null}<td className="l">{r.rate}%</td><td>{formatMoney(r.taxable)}</td>{data.isIntra ? (<><td>{formatMoney(r.cgst)}</td><td>{formatMoney(r.sgst)}</td></>) : <td>{formatMoney(r.igst)}</td>}{t.cess > 0 ? <td>{formatMoney(r.cess)}</td> : null}</tr>
            ))}
          </tbody>
        </table>
      ) : null}

      <section className="ivd-foot">
        <div className="ivd-terms">{d.showTerms && data.terms.trim() ? (<><h3>Terms &amp; conditions</h3><p className="ivd-pre">{data.terms}</p></>) : null}</div>
        {d.showSignature ? (
          <div className="ivd-sign">
            {s.signature ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={s.signature} alt="" /> : null}
            <i>Authorised signatory{s.businessName ? ` · ${s.businessName}` : ""}</i>
          </div>
        ) : null}
      </section>
      {d.footerText ? <p className="ivd-thanks">{d.footerText}</p> : null}
    </article>
  );
}

function Thermal({ data, design: d, qr, vars }: { data: DocData; design: Design; qr?: string; vars: CSSProperties }) {
  const T = DOC_TYPES[data.docType];
  const s = data.seller;
  const t = data.totals;
  const gstDoc = T.gst && s.gstRegistered;
  const paid = data.status === "draft" ? 0 : data.paidAmount;
  const balance = r2(Math.max(0, t.grand - paid));
  const sg = sgstLabel(s.stateCode);
  return (
    <article className="ivd-th" data-layout="thermal" data-paper="THERMAL80" style={vars}>
      {d.showLogo && s.logo ? /* eslint-disable-next-line @next/next/no-img-element */ <img className="lg" src={s.logo} alt="" /> : null}
      <h1>{s.businessName || "Your business"}</h1>
      <p className="c pre">{s.address}</p>
      {s.phone ? <p className="c">{s.phone}</p> : null}
      {gstDoc && s.gstin ? <p className="c">GSTIN {s.gstin}</p> : null}
      <hr />
      <p className="c big">{T.title}{data.status === "draft" ? " (DRAFT)" : ""}</p>
      <div className="row"><span>No: {data.invoiceNo || "—"}</span><span>{fmtDate(data.invoiceDate)}</span></div>
      {data.customer.name ? <p>To: {data.customer.name}{data.customer.mobile ? ` · ${data.customer.mobile}` : ""}</p> : null}
      {gstDoc && data.customer.gstin ? <p>GSTIN {data.customer.gstin}</p> : null}
      {gstDoc && stateByCode(data.placeOfSupply) ? <p>POS: {stateLabel(data.placeOfSupply)}</p> : null}
      <hr />
      {t.lines.map((l, i) => (
        <div className="it" key={i}>
          <div className="row"><span>{l.name}</span><span>{formatMoney(l.total)}</span></div>
          <div className="row"><span>{formatQty(l.qty)} {l.unit} × {formatMoney(l.rate)}{l.discount > 0 ? ` − ${formatMoney(l.discount)}` : ""}</span>{gstDoc ? <span>GST {l.gstRate}%</span> : <span />}</div>
        </div>
      ))}
      <hr />
      {t.discount > 0 ? <div className="row"><span>Discount</span><span>− {formatMoney(t.discount)}</span></div> : null}
      {gstDoc ? <div className="row"><span>Taxable</span><span>{formatMoney(t.taxable)}</span></div> : null}
      {gstDoc && data.isIntra && t.cgst > 0 ? (<><div className="row"><span>CGST</span><span>{formatMoney(t.cgst)}</span></div><div className="row"><span>{sg}</span><span>{formatMoney(t.sgst)}</span></div></>) : null}
      {gstDoc && !data.isIntra && t.igst > 0 ? <div className="row"><span>IGST</span><span>{formatMoney(t.igst)}</span></div> : null}
      {t.roundOff !== 0 ? <div className="row"><span>Round off</span><span>{formatMoney(t.roundOff)}</span></div> : null}
      <div className="row big"><span>TOTAL</span><span>{money(t.grand)}</span></div>
      {paid > 0 ? <div className="row"><span>Paid {data.paymentMethod ? `(${paymentMethodLabel(data.paymentMethod)})` : ""}</span><span>{formatMoney(paid)}</span></div> : null}
      {balance > 0 && paid > 0 ? <div className="row"><span>Balance</span><span>{formatMoney(balance)}</span></div> : null}
      {d.showWords ? <p style={{ marginTop: 4 }}>{amountInWords(t.grand)}</p> : null}
      {d.showQr && qr && balance > 0 ? (<>{/* eslint-disable-next-line @next/next/no-img-element */}<img className="qr" src={qr} alt="UPI QR" /><p className="c">Scan to pay by UPI</p></>) : null}
      <hr />
      {d.showNotes && data.notes.trim() ? <p className="pre">{data.notes}</p> : null}
      <p className="c">{d.footerText || "Thank you! Visit again."}</p>
    </article>
  );
}
