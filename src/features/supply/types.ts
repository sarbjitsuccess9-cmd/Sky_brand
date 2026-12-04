// Client-safe types and constants for the supply network (no server imports).
export type MemberRole = "entrepreneur" | "vendor" | "retailer";
export const ROLE_LABEL: Record<string, string> = { entrepreneur: "Business", vendor: "B2B seller", retailer: "Retail seller" };

export type Me = {
  role: MemberRole;
  id: number;
  name: string;
  plan: string; // current plan id (spark … empire) or legacy id; "" when unknown
  city: string | null;
  pincode: string | null;
  host: "engine" | "seller";
};

export type DirRow = {
  role: MemberRole;
  id: number;
  name: string;
  category: string;
  city: string;
  state: string;
  image: string | null;
  about: string | null;
  products: number;
  moq_products: number;
  rating_avg: number | null;
  rating_n: number;
  conn_id: number | null;
  conn_status: "pending" | "accepted" | "declined" | null;
  conn_incoming: boolean; // the other side asked us
};

export type ConnRow = {
  id: number;
  role: MemberRole; // the OTHER side
  other_id: number;
  name: string;
  category: string;
  city: string;
  image: string | null;
  relation: "supplier" | "buyer" | "service" | "partner";
  note: string | null;
  status: "pending" | "accepted" | "declined";
  incoming: boolean;
  unread: number;
  my_stars: number | null;
  created_at: string;
};

export type Message = { id: number; mine: boolean; body: string; created_at: string };

export type StepKind = "supplier" | "warehouse" | "me" | "channel" | "customer" | "automation";
export type StepRow = { id?: number; kind: StepKind; label: string; ref_type: string | null; ref_id: string | null; config: Record<string, unknown> };
export type PipelineRow = { id: number; name: string; description: string | null; status: "draft" | "active" | "paused"; steps: StepRow[] };

export type ReorderRow = { id: number; product_id: number; product_name: string; stock: number; reorder_point: number; reorder_qty: number; supplier_connection_id: number | null; supplier_name: string | null; is_active: boolean };
export type ProductOpt = { id: number; name: string; stock: number };

export type ServiceRow = {
  id: number;
  slug: string;
  provider_type: "sky" | "member";
  provider_name: string;
  mine: boolean;
  name: string;
  category: string;
  description: string | null;
  price: number;
  unit: string;
  payment_timing: "before" | "after";
  turnaround: string | null;
  status: "live" | "hidden";
  rating_avg: number | null;
  rating_n: number;
  my_stars: number | null;
};

export type ServiceOrderRow = {
  id: number;
  service_id: number;
  service_name: string;
  provider_name: string;
  counterparty: string; // buyer name for incoming orders
  qty: number;
  amount: number;
  payment_timing: "before" | "after";
  payment_status: "unpaid" | "pending" | "paid" | "pay_after" | "refunded";
  status: "requested" | "accepted" | "in_progress" | "delivered" | "cancelled";
  brief: string | null;
  created_at: string;
};

export type StoreRow = {
  id: number;
  slug: string;
  name: string;
  kind: string;
  address_line: string;
  area: string | null;
  city: string;
  state: string;
  pincode: string;
  lat: number | null;
  lng: number | null;
  services: string[];
  hours: string | null;
  capacity_sqft: number | null;
  rate_per_sqft: number | null;
  image: string | null;
  contacts: { name: string; role: string; phone: string | null; email: string | null; is_primary: boolean }[];
  nearby: boolean;
};

export type BookingRow = {
  id: number;
  store_id: number;
  store_name: string;
  space_sqft: number;
  duration_months: number;
  goods_type: string;
  start_date: string | null;
  est_amount: number | null;
  payment_status: "unpaid" | "pending" | "paid";
  status: "requested" | "quoted" | "confirmed" | "active" | "ended" | "cancelled";
  created_at: string;
};

export const STEP_KINDS: { kind: StepKind; label: string; hint: string }[] = [
  { kind: "supplier", label: "Supplier", hint: "Who sends you goods" },
  { kind: "warehouse", label: "Warehouse", hint: "Where stock waits" },
  { kind: "me", label: "My business", hint: "Your products & packing" },
  { kind: "channel", label: "Sales channel", hint: "Where buyers order" },
  { kind: "automation", label: "Automation", hint: "A service that runs a step for you" },
  { kind: "customer", label: "Customer", hint: "Delivery to the buyer" },
];

export const CHANNELS = [
  { key: "sky_marketplace", label: "Sky Brand marketplace" },
  { key: "storefront", label: "My Sky storefront" },
  { key: "amazon", label: "Amazon" },
  { key: "flipkart", label: "Flipkart" },
  { key: "meesho", label: "Meesho" },
  { key: "own_website", label: "My own website" },
  { key: "b2b_direct", label: "B2B direct orders" },
];

export const SERVICE_CATEGORIES = ["inventory", "logistics", "finance", "customer", "channels", "sales", "manufacturing", "consulting", "operations"];
