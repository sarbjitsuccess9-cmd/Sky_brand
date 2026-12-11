// Tiny CSV reader/writer (RFC 4180 quoting). Client-safe.

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let q = false;
  const src = text.replace(/^﻿/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!;
    if (q) {
      if (c === '"') {
        if (src[i + 1] === '"') { cell += '"'; i++; } else q = false;
      } else cell += c;
    } else if (c === '"') q = true;
    else if (c === "," || c === "\t" || c === ";") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((x) => x.trim() !== "")) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim() !== "")) rows.push(row);
  return rows.map((r) => r.map((x) => x.trim()));
}

/** Rows keyed by lower-cased header name; header aliases map onto canonical names. */
export function parseCsvObjects(text: string, aliases: Record<string, string[]>): { rows: Record<string, string>[]; missing: string[] } {
  const all = parseCsv(text);
  if (!all.length) return { rows: [], missing: Object.keys(aliases) };
  const head = all[0]!.map((h) => h.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, ""));
  const idx: Record<string, number> = {};
  for (const [canon, names] of Object.entries(aliases)) {
    const i = head.findIndex((h) => h === canon || names.includes(h));
    if (i >= 0) idx[canon] = i;
  }
  const missing = Object.keys(aliases).filter((k) => idx[k] === undefined && k === Object.keys(aliases)[0]);
  const rows = all.slice(1).map((r) => Object.fromEntries(Object.entries(idx).map(([k, i]) => [k, r[i] ?? ""])));
  return { rows, missing };
}

const cell = (v: unknown) => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n\r]/.test(s) || /^[=+\-@]/.test(s) ? `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"` : s;
};
export function toCsv(head: string[], rows: unknown[][]): string {
  return [head.join(","), ...rows.map((r) => r.map(cell).join(","))].join("\n");
}
