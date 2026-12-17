import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { timeout, type Creds, type GatewayAdapter } from "./types";

// Paytm's checksum: sha256(params|salt)+salt, AES-128-CBC encrypted with the merchant key (16 chars) and a fixed IV.
const IV = "@@@@&&&&####$$$$";
const host = (c: Creds) => (c.mode === "live" ? "https://securegw.paytm.in" : "https://securegw-stage.paytm.in");
const website = (c: Creds) => c.extra.website || (c.mode === "live" ? "DEFAULT" : "WEBSTAGING");

function enc(text: string, key: string) {
  const c = createCipheriv("aes-128-cbc", key, IV);
  return Buffer.concat([c.update(text, "utf8"), c.final()]).toString("base64");
}
function dec(text: string, key: string) {
  const d = createDecipheriv("aes-128-cbc", key, IV);
  return Buffer.concat([d.update(Buffer.from(text, "base64")), d.final()]).toString("utf8");
}
const paramString = (p: Record<string, unknown>) =>
  Object.keys(p).filter((k) => k !== "CHECKSUMHASH").sort().map((k) => { const v = p[k]; return v == null || String(v).toLowerCase() === "null" ? "" : String(v); }).join("|");

export function paytmSign(body: string | Record<string, unknown>, key: string): string {
  const str = typeof body === "string" ? body : paramString(body);
  const salt = randomBytes(2).toString("hex");
  return enc(createHash("sha256").update(`${str}|${salt}`).digest("hex") + salt, key);
}
export function paytmCheck(body: string | Record<string, unknown>, key: string, sig: string): boolean {
  try {
    const str = typeof body === "string" ? body : paramString(body);
    const plain = dec(sig, key);
    const salt = plain.slice(-4);
    if (!key) return false;
    const want = Buffer.from(createHash("sha256").update(`${str}|${salt}`).digest("hex") + salt);
    const got = Buffer.from(plain);
    return want.length === got.length && timingSafeEqual(want, got);
  } catch {
    return false;
  }
}

async function call(c: Creds, path: string, body: Record<string, unknown>) {
  const res = await fetch(`${host(c)}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ body, head: { signature: paytmSign(JSON.stringify(body), c.secret) } }),
    signal: timeout(),
  });
  return (await res.json().catch(() => ({}))) as { body?: { resultInfo?: { resultStatus?: string; resultMsg?: string }; txnToken?: string } };
}

export const paytm: GatewayAdapter = {
  async createOrder(c, i) {
    const orderId = `${i.ref}-${randomBytes(3).toString("hex")}`.replace(/[^\w-]/g, "").slice(0, 50);
    const j = await call(c, `/theia/api/v1/initiateTransaction?mid=${encodeURIComponent(c.keyId)}&orderId=${encodeURIComponent(orderId)}`, {
      requestType: "Payment", mid: c.keyId, websiteName: website(c), orderId,
      txnAmount: { value: i.amount.toFixed(2), currency: "INR" },
      userInfo: { custId: (i.customer?.id ?? "guest").replace(/\W/g, "").slice(0, 60) || "guest" },
      callbackUrl: i.returnUrl,
    });
    const token = j.body?.txnToken;
    if (j.body?.resultInfo?.resultStatus !== "S" || !token) throw new Error(`Paytm refused the order${j.body?.resultInfo?.resultMsg ? `: ${j.body.resultInfo.resultMsg}` : "."}`);
    return { gatewayOrderId: orderId, publicKey: token, amount: i.amount, currency: "INR", client: { mid: c.keyId, orderId, txnToken: token, amount: i.amount.toFixed(2), host: host(c) } };
  },

  async verifyPayment(c, orderId, p) {
    // A browser callback with CHECKSUMHASH can be verified locally; either way confirm with Paytm's status API.
    if (p.CHECKSUMHASH && !paytmCheck(p, c.secret, p.CHECKSUMHASH)) return { ok: false, error: "Payment checksum did not match." };
    try {
      const j = await call(c, "/v3/order/status", { mid: c.keyId, orderId });
      return j.body?.resultInfo?.resultStatus === "TXN_SUCCESS" ? { ok: true, orderId } : { ok: false, error: "Payment not completed yet." };
    } catch {
      return { ok: false, error: "Couldn't reach Paytm." };
    }
  },

  // Creates a ₹1 initiate-transaction on the test/live host; nothing is charged until a customer pays it.
  async verifyKeys(c) {
    if (c.secret.length !== 16) return { status: "invalid", message: "A Paytm merchant key is exactly 16 characters." };
    try {
      const orderId = `SKYCHK${Date.now()}`;
      const j = await call(c, `/theia/api/v1/initiateTransaction?mid=${encodeURIComponent(c.keyId)}&orderId=${orderId}`, {
        requestType: "Payment", mid: c.keyId, websiteName: website(c), orderId, txnAmount: { value: "1.00", currency: "INR" }, userInfo: { custId: "sky-check" },
        callbackUrl: `${host(c)}/theia/paytmCallback?ORDER_ID=${orderId}`,
      });
      const st = j.body?.resultInfo?.resultStatus;
      if (st === "S") return { status: "verified", message: "Paytm accepted your keys." };
      if (st) return { status: "invalid", message: `Paytm said: ${j.body?.resultInfo?.resultMsg ?? "keys not accepted"}.` };
      return { status: "unverified", message: "Paytm gave no answer; saved but not verified." };
    } catch {
      return { status: "unverified", message: "Couldn't reach Paytm right now; saved but not verified." };
    }
  },

  // Paytm posts form fields (with CHECKSUMHASH) or JSON.
  verifyWebhook(c, raw, h) {
    let p: Record<string, string> = {};
    try {
      p = (h.get("content-type") ?? "").includes("json") ? (JSON.parse(raw) as Record<string, string>) : Object.fromEntries(new URLSearchParams(raw));
    } catch {
      return { ok: false };
    }
    if (!p.CHECKSUMHASH || !paytmCheck(p, c.secret, p.CHECKSUMHASH)) return { ok: false };
    return { ok: true, orderId: p.ORDERID, paymentId: p.TXNID, paid: p.STATUS === "TXN_SUCCESS", failed: p.STATUS === "TXN_FAILURE" };
  },
};
