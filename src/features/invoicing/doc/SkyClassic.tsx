import type { ReactNode } from "react";
import { Globe, MapPin, Phone } from "lucide-react";
import { amountInWords, formatMoney, formatQty, paymentStatusFor } from "../money";
import { sgstLabel, stateByCode } from "../gst";
import { DOC_TYPES, type DocData, type LineCalc } from "../types";
import { SKY_CSS } from "./css";

// 'sky-classic' — the owner's original admin invoice (legacy invoice PDF page) ported 1:1: same markup, CSS values, grid and dimensions.
// Differences (all documented in docs/modules/invoicing.md): IGST label only for inter-state (CGST + SGST rows for intra-state),
// <span2>/<span3> are <span-2>/<span-3>, FontAwesome icons are Lucide icons, the document title follows the bill type,
// and long item lists continue on extra pages. Fonts: see doc/skyFonts.ts.

const S2 = "span-2" as unknown as "span";
const S3 = "span-3" as unknown as "span";
const LTR = { direction: "ltr", unicodeBidi: "isolate" } as const; // the legacy page printed these right-to-left, which scrambled "06.Dec.2026"
const fs = (t: string, w: number) => Math.max(7, Math.min(11, Math.floor((w / (t.length * 0.5)) * 10) / 10)); // keep long figures inside the fixed legacy columns
const rs = (n: number) => `Rs.${formatMoney(n)}`;
const dotDate = (iso: string) => {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return "";
  return `${String(d.getDate()).padStart(2, "0")}.${d.toLocaleString("en-GB", { month: "short" })}.${d.getFullYear()}`;
};

const SINGLE_PAGE_MAX = 4; // rows that still fit on one page together with the totals and the bank block
const FIRST_PAGE_ROWS = 14; // rows on page 1 when the bill continues (no footer there)
const CONT_PAGE_ROWS = 30;
const LAST_PAGE_ROWS = 6;

/** How many rows go on each page. The last page always carries the totals, bank block and signature. */
function paginate(n: number): number[] {
  if (n <= SINGLE_PAGE_MAX) return [n];
  const last = Math.min(LAST_PAGE_ROWS, Math.floor(n / 2));
  let rest = n - last;
  const pages = [Math.min(FIRST_PAGE_ROWS, rest)];
  rest -= pages[0]!;
  while (rest > 0) {
    const t = Math.min(CONT_PAGE_ROWS, rest);
    pages.push(t);
    rest -= t;
  }
  pages.push(last);
  return pages;
}

export function SkyClassic({ data, skyFonts }: { data: DocData; skyFonts?: boolean }) {
  const s = data.seller;
  const t = data.totals;
  const T = DOC_TYPES[data.docType];
  const paid = data.status === "draft" ? 0 : data.paidAmount;
  const isPaid = data.status === "issued" ? paymentStatusFor(paid, t.grand) === "paid" : data.paymentStatus === "paid";
  const lines = t.lines;
  const counts = paginate(lines.length);
  const sg = sgstLabel(s.stateCode);
  const cust = data.customer;
  const pm = data.paymentMethod;
  const pos = stateByCode(data.placeOfSupply);
  const stampLabel = data.status === "draft" ? "DRAFT" : data.status === "cancelled" ? "CANCELLED" : "";
  let offset = 0;
  const sd = (on: boolean) => (on ? { background: "white" } : undefined);

  return (
    <>
      <style href="skc-css" precedence="default">{SKY_CSS}</style>
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600&display=swap" precedence="default" />
      {skyFonts ? (
        <style href="skc-fonts" precedence="default">{`@font-face{font-family:"Samsung Sharp Sans";src:url("/fonts/invoice/samsungsharpsans.otf") format("opentype");font-weight:normal;font-style:normal}@font-face{font-family:"SamsungOne";src:url("/fonts/invoice/SamsungOne-400.ttf") format("truetype");font-weight:400;font-style:normal}`}</style>
      ) : null}
      <div className="skc">
        {counts.map((count, pi) => {
          const first = pi === 0;
          const last = pi === counts.length - 1;
          const rows = lines.slice(offset, offset + count);
          const base = offset;
          offset += count;
          return (
            <div className="main-container pg" key={pi}>
              <div className="lb"><img src={s.logo || "/media/invoice/watermark.svg"} alt="" /></div>
              {stampLabel && first ? <div className="stamp">{stampLabel}</div> : null}
              {first ? (
                <div className="bg-container">
                  <div className="part">
                    <div className="icon-container">
                      <div className="cnt">
                        <div className="c_detail">
                          <div className="round"><MapPin size={14} /></div>
                          <span>{s.address}</span>
                        </div>
                        <div className="c_detail">
                          <div className="round"><Phone size={14} /></div><span>{s.phone}</span>
                        </div>
                        <div className="c_detail">
                          <div className="round"><Globe size={14} /></div><span>{s.website}</span>
                        </div>
                      </div>
                    </div>
                    <div className="fr_detail">
                      <S2 style={{ fontSize: 14 }}>{T.title}</S2><br /><br />
                      <S3 style={{ fontSize: 14 }}>Invoice To</S3><br />
                      <S2 style={{ fontSize: 27 }}>{cust.name || "Walk-in customer"}</S2><br />
                      <span style={{ fontSize: 12 }}>{cust.billing}</span><br /><br />
                      <div className="cx_detail">
                        <div className="det1">
                          <S2>{data.docType === "kacha" || (!cust.gstin && cust.pan) ? "PAN: " : "GSTIN: "}</S2><span>{cust.gstin || cust.pan}</span><br /><br /><br />
                          <S2>Mobile: </S2><span>{cust.mobile}</span>
                        </div>
                        <div className="det2">
                          <S2>Shipping Address: </S2><span>{cust.shipping || cust.billing}</span><br /><br />
                          <S2>Place of Supply: </S2><span>{pos ? `${pos.name} (${pos.code})` : ""}</span>
                        </div>
                      </div>
                      <div className="logo">
                        {s.logo ? <img src={s.logo} alt="" style={{ filter: "none" }} /> : (
                          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                            <img src="/media/brand/mark.svg" alt="" style={{ width: 40, filter: "none" }} />
                            <div><S2 style={{ fontSize: 26, fontWeight: 700, lineHeight: 1.05 }}>{(s.businessName || "").toUpperCase()}</S2><br /><span style={{ fontSize: 8, letterSpacing: "0.2em" }}>ONE WORLD. MANY POSSIBILITIES.</span></div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="part" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
                    <div className="inv1">
                      <S3 style={{ fontSize: 12 }}>Invoice From</S3><br />
                      <S2 style={{ fontSize: 29 }}>{s.businessName}</S2><br />
                      <div style={{ fontSize: 11 }}><S2>GSTIN:</S2><span>{s.gstin}</span></div><br /><br />
                      <div style={{ fontSize: 10, display: "flex", flexDirection: "row-reverse", justifyContent: "space-between" }}>
                        <S2>.Invoice No</S2> <span style={LTR}>{data.invoiceNo || "DRAFT"}</span>
                      </div>
                      <div style={{ fontSize: 10, display: "flex", flexDirection: "row-reverse", justifyContent: "space-between" }}>
                        <S2>Invoice Date</S2> <span style={LTR}>{dotDate(data.invoiceDate)}</span>
                      </div>
                    </div>
                    <div className="inv2">
                      <S2 style={{ fontSize: 18 }}>Payment Method</S2>
                      <PayRow label="Credit/debit Cards" on={pm === "card"} mt={5} sd={sd} />
                      <PayRow label="UPI" on={pm === "upi"} mt={11} sd={sd} />
                      <PayRow label="Pay Later (BNPL)" on={pm === "later"} mt={11} sd={sd} />
                      {pm && !["card", "upi", "later"].includes(pm) ? <PayRow label={{ cash: "Cash", bank: "Bank transfer", cheque: "Cheque", credit: "Credit" }[pm] ?? pm} on mt={11} sd={sd} /> : null}
                    </div>
                  </div>
                </div>
              ) : null}

              <div className={`billing${first ? "" : " cont"}`}>
                <div className="biltop">
                  <div className="border1" />
                  <div className="biltop-text">
                    <S2>#</S2><span>ITEM NAME</span> <span>HSN/SAC</span><span>QUANTITY</span><span>UNIT</span><span>PRICE</span><span>GST</span><span>AMOUNT</span>
                  </div>
                  <div className="border2" />
                </div>

                {rows.map((l, i) => <Row key={base + i} l={l} n={base + i + 1} />)}

                {last ? (
                  <>
                    <div className="bill_total">
                      <span></span>
                      <S2>Total</S2>
                      <S2 style={{ justifySelf: "anchor-center" }}>{formatQty(t.qty)}</S2>
                      <span></span>
                      <S2 style={{ justifySelf: "right" }}>{rs(t.cgst + t.sgst + t.igst)}</S2>
                      <S2 style={{ justifySelf: "right" }}>{rs(t.taxable)}</S2>
                    </div>

                    <div className="total_amount">
                      <div className="in_words">
                        <S2 style={{ fontSize: 10 }}>TOTAL AMOUNT IN WORDS</S2><br />
                        <div className="underline" />
                        <span style={{ fontSize: 13 }}>{amountInWords(t.grand)}</span><br /><br />
                        <div className="r_p">
                          <div className="r"><div className="ti" style={isPaid ? { background: "#0a2351" } : undefined} /><S2> RECEIVED</S2></div>
                          <div className="r"><div className="ti" style={!isPaid ? { background: "#0a2351" } : undefined} /><S2> PENDING</S2></div>
                        </div>
                      </div>

                      <div className="sub_total">
                        <div className="sub">
                          <S2>Sub Total</S2><span>{rs(t.taxable)}</span>
                          {data.isIntra && T.gst && s.gstRegistered ? (
                            <>
                              <S2>CGST</S2><span>{rs(t.cgst)}</span>
                              <S2>{sg}</S2><span>{rs(t.sgst)}</span>
                            </>
                          ) : (
                            <>
                              <S2>IGST</S2><span>{rs(t.igst)}</span>
                            </>
                          )}
                          {t.cess > 0 ? (<><S2>Cess</S2><span>{rs(t.cess)}</span></>) : null}
                          {t.roundOff !== 0 ? (<><S2>Round off</S2><span>{rs(t.roundOff)}</span></>) : null}
                        </div>
                        <div className="subtt">
                          <S2 style={{ fontSize: 14, marginLeft: 9 }}>TOTAL</S2>
                          <S2 style={{ fontSize: 20, marginRight: 10, zIndex: 2 }}>{rs(t.grand)}</S2>
                          <div className="vel" />
                        </div>
                      </div>
                    </div>
                  </>
                ) : null}
              </div>

              {last ? (
                <div className="b">
                  <div className="bl">
                    <div className="bd"><S2>Bank Details</S2></div>
                    <div className="bds">
                      <div className="bd1"><span>NAME</span><span>{s.bankName}</span></div>
                      <div className="bd1"><span>BRANCH</span><span>{s.bankBranch}</span></div>
                      <div className="bd1"><span>ACC Number</span><span>{s.bankAccount}</span></div>
                      <div className="bd1"><span>IFSC</span><span>{s.bankIfsc}</span></div>
                      <div className="bd1"><S2>UPI ID</S2><S2>{s.upiId || "N/A"}</S2></div>
                    </div>
                    <div className="t_c">
                      <S2 style={{ fontSize: 13 }}>Terms &amp; Conditions</S2><br />
                      <div className="underline" />
                      <div className="td"><span>{data.terms}</span></div>
                    </div>
                  </div>
                  <div className="br">
                    <span style={{ fontSize: 11 }}>This is a system-generated invoice<br />and does not require a signature.</span><br /><br />
                    <div className="underline-big" />
                    <S2 style={{ fontSize: 12 }}>Authorized Signatory</S2><br /><br />
                    <span style={{ fontSize: 8 }}>Certified That the particulars given above are true and correct</span>
                  </div>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </>
  );
}

function PayRow({ label, on, mt, sd }: { label: string; on: boolean; mt: number; sd: (on: boolean) => { background: string } | undefined }): ReactNode {
  return (
    <div style={{ display: "flex", flexDirection: "row-reverse", alignItems: "center", fontSize: 11, justifySelf: "right", marginTop: mt }}>
      <span>{label}</span>
      <div className="box_dark" style={sd(on)} />
    </div>
  );
}

function Row({ l, n }: { l: LineCalc; n: number }) {
  const gst = l.cgst + l.sgst + l.igst;
  return (
    <div className="row">
      <div className="cell" style={{ textAlign: "center" }}>{n}</div>
      <div className="cell">{l.name}{l.discount > 0 ? <small>Discount {l.discType === "pct" ? `${l.discValue}%` : rs(l.discount)}</small> : null}</div>
      <div className="cell">{l.hsn}</div>
      <div className="cell" style={{ textAlign: "center" }}>{formatQty(l.qty)}</div>
      <div className="cell" style={{ textAlign: "center" }}>{l.unit.charAt(0).toUpperCase() + l.unit.slice(1)}</div>
      <div className="cell" style={{ textAlign: "right", fontSize: fs(rs(l.rate), 53) }}>{rs(l.rate)}</div>
      <div className="cell" style={{ textAlign: "right", fontSize: 11 }}>@{l.gstRate}% ({formatMoney(gst)})</div>
      <div className="cell" style={{ textAlign: "right", fontSize: fs(rs(l.taxable), 78) }}>{rs(l.taxable)}</div>
    </div>
  );
}
