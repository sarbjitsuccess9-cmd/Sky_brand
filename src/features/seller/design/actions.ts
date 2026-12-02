"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exec, one } from "@/lib/db";
import { saveUpload, UploadError } from "@/lib/storage";
import { getSeller, ownerColumn } from "../identity";
import { fail, ok, type ActionResult } from "../result";
import { ownsProduct } from "../ads/products";

const SaveInput = z.object({
  name: z.string().trim().min(2, "Name your design.").max(160),
  product_id: z.coerce.number().int().min(0).default(0),
  main: z.enum(["0", "1"]).default("0"),
});

/** Saves a PNG exported from the design studio; optionally adds it to a product's photos. */
export async function saveDesignAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const seller = await getSeller();
  const parsed = SaveInput.safeParse({ name: fd.get("name"), product_id: fd.get("product_id") ?? 0, main: fd.get("main") ?? "0" });
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the design name.");
  const { name, product_id, main } = parsed.data;
  const file = fd.get("image");
  if (!(file instanceof File) || file.type !== "image/png") return fail("The design couldn't be exported — try again.");
  if (product_id && !(await ownsProduct(seller, product_id))) return fail("Pick one of your own products.");

  let path: string | null = null;
  try {
    path = await saveUpload(file, `seller/designs/${seller.role}-${seller.id}`);
  } catch (e) {
    return fail(e instanceof UploadError ? e.message : "The design couldn't be saved.");
  }
  if (!path) return fail("The design was empty.");

  await exec("INSERT INTO seller_designs (seller_role, seller_id, name, image_path, product_id) VALUES (?, ?, ?, ?, ?)", [
    seller.role,
    seller.id,
    name,
    path,
    product_id || null,
  ]);
  if (product_id) {
    const next = await one<{ n: number }>("SELECT COALESCE(MAX(image_order), 0) + 1 AS n FROM product_image WHERE product_id = ?", [String(product_id)]);
    await exec("INSERT INTO product_image (product_id, image_url, image_order) VALUES (?, ?, ?)", [String(product_id), path, Number(next?.n ?? 1)]);
    if (main === "1") {
      await exec(`UPDATE product_list SET image_path = ? WHERE id = ? AND ${ownerColumn(seller)} = ?`, [path, product_id, seller.id]);
    }
  }
  revalidatePath("/seller", "layout");
  return ok(product_id ? (main === "1" ? "Saved as the product's main photo" : "Added to the product's photos") : "Design saved");
}

export async function deleteDesignAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const seller = await getSeller();
  const r = await exec("DELETE FROM seller_designs WHERE id = ? AND seller_role = ? AND seller_id = ?", [Number(fd.get("id")), seller.role, seller.id]);
  if (!r.affectedRows) return fail("Design not found.");
  revalidatePath("/seller/design");
  return ok("Design removed from your library");
}
