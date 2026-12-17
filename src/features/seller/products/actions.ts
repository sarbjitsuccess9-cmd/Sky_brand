"use server";

import { revalidatePath } from "next/cache";
import { revalidateProduct } from "@/lib/publicCache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { exec, one, transaction } from "@/lib/db";
import { saveUpload, UploadError } from "@/lib/storage";
import { getSeller, ownerColumn, type Seller } from "../identity";
import { notifySeller } from "../notifications";
import { getProfile } from "../queries";
import { fail, ok, type ActionResult } from "../result";
import { INDIAN_STATES } from "../regions";
import { TAX_RATES } from "./queries";

// Seller Hub product actions. Ownership: vendor → product_list.vendor_id, retailer → product_list.b_vendor_id.

const money = z.coerce.number().finite().nonnegative();
const ProductSchema = z.object({
  id: z.coerce.number().int().nonnegative().catch(0),
  name: z.string().trim().min(2, "Give your product a name (at least 2 letters).").max(200),
  headline: z.string().trim().max(150).optional().default(""),
  category_id: z.coerce.number().int().nonnegative().catch(0),
  price: money.refine((v) => v > 0, "Set a selling price above ₹0."),
  reg_price: z.union([z.literal(""), money]).optional(),
  cost_price: z.union([z.literal(""), money]).optional(),
  stock: z.coerce.number().int("Stock must be a whole number.").min(0, "Stock can't be negative.").max(10_000_000),
  tax: z.enum(TAX_RATES as [string, ...string[]]).catch("18"),
  pack_name: z.string().trim().max(120).optional().default(""),
  pack_info: z.string().trim().max(250).optional().default(""),
  sku: z.string().trim().max(60).optional().default(""),
  tags: z.string().trim().max(250).optional().default(""),
  description: z.string().trim().max(8000).optional().default(""),
  warranty: z.string().trim().max(150).optional().default(""),
  status: z.enum(["0", "1"]).catch("1"),
  delivery_free: z.enum(["0", "1"]).catch("0"),
});

// Where a B2B seller's product sells (sky_product_channels). Retail sellers' products are always retail.
const ChannelSchema = z.discriminatedUnion("channel", [
  z.object({ channel: z.literal("b2b"), moq: z.coerce.number({ message: "Set a minimum order quantity." }).int("MOQ must be a whole number.").min(1, "MOQ must be at least 1.").max(100000) }),
  z.object({
    channel: z.literal("mlm_special"),
    mlm_kind: z.enum(["single", "combo", "kit", "service"]).catch("single"),
    mlm_commission: z.coerce.number({ message: "Set the MLM commission." }).finite().positive("MLM specials must pay a commission above ₹0."),
    mlm_direct_bonus: z.union([z.literal(""), z.coerce.number().finite().nonnegative()]).optional(),
  }),
]);

async function ownsProduct(seller: Seller, id: number) {
  const col = ownerColumn(seller);
  return !!(await one(`SELECT id FROM product_list WHERE id = ? AND ${col} = ? AND delete_flag = 0`, [id, seller.id]));
}

function str(fd: FormData, k: string) {
  const v = fd.get(k);
  return typeof v === "string" ? v : undefined;
}

export async function saveProductAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const seller = await getSeller();
  const parsed = ProductSchema.safeParse(Object.fromEntries(Object.keys(ProductSchema.shape).map((k) => [k, str(fd, k)])));
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the highlighted fields.");
  const v = parsed.data;
  const mrp = v.reg_price === "" || v.reg_price === undefined ? v.price : v.reg_price;
  if (mrp < v.price) return fail("MRP can't be lower than the selling price.");
  let chan: z.infer<typeof ChannelSchema> | null = null;
  if (seller.role === "vendor") {
    const c = ChannelSchema.safeParse({
      channel: str(fd, "channel") === "mlm_special" ? "mlm_special" : "b2b",
      moq: str(fd, "moq"),
      mlm_kind: str(fd, "mlm_kind"),
      mlm_commission: str(fd, "mlm_commission"),
      mlm_direct_bonus: str(fd, "mlm_direct_bonus") ?? "",
    });
    if (!c.success) return fail(c.error.issues[0]?.message ?? "Check where this product sells.");
    chan = c.data;
    if (chan.channel === "mlm_special" && chan.mlm_commission >= v.price) return fail("The MLM commission must be lower than the selling price.");
    if (chan.channel === "b2b" && v.stock > 0 && v.stock < chan.moq) return fail(`Stock (${v.stock}) is below your MOQ (${chan.moq}) — buyers couldn't order it.`);
  }
  const cost = v.cost_price === "" || v.cost_price === undefined ? null : v.cost_price;
  const col = ownerColumn(seller);

  let categoryId: number | null = v.category_id || null;
  if (categoryId && !(await one("SELECT id FROM category_list WHERE id = ? AND delete_flag = 0 AND status = 1 AND eb_vendor_id IS NULL", [categoryId]))) categoryId = null;
  if (v.id && !(await ownsProduct(seller, v.id))) return fail("That product isn't in your catalogue.");

  const files = fd.getAll("images").filter((f): f is File => typeof f !== "string" && f.size > 0);
  const uploaded: string[] = [];
  try {
    for (const f of files.slice(0, 8)) {
      const url = await saveUpload(f, `products/seller-${seller.role}-${seller.id}`);
      if (url) uploaded.push(url);
    }
  } catch (e) {
    return fail(e instanceof UploadError ? e.message : "One of the photos couldn't be uploaded.");
  }
  if (!v.id && uploaded.length === 0) return fail("Add at least one photo — products with photos sell far better.");
  const removeIds = fd.getAll("remove_image").map(Number).filter((n) => Number.isInteger(n) && n > 0);

  const profile = await getProfile(seller);
  const freeDelivery = v.delivery_free === "1" || (profile.free_shipping_over !== null && v.price >= profile.free_shipping_over) ? 1 : 0;
  const profit = cost !== null ? String(Math.round((v.price - cost) * 100) / 100) : "0";

  const productId = await transaction(async (conn) => {
    let pid = v.id;
    if (pid) {
      await exec(
        `UPDATE product_list SET name = ?, headline = ?, key_text = ?, category_id = ?, price = ?, reg_price = ?, cost_price = ?, prfit = ?, stock = ?,
           pack_name = ?, pack_info = ?, tags = ?, description = ?, warranty = ?, tax = ?, status = ?, delivery_free = ?, date_updated = NOW()
         WHERE id = ? AND ${col} = ?`,
        [v.name, v.headline || null, v.headline || null, categoryId, String(v.price), String(mrp), cost, profit, String(v.stock),
          v.pack_name || "1 unit", v.pack_info, v.tags, v.description || v.headline || v.name, v.warranty || "0", v.tax, Number(v.status), freeDelivery, pid, seller.id],
        conn,
      );
      if (v.sku) await exec(`UPDATE product_list SET sku = ? WHERE id = ? AND ${col} = ?`, [v.sku, pid, seller.id], conn);
      if (removeIds.length) await exec(`DELETE FROM product_image WHERE product_id = ? AND id IN (${removeIds.map(() => "?").join(",")})`, [String(pid), ...removeIds], conn);
    } else {
      pid = (
        await exec(
          `INSERT INTO product_list (vendor_id, b_vendor_id, eb_vendor_id, category_id, name, headline, key_text, sku, pack_name, pack_info, description, tags,
             reg_price, price, cost_price, prfit, stock, warranty, delivery_free, image_path, status, tax, rating, date_created)
           VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '0', NOW())`,
          [seller.role === "vendor" ? seller.id : null, seller.role === "retailer" ? seller.id : null, categoryId, v.name, v.headline || null, v.headline || null,
            v.sku || "0", v.pack_name || "1 unit", v.pack_info, v.description || v.headline || v.name, v.tags, String(mrp), String(v.price), cost, profit,
            String(v.stock), v.warranty || "0", freeDelivery, uploaded[0]!, Number(v.status), v.tax],
          conn,
        )
      ).insertId;
      if (!v.sku) await exec("UPDATE product_list SET sku = ? WHERE id = ?", [`SKY-${seller.role === "vendor" ? "B" : "R"}${seller.id}-${pid}`, pid], conn);
    }
    const maxRow = await one<{ m: number }>("SELECT COALESCE(MAX(image_order), 0) AS m FROM product_image WHERE product_id = ?", [String(pid)], conn);
    let order = Number(maxRow?.m ?? 0);
    for (const url of uploaded) await exec("INSERT INTO product_image (product_id, image_url, image_order) VALUES (?, ?, ?)", [String(pid), url, ++order], conn);
    const first = await one<{ image_url: string }>("SELECT image_url FROM product_image WHERE product_id = ? ORDER BY image_order, id LIMIT 1", [String(pid)], conn);
    if (first) await exec("UPDATE product_list SET image_path = ? WHERE id = ?", [first.image_url, pid], conn);
    return pid;
  });

  if (chan) {
    // MLM terms need staff approval (Admin → MLM) whenever they're new or changed; B2B listings go live straight away.
    const prev = await one<{ channel: string; mlm_commission: string | null; mlm_direct_bonus: string | null; approved: number }>(
      "SELECT channel, mlm_commission, mlm_direct_bonus, approved FROM sky_product_channels WHERE product_id = ?",
      [productId],
    );
    const bonus = chan.channel === "mlm_special" && chan.mlm_direct_bonus !== "" && chan.mlm_direct_bonus !== undefined ? chan.mlm_direct_bonus : null;
    const sameMlm =
      chan.channel === "mlm_special" && prev?.channel === "mlm_special" && Number(prev.mlm_commission) === chan.mlm_commission && Number(prev.mlm_direct_bonus ?? 0) === Number(bonus ?? 0);
    const approved = chan.channel === "b2b" ? 1 : sameMlm ? Number(prev!.approved) : 0;
    await exec(
      `INSERT INTO sky_product_channels (product_id, channel, moq, mlm_commission, mlm_direct_bonus, mlm_kind, listed_by_role, listed_by_id, approved)
       VALUES (?, ?, ?, ?, ?, ?, 'vendor', ?, ?)
       ON DUPLICATE KEY UPDATE channel = VALUES(channel), moq = VALUES(moq), mlm_commission = VALUES(mlm_commission), mlm_direct_bonus = VALUES(mlm_direct_bonus),
         mlm_kind = VALUES(mlm_kind), listed_by_role = 'vendor', listed_by_id = VALUES(listed_by_id), approved = VALUES(approved)`,
      [
        productId,
        chan.channel,
        chan.channel === "b2b" ? chan.moq : null,
        chan.channel === "mlm_special" ? chan.mlm_commission : null,
        bonus,
        chan.channel === "mlm_special" ? chan.mlm_kind : null,
        seller.id,
        approved,
      ],
    );
    if (chan.channel === "mlm_special" && !approved) {
      await notifySeller(seller, { kind: "info", title: `${v.name} sent for MLM approval`, body: "Sky Brand checks commission terms before MLM specials go live — usually within a day.", link: `/seller/products/${productId}` });
    }
  }
  if (v.stock < profile.low_stock_threshold) {
    await notifySeller(seller, { kind: "stock", title: `${v.name} is low on stock`, body: `${v.stock} left — restock to stay visible in search.`, link: "/seller/inventory" });
  }
  revalidatePath("/seller", "layout");
  await revalidateProduct(productId, v.name);
  if (!v.id) redirect(`/seller/products/${productId}?created=1`);
  return ok("Product saved", productId);
}

export async function toggleProductAction(fd: FormData) {
  const seller = await getSeller();
  const id = z.coerce.number().int().positive().parse(fd.get("id"));
  const status = fd.get("status") === "1" ? 1 : 0;
  await exec(`UPDATE product_list SET status = ?, date_updated = NOW() WHERE id = ? AND ${ownerColumn(seller)} = ?`, [status, id, seller.id]);
  revalidatePath("/seller", "layout");
  await revalidateProduct(id);
}

export async function deleteProductAction(fd: FormData) {
  const seller = await getSeller();
  const id = z.coerce.number().int().positive().parse(fd.get("id"));
  await exec(`UPDATE product_list SET delete_flag = 1, status = 0, date_updated = NOW() WHERE id = ? AND ${ownerColumn(seller)} = ?`, [id, seller.id]);
  revalidatePath("/seller", "layout");
  await revalidateProduct(id);
  redirect("/seller/products?deleted=1");
}

/** Inventory: add/remove units (delta) or set an exact stock (set). */
export async function adjustStockAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const seller = await getSeller();
  const s = z
    .object({ id: z.coerce.number().int().positive(), mode: z.enum(["delta", "set"]), qty: z.coerce.number().int().min(-1_000_000).max(10_000_000) })
    .safeParse({ id: fd.get("id"), mode: fd.get("mode"), qty: fd.get("qty") });
  if (!s.success) return fail("Enter a whole number of units.");
  const col = ownerColumn(seller);
  const row = await one<{ name: string; stock: string }>(`SELECT name, stock FROM product_list WHERE id = ? AND ${col} = ? AND delete_flag = 0`, [s.data.id, seller.id]);
  if (!row) return fail("That product isn't in your catalogue.");
  const now = Math.round(Number(row.stock) || 0);
  const next = Math.max(0, s.data.mode === "set" ? s.data.qty : now + s.data.qty);
  await exec(`UPDATE product_list SET stock = ?, date_updated = NOW() WHERE id = ? AND ${col} = ?`, [String(next), s.data.id, seller.id]);
  const { low_stock_threshold } = await getProfile(seller);
  if (next < low_stock_threshold && now >= low_stock_threshold) {
    await notifySeller(seller, { kind: "stock", title: `${row.name} is low on stock`, body: `${next} left.`, link: "/seller/inventory" });
  }
  revalidatePath("/seller", "layout");
  await revalidateProduct(s.data.id, row.name);
  return ok(`${row.name}: ${next} in stock`);
}

const RegionSchema = z.array(z.object({ state: z.enum(INDIAN_STATES), city: z.string().trim().max(80).default("") })).max(200);

/** Replace where a product (or, with product_id 0, the whole store) is visible. Empty list = everywhere. */
export async function saveRegionsAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const seller = await getSeller();
  const productId = Number(fd.get("product_id")) || 0;
  let rows: z.infer<typeof RegionSchema>;
  try {
    const p = RegionSchema.safeParse(JSON.parse(String(fd.get("regions") ?? "[]")));
    if (!p.success) return fail("Pick a state from the list for every region.");
    rows = p.data;
  } catch {
    return fail("Couldn't read the regions. Refresh and try again.");
  }
  if (productId && !(await ownsProduct(seller, productId))) return fail("That product isn't in your catalogue.");
  const unique = [...new Map(rows.map((r) => [`${r.state}|${r.city.toLowerCase()}`, r])).values()];
  await transaction(async (conn) => {
    await exec(
      `DELETE FROM seller_product_regions WHERE seller_role = ? AND seller_id = ? AND ${productId ? "product_id = ?" : "product_id IS NULL"}`,
      productId ? [seller.role, seller.id, productId] : [seller.role, seller.id],
      conn,
    );
    for (const r of unique) {
      await exec("INSERT INTO seller_product_regions (seller_role, seller_id, product_id, state, city) VALUES (?, ?, ?, ?, ?)", [seller.role, seller.id, productId || null, r.state, r.city], conn);
    }
  });
  revalidatePath("/seller", "layout");
  return ok(unique.length ? `Visible in ${unique.length} region${unique.length === 1 ? "" : "s"}` : "Visible everywhere in India");
}

const RateSchema = z
  .array(
    z.object({
      state: z.union([z.literal(""), z.enum(INDIAN_STATES)]).default(""),
      city: z.string().trim().max(80).default(""),
      charge: z.coerce.number().finite().min(0).max(100000),
      free_over: z.union([z.null(), z.coerce.number().finite().min(0)]).default(null),
      eta_days: z.union([z.null(), z.coerce.number().int().min(0).max(60)]).default(null),
    }),
  )
  .max(200);

/** Replace courier-charge rules for one product (product_id) or store-wide (product_id 0). A row with no state/city is the default. */
export async function saveRatesAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const seller = await getSeller();
  const productId = Number(fd.get("product_id")) || 0;
  let rows: z.infer<typeof RateSchema>;
  try {
    const p = RateSchema.safeParse(JSON.parse(String(fd.get("rates") ?? "[]")));
    if (!p.success) return fail("Every courier rule needs a charge of ₹0 or more (and a state from the list).");
    rows = p.data;
  } catch {
    return fail("Couldn't read the courier charges. Refresh and try again.");
  }
  if (productId && !(await ownsProduct(seller, productId))) return fail("That product isn't in your catalogue.");
  if (!productId && rows.some((r) => !r.state && !r.city)) return fail("Store-wide rules need a state or a city — set your default charge above.");
  const unique = [...new Map(rows.map((r) => [`${r.state}|${r.city.toLowerCase()}`, r])).values()];
  await transaction(async (conn) => {
    await exec(
      `DELETE FROM seller_shipping_rates WHERE seller_role = ? AND seller_id = ? AND ${productId ? "product_id = ?" : "product_id IS NULL"}`,
      productId ? [seller.role, seller.id, productId] : [seller.role, seller.id],
      conn,
    );
    for (const r of unique) {
      await exec(
        "INSERT INTO seller_shipping_rates (seller_role, seller_id, product_id, state, city, charge, free_over, eta_days) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        [seller.role, seller.id, productId || null, r.state || null, r.city || null, r.charge, r.free_over, r.eta_days],
        conn,
      );
    }
  });
  revalidatePath("/seller", "layout");
  return ok(unique.length ? `Saved ${unique.length} courier rule${unique.length === 1 ? "" : "s"}` : "Using your store-wide courier charges");
}
