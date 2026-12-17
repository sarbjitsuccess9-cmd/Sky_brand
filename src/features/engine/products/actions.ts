"use server";

import { revalidatePath } from "next/cache";
import { revalidateProduct } from "@/lib/publicCache";
import { saveProductBilling } from "@/features/sales/billing";
import { redirect } from "next/navigation";
import { exec, one, query, transaction } from "@/lib/db";
import { saveUpload, UploadError } from "@/lib/storage";
import { getSetting } from "@/lib/settings";
import { toNumber } from "@/lib/format";
import { field } from "@/lib/utils";
import { engineUid, fail, ok, type ActionResult } from "../shared/context";
import { TAX_RATES } from "./queries";

/** Create or update one of the entrepreneur's products (product_list + product_image). */
export async function saveProductAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const uid = await engineUid();
  const id = Number(field(fd, "id")) || 0;
  const name = field(fd, "name");
  const price = toNumber(field(fd, "price"));
  const mrp = toNumber(field(fd, "reg_price")) || price;
  const stock = Math.max(0, Math.round(toNumber(field(fd, "stock"))));
  if (!name) return fail("Give your product a name.");
  if (price <= 0) return fail("Set a selling price above ₹0.");
  if (mrp < price) return fail("MRP can't be lower than the selling price.");
  const tax = TAX_RATES.includes(field(fd, "tax")) ? field(fd, "tax") : "18";
  // Retail or B2B (sky_product_channels). B2B needs a whole-number MOQ the stock can cover.
  const bulk = field(fd, "channel") === "b2b";
  const moq = bulk ? Math.floor(toNumber(field(fd, "moq"))) : 0;
  if (bulk && (moq < 1 || moq > 100000)) return fail("Set a minimum order quantity of at least 1 for bulk products.");
  if (bulk && stock > 0 && stock < moq) return fail(`Stock (${stock}) is below your MOQ (${moq}) — buyers couldn't order it.`);

  // Category: one of theirs / marketplace, or a new one of their own.
  let categoryId = Number(field(fd, "category_id")) || null;
  const newCat = field(fd, "new_category");
  if (!newCat && categoryId) {
    const okCat = await one("SELECT id FROM category_list WHERE id = ? AND delete_flag = 0 AND (eb_vendor_id IS NULL OR eb_vendor_id = ?)", [categoryId, uid]);
    if (!okCat) categoryId = null;
  }

  const files = fd.getAll("images").filter((f): f is File => typeof f !== "string" && f.size > 0);
  const uploaded: string[] = [];
  try {
    for (const f of files.slice(0, 8)) {
      const url = await saveUpload(f, `products/${uid}`);
      if (url) uploaded.push(url);
    }
  } catch (e) {
    return fail(e instanceof UploadError ? e.message : "One of the photos couldn't be uploaded.");
  }
  const removeIds = fd.getAll("remove_image").map((v) => Number(v)).filter(Boolean);
  if (!id && uploaded.length === 0) return fail("Add at least one photo — products with photos sell far better.");

  const freeOver = toNumber(await getSetting("free_shipping_over", "999"));
  const values = {
    name,
    headline: field(fd, "headline") || null,
    price: String(price),
    reg_price: String(mrp),
    stock: String(stock),
    pack_name: field(fd, "pack_name") || "Unit",
    pack_info: field(fd, "pack_info") || "",
    tags: field(fd, "tags"),
    description: field(fd, "description") || field(fd, "headline") || name,
    warranty: field(fd, "warranty") || "0",
    tax,
    status: field(fd, "status") === "0" ? 0 : 1,
    delivery_free: price >= freeOver ? 1 : 0,
  };

  const productId = await transaction(async (conn) => {
    if (newCat) {
      const existing = await one<{ id: number }>("SELECT id FROM category_list WHERE eb_vendor_id = ? AND name = ? AND delete_flag = 0", [uid, newCat], conn);
      categoryId =
        existing?.id ??
        (await exec("INSERT INTO category_list (vendor_id, eb_vendor_id, name, description, status, delete_flag) VALUES (0, ?, ?, '', 1, 0)", [uid, newCat], conn)).insertId;
    }
    let pid = id;
    if (pid) {
      const own = await one("SELECT id FROM product_list WHERE id = ? AND eb_vendor_id = ? AND delete_flag = 0", [pid, uid], conn);
      if (!own) throw new Error("not-yours");
      await exec(
        `UPDATE product_list SET name = ?, headline = ?, key_text = ?, category_id = ?, price = ?, reg_price = ?, stock = ?, pack_name = ?, pack_info = ?,
           tags = ?, description = ?, warranty = ?, tax = ?, status = ?, delivery_free = ?, date_updated = NOW()
         WHERE id = ? AND eb_vendor_id = ?`,
        [values.name, values.headline, values.headline, categoryId, values.price, values.reg_price, values.stock, values.pack_name, values.pack_info,
          values.tags, values.description, values.warranty, values.tax, values.status, values.delivery_free, pid, uid],
        conn,
      );
      if (removeIds.length) await exec(`DELETE FROM product_image WHERE product_id = ? AND id IN (${removeIds.map(() => "?").join(",")})`, [String(pid), ...removeIds], conn);
    } else {
      pid = (
        await exec(
          `INSERT INTO product_list (vendor_id, eb_vendor_id, category_id, name, headline, key_text, sku, pack_name, pack_info, description, tags,
             reg_price, price, stock, warranty, delivery_free, image_path, status, tax, rating, date_created)
           VALUES (NULL, ?, ?, ?, ?, ?, '0', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '4.5', NOW())`,
          [uid, categoryId, values.name, values.headline, values.headline, values.pack_name, values.pack_info, values.description, values.tags,
            values.reg_price, values.price, values.stock, values.warranty, values.delivery_free, uploaded[0], values.status, values.tax],
          conn,
        )
      ).insertId;
      await exec("UPDATE product_list SET sku = ? WHERE id = ?", [`SKY-E${uid}-${pid}`, pid], conn);
    }
    if (field(fd, "sku") && id) await exec("UPDATE product_list SET sku = ? WHERE id = ? AND eb_vendor_id = ?", [field(fd, "sku"), pid, uid], conn);
    const maxRow = await one<{ m: number }>("SELECT COALESCE(MAX(image_order), 0) AS m FROM product_image WHERE product_id = ?", [String(pid)], conn);
    let order = Number(maxRow?.m ?? 0);
    for (const url of uploaded) await exec("INSERT INTO product_image (product_id, image_url, image_order) VALUES (?, ?, ?)", [String(pid), url, ++order], conn);
    const first = await one<{ image_url: string }>("SELECT image_url FROM product_image WHERE product_id = ? ORDER BY image_order, id LIMIT 1", [String(pid)], conn);
    if (first) await exec("UPDATE product_list SET image_path = ? WHERE id = ?", [first.image_url, pid], conn);
    return pid;
  }).catch((e: Error) => (e.message === "not-yours" ? 0 : Promise.reject(e)));

  if (!productId) return fail("That product isn't in your catalogue.");
  await exec(
    `INSERT INTO sky_product_channels (product_id, channel, moq, listed_by_role, listed_by_id, approved) VALUES (?, ?, ?, 'entrepreneur', ?, 1)
     ON DUPLICATE KEY UPDATE channel = VALUES(channel), moq = VALUES(moq), listed_by_role = 'entrepreneur', listed_by_id = VALUES(listed_by_id), approved = 1`,
    [productId, bulk ? "b2b" : "retail", bulk ? moq : null, uid],
  );
  const billingError = await saveProductBilling(uid, productId, fd); // one-time / monthly / quarterly / yearly
  if (billingError) return fail(billingError);
  revalidatePath("/engine", "layout");
  await revalidateProduct(productId);
  if (!id) redirect(`/engine/products/${productId}?created=1`);
  return ok("Product saved", productId);
}

export async function toggleProductAction(fd: FormData) {
  const uid = await engineUid();
  const id = Number(field(fd, "id"));
  const status = field(fd, "status") === "1" ? 1 : 0;
  await exec("UPDATE product_list SET status = ?, date_updated = NOW() WHERE id = ? AND eb_vendor_id = ?", [status, id, uid]);
  revalidatePath("/engine", "layout");
  await revalidateProduct(id);
}

export async function deleteProductAction(fd: FormData) {
  const uid = await engineUid();
  const id = Number(field(fd, "id"));
  await exec("UPDATE product_list SET delete_flag = 1, status = 0, date_updated = NOW() WHERE id = ? AND eb_vendor_id = ?", [id, uid]);
  revalidatePath("/engine", "layout");
  await revalidateProduct(id);
  redirect("/engine/products?deleted=1");
}

export type PriceRow = { id: number; cost: number | null; price: number; mrp: number };

/** Bulk price update from Engine → Pricing. */
export async function savePricesAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const uid = await engineUid();
  let rows: PriceRow[] = [];
  try {
    rows = JSON.parse(field(fd, "rows")) as PriceRow[];
  } catch {
    return fail("Couldn't read the price table. Refresh and try again.");
  }
  const bad = rows.find((r) => !(r.price > 0) || r.mrp < r.price);
  if (bad) return fail("Every product needs a price above ₹0 and an MRP at least as high as the price.");
  const mine = new Set((await query<{ id: number }>("SELECT id FROM product_list WHERE eb_vendor_id = ? AND delete_flag = 0", [uid])).map((r) => r.id));
  const freeOver = toNumber(await getSetting("free_shipping_over", "999"));
  let n = 0;
  await transaction(async (conn) => {
    for (const r of rows) {
      if (!mine.has(r.id)) continue;
      const cost = r.cost !== null && r.cost >= 0 ? r.cost : null;
      await exec(
        "UPDATE product_list SET price = ?, reg_price = ?, cost_price = ?, prfit = ?, delivery_free = ?, date_updated = NOW() WHERE id = ? AND eb_vendor_id = ?",
        [String(r.price), String(r.mrp), cost, cost !== null ? String(Math.round((r.price - cost) * 100) / 100) : "0", r.price >= freeOver ? 1 : 0, r.id, uid],
        conn,
      );
      n++;
    }
  });
  revalidatePath("/engine", "layout");
  await Promise.all(rows.map((r) => revalidateProduct(r.id)));
  return ok(`Prices updated for ${n} product${n === 1 ? "" : "s"}`);
}
