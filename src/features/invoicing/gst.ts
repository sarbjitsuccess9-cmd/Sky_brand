// Pure GST helpers (safe in client and server code): states/UTs with GST codes, GSTIN + PAN validation,
// place-of-supply and intra/inter-state decisions. No network lookups — everything is checked locally.

export type GstState = { code: string; name: string; short: string; ut?: boolean; legacy?: boolean };

export const GST_STATES: GstState[] = [
  { code: "01", name: "Jammu & Kashmir", short: "JK" },
  { code: "02", name: "Himachal Pradesh", short: "HP" },
  { code: "03", name: "Punjab", short: "PB" },
  { code: "04", name: "Chandigarh", short: "CH", ut: true },
  { code: "05", name: "Uttarakhand", short: "UK" },
  { code: "06", name: "Haryana", short: "HR" },
  { code: "07", name: "Delhi", short: "DL" },
  { code: "08", name: "Rajasthan", short: "RJ" },
  { code: "09", name: "Uttar Pradesh", short: "UP" },
  { code: "10", name: "Bihar", short: "BR" },
  { code: "11", name: "Sikkim", short: "SK" },
  { code: "12", name: "Arunachal Pradesh", short: "AR" },
  { code: "13", name: "Nagaland", short: "NL" },
  { code: "14", name: "Manipur", short: "MN" },
  { code: "15", name: "Mizoram", short: "MZ" },
  { code: "16", name: "Tripura", short: "TR" },
  { code: "17", name: "Meghalaya", short: "ML" },
  { code: "18", name: "Assam", short: "AS" },
  { code: "19", name: "West Bengal", short: "WB" },
  { code: "20", name: "Jharkhand", short: "JH" },
  { code: "21", name: "Odisha", short: "OD" },
  { code: "22", name: "Chhattisgarh", short: "CG" },
  { code: "23", name: "Madhya Pradesh", short: "MP" },
  { code: "24", name: "Gujarat", short: "GJ" },
  { code: "25", name: "Daman & Diu (old code)", short: "DD", ut: true, legacy: true },
  { code: "26", name: "Dadra & Nagar Haveli and Daman & Diu", short: "DN", ut: true },
  { code: "27", name: "Maharashtra", short: "MH" },
  { code: "28", name: "Andhra Pradesh (old code)", short: "AP", legacy: true },
  { code: "29", name: "Karnataka", short: "KA" },
  { code: "30", name: "Goa", short: "GA" },
  { code: "31", name: "Lakshadweep", short: "LD", ut: true },
  { code: "32", name: "Kerala", short: "KL" },
  { code: "33", name: "Tamil Nadu", short: "TN" },
  { code: "34", name: "Puducherry", short: "PY" },
  { code: "35", name: "Andaman & Nicobar Islands", short: "AN", ut: true },
  { code: "36", name: "Telangana", short: "TS" },
  { code: "37", name: "Andhra Pradesh", short: "AP" },
  { code: "38", name: "Ladakh", short: "LA", ut: true },
  { code: "96", name: "Foreign country (export)", short: "EX" },
  { code: "97", name: "Other territory", short: "OT", ut: true },
  { code: "99", name: "Centre jurisdiction", short: "CJ" },
];

const BY_CODE = new Map(GST_STATES.map((s) => [s.code, s]));
/** States shown in pickers (without legacy codes). */
export const PICKABLE_STATES = GST_STATES.filter((s) => !s.legacy);

export const stateByCode = (code: string | null | undefined) => (code ? BY_CODE.get(code) ?? null : null);
export const stateName = (code: string | null | undefined) => stateByCode(code)?.name ?? "";
/** "07 · Delhi" */
export const stateLabel = (code: string | null | undefined) => {
  const s = stateByCode(code);
  return s ? `${s.code} · ${s.name}` : "";
};
/** Case-insensitive state name → code (for matching the free-text business_state column of eb_vendor_list). */
export function stateCodeFromName(name: string | null | undefined): string {
  const n = String(name ?? "").trim().toLowerCase().replace(/&/g, "and");
  if (!n) return "";
  const hit = PICKABLE_STATES.find((s) => s.name.toLowerCase().replace(/&/g, "and") === n || s.short.toLowerCase() === n);
  if (hit) return hit.code;
  const loose = PICKABLE_STATES.find((s) => n.includes(s.name.toLowerCase().replace(/&/g, "and").split(" (")[0]!) || s.name.toLowerCase().replace(/&/g, "and").includes(n));
  return loose?.code ?? "";
}
/** Union territories without a legislature charge UTGST instead of SGST. */
export const sgstLabel = (stateCode: string) => (["04", "25", "26", "31", "35", "38", "97"].includes(stateCode) ? "UTGST" : "SGST");

// ---------- GSTIN ----------
const CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const GSTIN_RE = /^(\d{2})([A-Z]{5}\d{4}[A-Z])([1-9A-Z])Z([0-9A-Z])$/;
const PAN_RE = /^[A-Z]{5}\d{4}[A-Z]$/;
const PAN_ENTITY = "PCHFATBLJG"; // 4th character of a PAN: Person, Company, HUF, Firm, AOP, Trust, BOI, Local authority, Juridical person, Government

/** Mod-36 check character for the first 14 characters of a GSTIN. */
export function gstinCheckChar(first14: string): string {
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const v = CHARS.indexOf(first14[i]!);
    if (v < 0) return "";
    const p = v * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(p / 36) + (p % 36);
  }
  return CHARS[(36 - (sum % 36)) % 36]!;
}

export type GstinCheck = { ok: boolean; error?: string; stateCode?: string; pan?: string };
export function validateGstin(raw: string): GstinCheck {
  const v = raw.trim().toUpperCase();
  if (!v) return { ok: false, error: "Enter the 15-character GSTIN." };
  if (v.length !== 15) return { ok: false, error: `A GSTIN has 15 characters — this has ${v.length}.` };
  const m = GSTIN_RE.exec(v);
  if (!m) return { ok: false, error: "That doesn't look like a GSTIN (2 digits, PAN, entity digit, Z, check character)." };
  const code = m[1]!;
  if (!BY_CODE.has(code) || code === "96") return { ok: false, error: `State code ${code} isn't a valid GST state code.` };
  if (!PAN_ENTITY.includes(m[2]![3]!)) return { ok: false, error: "The PAN inside this GSTIN has an unknown holder type." };
  if (gstinCheckChar(v.slice(0, 14)) !== v[14]) return { ok: false, error: "The last character doesn't match — please re-check the GSTIN." };
  return { ok: true, stateCode: code, pan: m[2] };
}
export const isValidGstin = (v: string) => validateGstin(v).ok;

export function validatePan(raw: string): { ok: boolean; error?: string } {
  const v = raw.trim().toUpperCase();
  if (!v) return { ok: false, error: "Enter the 10-character PAN." };
  if (!PAN_RE.test(v)) return { ok: false, error: "PAN looks like ABCDE1234F (5 letters, 4 digits, 1 letter)." };
  if (!PAN_ENTITY.includes(v[3]!)) return { ok: false, error: "The 4th letter of a PAN must be P, C, H, F, A, T, B, L, J or G." };
  return { ok: true };
}

/** GSTIN → state code of the first two digits (no validation of the rest). */
export const stateFromGstinPrefix = (gstin: string) => {
  const c = gstin.trim().slice(0, 2);
  return /^\d{2}$/.test(c) && BY_CODE.has(c) ? c : "";
};

/** Intra-state supply (CGST+SGST) when the seller's state equals the place of supply. Export (96) is always IGST. */
export const isIntraState = (sellerState: string, placeOfSupply: string) =>
  Boolean(sellerState) && Boolean(placeOfSupply) && sellerState === placeOfSupply && placeOfSupply !== "96";

// ---------- best-effort state from a free-text address (orders carry no state field) ----------
const PIN_STATE: [number, number, string][] = [
  [24, 24, "05"], [11, 11, "07"], [12, 13, "06"], [14, 16, "03"], [17, 17, "02"], [18, 19, "01"], [20, 28, "09"], [30, 34, "08"], [36, 39, "24"], [40, 44, "27"],
  [45, 48, "23"], [49, 49, "22"], [50, 50, "36"], [51, 53, "37"], [56, 59, "29"], [60, 64, "33"], [67, 69, "32"], [70, 74, "19"], [75, 77, "21"], [78, 78, "18"],
  [80, 80, "10"], [81, 83, "20"], [84, 85, "10"],
];
const CITY_STATE: Record<string, string> = { mumbai: "27", pune: "27", delhi: "07", "new delhi": "07", chennai: "33", bengaluru: "29", bangalore: "29", hyderabad: "36", kolkata: "19", ahmedabad: "24", jaipur: "08", lucknow: "09", noida: "09", gurgaon: "06", gurugram: "06", chandigarh: "04", kochi: "32", goa: "30" };
/** "Adyar, Chennai 600020" → "33". Tries a state name, then a known city, then the PIN-code circle. "" when unknown. */
export function stateFromAddress(addr: string | null | undefined): string {
  const t = String(addr ?? "").toLowerCase();
  if (!t) return "";
  for (const s of PICKABLE_STATES) if (s.code !== "96" && s.code !== "97" && s.code !== "99" && t.includes(s.name.toLowerCase().replace(/ & /g, " and "))) return s.code;
  for (const s of PICKABLE_STATES) if (t.includes(s.name.toLowerCase())) return s.code;
  for (const [c, code] of Object.entries(CITY_STATE)) if (new RegExp(`\\b${c}\\b`).test(t)) return code;
  const pin = /\b(\d{6})\b/.exec(t)?.[1];
  if (pin) {
    const p = Number(pin.slice(0, 2));
    return PIN_STATE.find(([a, b]) => p >= a && p <= b)?.[2] ?? "";
  }
  return "";
}
