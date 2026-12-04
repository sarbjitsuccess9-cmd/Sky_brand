// Client-safe sale types + the owner model shared by Engine, Seller Hub and admin.
export type SaleOwnerRole = "entrepreneur" | "vendor" | "retailer";
export type SaleOwner = { role: SaleOwnerRole; id: number };
export const OWNER_COLUMN: Record<SaleOwnerRole, "eb_vendor_id" | "vendor_id" | "b_vendor_id"> = { entrepreneur: "eb_vendor_id", vendor: "vendor_id", retailer: "b_vendor_id" };

export type Sale = {
  id: number;
  slug: string;
  name: string;
  tagline: string | null;
  description: string | null;
  banner_image: string | null;
  starts_at: string;
  ends_at: string;
  min_discount: number;
  category_ids: string | null;
  auto_approve: number;
  status: "draft" | "published" | "archived";
};

export type SaleEntry = {
  id: number;
  sale_id: number;
  product_id: number;
  sale_price: string;
  status: "pending" | "approved" | "rejected";
  note: string | null;
  product_name: string;
  image_path: string | null;
  price: string;
};

export const saleIsLive = (s: Pick<Sale, "starts_at" | "ends_at">, now = Date.now()) => new Date(s.starts_at).getTime() <= now && new Date(s.ends_at).getTime() >= now;
export const parseCategoryIds = (s: string | null | undefined): number[] => (s ?? "").split(",").map((x) => Number(x)).filter((n) => Number.isInteger(n) && n > 0);
