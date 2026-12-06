import "server-only";
import { one, query } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { toNumber } from "@/lib/format";
import { pickRate, same, type ProfileRow, type RateRow, type RegionRow } from "@/features/orders/pricing";
import { moqOf, SELLER_ID_SQL, SELLER_JOINS, SELLER_ROLE_SQL, CHANNEL_JOIN, CHANNEL_SQL } from "./channels";

// "Check delivery" on the product page: pincode → state (India Post first digits), then the seller's own rules
// (seller_product_regions = where it's delivered, seller_shipping_rates / seller_profiles = courier charge + ETA).
// The city isn't known from a pincode, so city-level rules are reported as "selected cities".

const THREE: Record<string, string> = {
  "160": "Chandigarh", "194": "Ladakh", "244": "Uttarakhand", "245": "Uttarakhand", "246": "Uttarakhand", "247": "Uttarakhand", "248": "Uttarakhand", "249": "Uttarakhand",
  "263": "Uttarakhand", "403": "Goa", "396": "Gujarat", "605": "Puducherry", "673": "Kerala", "682": "Lakshadweep", "737": "Sikkim", "744": "Andaman and Nicobar Islands",
  "790": "Arunachal Pradesh", "791": "Arunachal Pradesh", "792": "Arunachal Pradesh", "793": "Meghalaya", "794": "Meghalaya", "795": "Manipur", "796": "Mizoram",
  "797": "Nagaland", "798": "Nagaland", "799": "Tripura", "814": "Jharkhand", "815": "Jharkhand", "816": "Jharkhand", "825": "Jharkhand", "826": "Jharkhand",
  "827": "Jharkhand", "828": "Jharkhand", "829": "Jharkhand", "831": "Jharkhand", "832": "Jharkhand", "833": "Jharkhand", "834": "Jharkhand", "835": "Jharkhand",
};
const TWO: Record<string, string> = {
  "11": "Delhi", "12": "Haryana", "13": "Haryana", "14": "Punjab", "15": "Punjab", "16": "Punjab", "17": "Himachal Pradesh", "18": "Jammu and Kashmir", "19": "Jammu and Kashmir",
  "20": "Uttar Pradesh", "21": "Uttar Pradesh", "22": "Uttar Pradesh", "23": "Uttar Pradesh", "24": "Uttar Pradesh", "25": "Uttar Pradesh", "26": "Uttar Pradesh", "27": "Uttar Pradesh", "28": "Uttar Pradesh",
  "30": "Rajasthan", "31": "Rajasthan", "32": "Rajasthan", "33": "Rajasthan", "34": "Rajasthan", "36": "Gujarat", "37": "Gujarat", "38": "Gujarat", "39": "Gujarat",
  "40": "Maharashtra", "41": "Maharashtra", "42": "Maharashtra", "43": "Maharashtra", "44": "Maharashtra", "45": "Madhya Pradesh", "46": "Madhya Pradesh", "47": "Madhya Pradesh", "48": "Madhya Pradesh",
  "49": "Chhattisgarh", "50": "Telangana", "51": "Andhra Pradesh", "52": "Andhra Pradesh", "53": "Andhra Pradesh", "56": "Karnataka", "57": "Karnataka", "58": "Karnataka", "59": "Karnataka",
  "60": "Tamil Nadu", "61": "Tamil Nadu", "62": "Tamil Nadu", "63": "Tamil Nadu", "64": "Tamil Nadu", "67": "Kerala", "68": "Kerala", "69": "Kerala",
  "70": "West Bengal", "71": "West Bengal", "72": "West Bengal", "73": "West Bengal", "74": "West Bengal", "75": "Odisha", "76": "Odisha", "77": "Odisha", "78": "Assam",
  "80": "Bihar", "81": "Bihar", "82": "Bihar", "83": "Jharkhand", "84": "Bihar", "85": "Bihar",
};
const METROS = ["11", "40", "41", "56", "60", "70", "50", "38", "30", "12", "20", "42"];

export function stateFromPincode(pin: string): string | null {
  if (!/^[1-8]\d{5}$/.test(pin)) return null;
  return THREE[pin.slice(0, 3)] ?? TWO[pin.slice(0, 2)] ?? null;
}

export type DeliveryResult = {
  ok: boolean;
  state: string | null;
  deliverable: "yes" | "no" | "cities"; // cities = only some cities of that state
  charge: number; // courier charge for one unit (before free-over)
  freeOver: number | null;
  free: boolean;
  etaDays: number;
  text: string;
  cod: boolean;
};

type Row = { id: number; price: string; delivery_free: number; stock: string; seller_role: string; seller_id: number; channel: string; moq: number | null };

export async function deliveryFor(productId: number, pin: string): Promise<DeliveryResult> {
  const bad = (text: string): DeliveryResult => ({ ok: false, state: null, deliverable: "no", charge: 0, freeOver: null, free: false, etaDays: 0, text, cod: false });
  const state = stateFromPincode(pin);
  if (!state) return bad("Enter a valid 6-digit pincode.");
  const p = await one<Row>(
    `SELECT p.id, p.price, p.delivery_free, p.stock, ${SELLER_ROLE_SQL} AS seller_role, ${SELLER_ID_SQL} AS seller_id, ${CHANNEL_SQL} AS channel, pc.moq
     FROM product_list p ${SELLER_JOINS} ${CHANNEL_JOIN} WHERE p.id = ? AND p.delete_flag = 0`,
    [productId],
  );
  if (!p) return bad("This product isn't available.");
  const price = toNumber(p.price) * moqOf(p.channel, p.moq);
  const settings = await getSettings();
  const dest = { state, city: "" };
  const metro = METROS.includes(pin.slice(0, 2));

  let deliverable: DeliveryResult["deliverable"] = "yes";
  let charge = toNumber(settings.flat_shipping || 79);
  let freeOver: number | null = toNumber(settings.free_shipping_over || 999);
  let etaDays = metro ? 2 : ["1", "2", "3", "4", "5", "6"].includes(pin[0]!) ? 4 : 6;

  if (p.seller_role === "vendor" || p.seller_role === "retailer") {
    const args = [p.seller_role, p.seller_id];
    const [rates, regions, prof] = await Promise.all([
      query<RateRow>("SELECT seller_role, seller_id, product_id, state, city, charge, free_over, eta_days FROM seller_shipping_rates WHERE seller_role = ? AND seller_id = ?", args),
      query<RegionRow>("SELECT seller_role, seller_id, product_id, state, city FROM seller_product_regions WHERE seller_role = ? AND seller_id = ?", args),
      one<ProfileRow>("SELECT seller_role, seller_id, default_courier_charge, free_shipping_over, default_eta_days FROM seller_profiles WHERE seller_role = ? AND seller_id = ?", args),
    ]);
    const own = regions.filter((r) => r.product_id === p.id);
    const list = own.length ? own : regions.filter((r) => r.product_id === null);
    if (list.length) {
      const inState = list.filter((r) => same(r.state, state));
      deliverable = !inState.length ? "no" : inState.some((r) => !r.city) ? "yes" : "cities";
    }
    const picked = pickRate(rates, p.id, dest);
    if (picked) {
      charge = toNumber(picked.rate.charge);
      freeOver = picked.rate.free_over === null ? null : toNumber(picked.rate.free_over);
      etaDays = picked.rate.eta_days ?? prof?.default_eta_days ?? etaDays;
    } else {
      charge = prof ? toNumber(prof.default_courier_charge) : 60;
      freeOver = prof ? (prof.free_shipping_over === null ? null : toNumber(prof.free_shipping_over)) : 999;
      etaDays = prof?.default_eta_days ?? 5;
    }
  }
  const free = Number(p.delivery_free) === 1 || charge === 0 || (freeOver !== null && price >= freeOver);
  const when = new Date(Date.now() + etaDays * 86_400_000).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
  const stock = Math.floor(toNumber(p.stock));
  const text =
    deliverable === "no"
      ? `Sorry — the seller doesn't deliver to ${state} yet.`
      : stock <= 0
        ? "Out of stock right now."
        : `${deliverable === "cities" ? `Delivered to selected cities in ${state} — we confirm your city at checkout. ` : ""}Delivery by ${when}.`;
  return { ok: deliverable !== "no" && stock > 0, state, deliverable, charge, freeOver, free, etaDays, text, cod: true };
}
