// Indian states / UTs as a tile grid (col, row) for the "states covered" map, plus name matching.
// Pure module — used by server queries and client components.
export type StateTile = { code: string; name: string; col: number; row: number };

export const STATE_TILES: StateTile[] = [
  { code: "CH", name: "Chandigarh", col: 2, row: 0 },
  { code: "JK", name: "Jammu & Kashmir", col: 3, row: 0 },
  { code: "LA", name: "Ladakh", col: 4, row: 0 },
  { code: "PB", name: "Punjab", col: 2, row: 1 },
  { code: "HP", name: "Himachal Pradesh", col: 3, row: 1 },
  { code: "UK", name: "Uttarakhand", col: 4, row: 1 },
  { code: "SK", name: "Sikkim", col: 6, row: 1 },
  { code: "AR", name: "Arunachal Pradesh", col: 8, row: 1 },
  { code: "RJ", name: "Rajasthan", col: 1, row: 2 },
  { code: "HR", name: "Haryana", col: 2, row: 2 },
  { code: "DL", name: "Delhi", col: 3, row: 2 },
  { code: "UP", name: "Uttar Pradesh", col: 4, row: 2 },
  { code: "BR", name: "Bihar", col: 5, row: 2 },
  { code: "WB", name: "West Bengal", col: 6, row: 2 },
  { code: "AS", name: "Assam", col: 7, row: 2 },
  { code: "NL", name: "Nagaland", col: 8, row: 2 },
  { code: "GJ", name: "Gujarat", col: 1, row: 3 },
  { code: "MP", name: "Madhya Pradesh", col: 2, row: 3 },
  { code: "CG", name: "Chhattisgarh", col: 4, row: 3 },
  { code: "JH", name: "Jharkhand", col: 5, row: 3 },
  { code: "ML", name: "Meghalaya", col: 7, row: 3 },
  { code: "MN", name: "Manipur", col: 8, row: 3 },
  { code: "DH", name: "Dadra, Nagar Haveli & Daman, Diu", col: 0, row: 4 },
  { code: "MH", name: "Maharashtra", col: 2, row: 4 },
  { code: "TS", name: "Telangana", col: 3, row: 4 },
  { code: "OD", name: "Odisha", col: 5, row: 4 },
  { code: "TR", name: "Tripura", col: 7, row: 4 },
  { code: "MZ", name: "Mizoram", col: 8, row: 4 },
  { code: "GA", name: "Goa", col: 1, row: 5 },
  { code: "KA", name: "Karnataka", col: 2, row: 5 },
  { code: "AP", name: "Andhra Pradesh", col: 3, row: 5 },
  { code: "AN", name: "Andaman & Nicobar", col: 6, row: 5 },
  { code: "LD", name: "Lakshadweep", col: 1, row: 6 },
  { code: "KL", name: "Kerala", col: 2, row: 6 },
  { code: "TN", name: "Tamil Nadu", col: 3, row: 6 },
  { code: "PY", name: "Puducherry", col: 4, row: 6 },
];

const ALIASES: Record<string, string> = {
  "new delhi": "DL", "nct of delhi": "DL", delhi: "DL", "jammu and kashmir": "JK", "j&k": "JK", orissa: "OD", odisha: "OD",
  uttaranchal: "UK", pondicherry: "PY", "tamilnadu": "TN", "andaman and nicobar islands": "AN", "daman and diu": "DH",
  "dadra and nagar haveli": "DH", telengana: "TS",
};

/** State code from free text ("Maharashtra", "MH", "new delhi"…) or null. */
export function stateCode(raw: string | null | undefined): string | null {
  const s = String(raw ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  if (!s) return null;
  const byCode = STATE_TILES.find((t) => t.code.toLowerCase() === s);
  if (byCode) return byCode.code;
  if (ALIASES[s]) return ALIASES[s]!;
  const byName = STATE_TILES.find((t) => t.name.toLowerCase().replace("&", "and") === s.replace("&", "and"));
  return byName?.code ?? null;
}

// Big cities → state, for members who only gave a city at sign-up.
const CITY_STATE: Record<string, string> = {
  mumbai: "MH", pune: "MH", nagpur: "MH", nashik: "MH", thane: "MH", aurangabad: "MH", delhi: "DL", "new delhi": "DL",
  noida: "UP", ghaziabad: "UP", lucknow: "UP", kanpur: "UP", varanasi: "UP", agra: "UP", prayagraj: "UP", meerut: "UP",
  gurgaon: "HR", gurugram: "HR", faridabad: "HR", panipat: "HR", bengaluru: "KA", bangalore: "KA", mysuru: "KA", mysore: "KA",
  mangaluru: "KA", hubli: "KA", chennai: "TN", coimbatore: "TN", madurai: "TN", hyderabad: "TS", warangal: "TS",
  vijayawada: "AP", visakhapatnam: "AP", vizag: "AP", tirupati: "AP", kolkata: "WB", howrah: "WB", siliguri: "WB",
  ahmedabad: "GJ", surat: "GJ", vadodara: "GJ", rajkot: "GJ", jaipur: "RJ", jodhpur: "RJ", udaipur: "RJ", kota: "RJ",
  bhopal: "MP", indore: "MP", gwalior: "MP", jabalpur: "MP", patna: "BR", gaya: "BR", ranchi: "JH", jamshedpur: "JH",
  dhanbad: "JH", bhubaneswar: "OD", cuttack: "OD", raipur: "CG", bilaspur: "CG", chandigarh: "CH", ludhiana: "PB",
  amritsar: "PB", jalandhar: "PB", mohali: "PB", dehradun: "UK", haridwar: "UK", shimla: "HP", srinagar: "JK", jammu: "JK",
  guwahati: "AS", kochi: "KL", thiruvananthapuram: "KL", kozhikode: "KL", panaji: "GA", goa: "GA", shillong: "ML",
  imphal: "MN", agartala: "TR", aizawl: "MZ", gangtok: "SK", leh: "LA", puducherry: "PY",
};

export function stateFromCity(city: string | null | undefined): string | null {
  return CITY_STATE[String(city ?? "").trim().toLowerCase()] ?? null;
}

export const stateName = (code: string | null | undefined) => STATE_TILES.find((t) => t.code === code)?.name ?? code ?? "—";
