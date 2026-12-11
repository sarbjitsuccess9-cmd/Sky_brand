import "server-only";
import { emitEvent } from "@/features/automation/emit"; // AU: user.registered
import { recordMembership } from "@/features/programs/queries";
import { randomBytes, randomInt } from "node:crypto";
import { exec, one, query } from "@/lib/db";
import { hashPassword } from "@/lib/password";

// B2B / bulk sellers = vendor_list (PHP vendor/ and vendor_b2b/).
// Sign-in with email OR username. shop_type_id = 9 rows are the PHP MLM distributors, so they are not sellers here.
// vendor_list has many NOT NULL columns without defaults (MLM counters, signature_path …) — they get 0 / '' on insert.

export const MLM_SHOP_TYPE_ID = 9;

export type Vendor = {
  id: number;
  user_id: number;
  code: string;
  shop_type_id: number;
  shop_name: string;
  shop_owner: string;
  email: string;
  username: string;
  contact: string;
  avatar: string | null;
  google_id: string | null;
  status: number;
};

export type ShopType = { id: number; name: string; description: string };

/** Seller categories from the PHP admin (shop_type_list), minus the MLM type. */
export async function listShopTypes(): Promise<ShopType[]> {
  return query<ShopType>(
    "SELECT id, name, description FROM shop_type_list WHERE status = 1 AND delete_flag = 0 AND id <> ? ORDER BY name",
    [MLM_SHOP_TYPE_ID],
  );
}

export async function getVendor(id: number) {
  return one<Vendor>("SELECT * FROM vendor_list WHERE id = ? AND delete_flag = 0 LIMIT 1", [id]);
}

export async function vendorEmailTaken(email: string) {
  return Boolean(await one("SELECT id FROM vendor_list WHERE (email = ? OR username = ?) AND delete_flag = 0 LIMIT 1", [email, email]));
}

export type NewVendor = {
  name: string;
  email: string;
  mobile?: string;
  password?: string | null;
  shopName?: string;
  shopTypeId?: number | null;
  googleId?: string | null;
  avatar?: string | null;
};

/** Creates a vendor_list row. Throws "NO_SHOP_TYPE" when the PHP admin has no seller categories yet. */
export async function createVendor(input: NewVendor): Promise<number> {
  const types = await listShopTypes();
  const shopTypeId = types.find((t) => t.id === input.shopTypeId)?.id ?? types[0]?.id;
  if (!shopTypeId) throw new Error("NO_SHOP_TYPE");
  const pass = await hashPassword(input.password || randomBytes(24).toString("hex"));
  const email = input.email.trim().toLowerCase();

  for (let attempt = 0; attempt < 4; attempt++) {
    const userId = randomInt(100_000_000, 999_999_999);
    try {
      const { insertId } = await exec(
        `INSERT INTO vendor_list
           (user_id, code, shop_type_id, shop_name, email, shop_owner, product, pan, contact, username, password, avatar, google_id,
            sponsor_id, wallet, withdrawl_inc, spill_income, left_count, right_count, left_count_temp, right_count_temp,
            placement_id, left_side, right_side, total_pairs, paid_pairs, unpaid_pairs, signature_path, status, delete_flag)
         VALUES (?, ?, ?, ?, ?, ?, 0, '', ?, ?, ?, ?, ?, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, '', 1, 0)`,
        [
          userId,
          `VND${userId}`,
          shopTypeId,
          (input.shopName || `${input.name}'s store`).trim(),
          email,
          input.name.trim(),
          (input.mobile ?? "").trim(),
          email,
          pass,
          input.avatar ?? null,
          input.googleId ?? null,
        ],
      );
      await recordMembership({ role: "vendor", accountId: insertId, email, mobile: input.mobile });
      await emitEvent("user.registered", { userRole: "vendor", userId: insertId, name: String(input.name).trim().split(" ")[0], source: input.googleId ? "google" : "email" }, { role: "vendor", id: insertId });
      return insertId;
    } catch (err) {
      if ((err as { code?: string }).code !== "ER_DUP_ENTRY" || attempt === 3) throw err;
    }
  }
  throw new Error("Could not create vendor");
}
