// Client-safe gateway metadata + shared types.
export type GatewayId = "razorpay" | "cashfree" | "paytm";
export type GatewayMode = "test" | "live";
export type GatewayStatus = "saved" | "verified" | "invalid";

export type GatewayField = { name: "keyId" | "secret" | "merchantKey" | "website" | "webhookSecret"; label: string; hint?: string; secret?: boolean; optional?: boolean; placeholder?: string };

export const GATEWAYS: { id: GatewayId; name: string; blurb: string; accent: string; keyLabel: string; fields: GatewayField[]; webhookNote: string }[] = [
  {
    id: "razorpay",
    name: "Razorpay",
    blurb: "Cards, UPI, netbanking and wallets. Money goes straight to your Razorpay account.",
    accent: "#2d6bff",
    keyLabel: "Key ID",
    fields: [
      { name: "keyId", label: "Key ID", placeholder: "rzp_test_xxxxxxxxxxxxxx", hint: "Razorpay dashboard → Account & Settings → API keys." },
      { name: "secret", label: "Key secret", secret: true },
      { name: "webhookSecret", label: "Webhook secret", secret: true, optional: true, hint: "The secret you type when you add the webhook below in Razorpay." },
    ],
    webhookNote: "Add this URL in Razorpay → Webhooks and tick payment.captured, payment.failed and order.paid.",
  },
  {
    id: "cashfree",
    name: "Cashfree",
    blurb: "UPI, cards and fast settlements with Cashfree Payments.",
    accent: "#6d28d9",
    keyLabel: "App ID",
    fields: [
      { name: "keyId", label: "App ID", hint: "Cashfree dashboard → Developers → API keys." },
      { name: "secret", label: "Secret key", secret: true },
    ],
    webhookNote: "Add this URL in Cashfree → Developers → Webhooks. Cashfree signs it with your secret key.",
  },
  {
    id: "paytm",
    name: "Paytm Business",
    blurb: "Paytm wallet, UPI and cards for the millions already on Paytm.",
    accent: "#00b9f1",
    keyLabel: "Merchant ID (MID)",
    fields: [
      { name: "keyId", label: "Merchant ID (MID)" },
      { name: "secret", label: "Merchant key", secret: true, hint: "Exactly 16 characters, from Paytm dashboard → Developer settings." },
      { name: "website", label: "Website name", optional: true, placeholder: "DEFAULT", hint: "WEBSTAGING for test, DEFAULT for live unless Paytm gave you another." },
    ],
    webhookNote: "Set this URL as the payment notification URL in Paytm → Developer settings.",
  },
];

export const gatewayName = (id: string) => GATEWAYS.find((g) => g.id === id)?.name ?? id;

/** What the browser may see about a connected gateway — never the secret. */
export type GatewayView = {
  gateway: GatewayId;
  mode: GatewayMode;
  keyMasked: string;
  secretMasked: string;
  status: GatewayStatus;
  lastError: string | null;
  isDefault: boolean;
  verifiedAt: string | null;
  webhookToken: string;
  hasWebhookSecret: boolean;
  website: string | null;
};
