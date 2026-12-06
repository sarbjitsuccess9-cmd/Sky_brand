import type { Cell, Col, ReportDoc, Section } from "./reportTypes";

// CSV + Excel-compatible exports without any dependency. Pure — safe in client and server code.

/** RFC 4180 escaping, plus a leading apostrophe on text that a spreadsheet would run as a formula (=, +, -, @). */
export function csvCell(v: Cell, kind?: Col["kind"]): string {
  if (v === null || v === undefined || v === "") return "";
  if (typeof v === "number") return Number.isInteger(v) || kind === "num" ? String(v) : v.toFixed(2);
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const line = (cells: Cell[], cols?: Col[]) => cells.map((c, i) => csvCell(c, cols?.[i]?.kind)).join(",");

export function sectionsToCsv(title: string, sub: string, sections: Section[], notes: string[] = []): string {
  const out: string[] = [line([title]), line([sub]), ""];
  for (const s of sections) {
    out.push(line([s.title]));
    out.push(line(s.columns.map((c) => c.label)));
    for (const r of s.rows) out.push(line(r, s.columns));
    if (s.totals) out.push(line(s.totals, s.columns));
    out.push("");
  }
  for (const n of notes) out.push(line([n]));
  // BOM so Excel opens ₹ and names in UTF-8 correctly; CRLF per RFC 4180.
  return `﻿${out.join("\r\n")}\r\n`;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
function htmlCell(v: Cell, c: Col | undefined, tag: "td" | "th"): string {
  const right = c?.align === "right" || typeof v === "number";
  if (typeof v === "number") return `<${tag} style="text-align:right;mso-number-format:'${c?.kind === "num" || c?.kind === "pct" ? "General" : "0.00"}'">${v}</${tag}>`;
  // text columns forced to text so GSTINs / invoice numbers / dates are never "helpfully" converted
  return `<${tag} style="${right ? "text-align:right;" : ""}mso-number-format:'\\@'">${esc(String(v ?? ""))}</${tag}>`;
}

/** Excel opens this HTML as a workbook (.xls). One table per section, bold headers, totals row. */
export function sectionsToXls(title: string, sub: string, sections: Section[], notes: string[] = []): string {
  const parts = sections.map((s) => {
    const head = `<tr>${s.columns.map((c) => `<th style="background:#e8eefc;border:1px solid #bbb">${esc(c.label)}</th>`).join("")}</tr>`;
    const body = s.rows.map((r) => `<tr>${r.map((v, i) => htmlCell(v, s.columns[i], "td")).join("")}</tr>`).join("");
    const tot = s.totals ? `<tr style="font-weight:bold">${s.totals.map((v, i) => htmlCell(v, s.columns[i], "td")).join("")}</tr>` : "";
    return `<table border="1" cellspacing="0"><caption style="text-align:left;font-weight:bold;font-size:14pt">${esc(s.title)}</caption>${head}${body}${tot}</table><br/>`;
  });
  return `<html xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8"/><!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>${esc(title.slice(0, 28))}</x:Name></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]--></head><body><h2>${esc(title)}</h2><p>${esc(sub)}</p>${parts.join("")}${notes.map((n) => `<p>${esc(n)}</p>`).join("")}</body></html>`;
}

export const reportCsv = (d: ReportDoc) => sectionsToCsv(d.title, d.periodLabel, d.sections, d.notes);
export const reportXls = (d: ReportDoc) => sectionsToXls(d.title, d.periodLabel, d.sections, d.notes);
export const exportName = (base: string, ext: "csv" | "xls") => `${base.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase()}-${new Date().toISOString().slice(0, 10)}.${ext}`;
