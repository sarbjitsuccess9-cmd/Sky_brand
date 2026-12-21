"use server";

import { storeHostLabel } from "@/lib/storeHost";
import { z } from "zod";
import type { PoolConnection } from "mysql2/promise";
import { exec, one, query, transaction } from "@/lib/db";
import { getSession, createSession } from "@/lib/session";
import { saveUpload, UploadError } from "@/lib/storage";
import { allowShared, clientIp } from "@/lib/rateLimit";
import { slugify } from "@/lib/format";
import { field } from "@/lib/utils";
import { createEntrepreneur, findEntrepreneurByEmail } from "@/features/accounts/entrepreneurs";
import { activeProgramFor } from "@/features/programs/lookup";
import { alreadyRegistered } from "@/features/programs/programs";
import { DEFAULT_SECTIONS, type StorefrontSettings } from "@/features/storefront/types";
import { COUNTRIES, DOCS, PLATFORMS, modelsFor, pickTemplate } from "./data";
import { moduleImage } from "./images";
import { businessTypeForWizard } from "@/features/business/queries";
import { buildLogoSvg, normaliseStyle } from "./logo";
import type { LogoStyle, SubmitResult, WizardDraft } from "./types";

type UploadResult = { ok: true; url: string } | { ok: false; error: string };

/** Visitors who aren't signed in yet get 30 wizard uploads per hour per IP. */
async function uploadAllowed(): Promise<boolean> {
  if (await getSession()) return true;
  return await allowShared(`wizard-upload:${await clientIp()}`, 30, 60 * 60 * 1000);
}

/** Uploads a logo / product photo / document picked in the wizard. Images only, except documents (PDF allowed). */
export async function uploadAssetAction(fd: FormData): Promise<UploadResult> {
  if (!(await uploadAllowed())) return { ok: false, error: "Too many uploads from this connection. Please wait a while and try again." };
  const kind = field(fd, "kind");
  if (!["logo", "product", "doc"].includes(kind)) return { ok: false, error: "Unknown upload type." };
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose a file to upload." };
  if (kind !== "doc" && !file.type.startsWith("image/")) return { ok: false, error: "Upload a JPG, PNG, WebP or SVG image." };
  try {
    const url = await saveUpload(file, `onboarding/${kind}`);
    return url ? { ok: true, url } : { ok: false, error: "Choose a file to upload." };
  } catch (e) {
    return { ok: false, error: e instanceof UploadError ? e.message : "The upload didn't go through. Try again." };
  }
}

/** Saves the generated monogram logo as an SVG file (built from our own template, never from raw input). */
export async function saveGeneratedLogoAction(brand: string, style: LogoStyle): Promise<UploadResult> {
  if (!(await uploadAllowed())) return { ok: false, error: "Too many uploads from this connection. Please wait a while and try again." };
  const svg = buildLogoSvg(String(brand ?? "").slice(0, 80), normaliseStyle(style));
  try {
    const url = await saveUpload(new File([svg], "logo.svg", { type: "image/svg+xml" }), "onboarding/logo");
    return url ? { ok: true, url } : { ok: false, error: "Couldn't save the logo." };
  } catch {
    return { ok: false, error: "Couldn't save the logo. Try again." };
  }
}

class Friendly extends Error {
  constructor(
    message: string,
    public step?: number,
    public loginHref?: string,
  ) {
    super(message);
  }
}

const asset = z
  .string()
  .regex(/^\/(uploads|media)\/[\w\-./]+$/, "Invalid file")
  .nullable();

const draftSchema = z.object({
  ideaName: z.string().trim().max(120),
  typeKey: z.string().trim().max(80).nullable(),
  brandName: z.string().trim().min(2, "Give your brand a name (at least 2 letters).").max(80),
  logoUrl: asset,
  country: z.string().length(2),
  state: z.string().trim().min(1, "Choose your state or region.").max(60),
  city: z.string().trim().max(60),
  platforms: z.array(z.string()).min(1, "Pick at least one way your business works."),
  categoryId: z.number().int().positive().nullable(),
  newCategory: z.string().trim().max(80),
  skipProduct: z.boolean(),
  productName: z.string().trim().max(150),
  productPrice: z.string().trim().max(12),
  productMrp: z.string().trim().max(12),
  productStock: z.string().trim().max(8),
  productImage: asset,
  description: z.string().trim().max(1200),
  legal: z.string().max(30),
  docs: z.record(z.string(), z.object({ mode: z.enum(["have", "help", "skip"]), number: z.string().trim().max(40), file: asset })),
  name: z.string().trim().max(100),
  email: z.string().trim().max(150),
  mobile: z.string().trim().max(20),
});

const LEGAL = ["sole_proprietorship", "partnership", "llp", "pvt_ltd", "public_ltd", "opc", "other"];

function money(v: string): number {
  const n = Number(String(v).replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

/** First sentence of the description when it's short enough to be a headline; otherwise "". */
function firstSentence(s: string): string {
  const first = s.trim().split(/[.!?\n]/)[0]?.trim() ?? "";
  return first.length >= 12 && first.length <= 72 ? `${first}.` : "";
}

async function uniqueSlug(base: string, conn: PoolConnection): Promise<string> {
  const root = slugify(base).slice(0, 48) || "my-store";
  for (let i = 0; i < 50; i++) {
    const candidate = i === 0 ? root : `${root}-${i + 1}`;
    const hit = await one<{ id: number }>("SELECT id FROM user_websites WHERE subdomain = ? LIMIT 1", [candidate], conn);
    if (!hit) return candidate;
  }
  return `${root}-${Date.now().toString(36)}`;
}

/**
 * Launches the business: creates/links the entrepreneur account and writes brand, platforms, first product,
 * documents and storefront in one transaction, then signs the founder in.
 */
export async function submitWizardAction(input: WizardDraft, password: string): Promise<SubmitResult> {
  const parsed = draftSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const path = String(issue?.path[0] ?? "");
    const step = path === "brandName" || path === "logoUrl" ? 2 : path === "state" || path === "country" ? 3 : path === "platforms" ? 4 : path.startsWith("product") || path === "categoryId" ? 5 : 7;
    return { ok: false, error: issue?.message ?? "Please check your answers.", step };
  }
  const d = parsed.data;
  const session = await getSession();
  const signedIn = session?.role === "entrepreneur" ? session : null;

  // ── Validate the parts zod can't express ──
  const country = COUNTRIES.find((c) => c.code === d.country);
  if (!country) return { ok: false, error: "Choose the country you operate in.", step: 3 };
  const platforms = d.platforms.filter((p) => PLATFORMS.some((x) => x.key === p));
  if (!platforms.length) return { ok: false, error: "Pick at least one way your business works.", step: 4 };

  // typeKey is a sky_business_types.slug (directory) or a legacy business_modules.module_key.
  const findModule = (key: string) =>
    one<{ id: number; module_key: string; name: string; category: string | null }>(
      "SELECT id, module_key, name, category FROM business_modules WHERE module_key = ? AND is_active = 1 LIMIT 1",
      [key],
    );
  const skyType = d.typeKey ? await businessTypeForWizard(d.typeKey) : null;
  const mod = skyType ? (skyType.moduleKey ? await findModule(skyType.moduleKey) : null) : d.typeKey ? await findModule(d.typeKey) : null;
  if (!mod && !skyType && !d.ideaName) return { ok: false, error: "Name your idea or pick a business type.", step: 1 };

  const price = money(d.productPrice);
  const mrp = Math.max(money(d.productMrp), price);
  const hasProduct = !d.skipProduct && d.productName.length > 0;
  if (!d.skipProduct && !d.productName) return { ok: false, error: "Name your first product — or choose “I'll add products later”.", step: 5 };
  if (hasProduct && price <= 0) return { ok: false, error: "Add a price for your product.", step: 5 };
  let category: { id: number; name: string } | null = null;
  if (hasProduct && d.categoryId) {
    category = await one<{ id: number; name: string }>("SELECT id, name FROM category_list WHERE id = ? AND status = 1 AND delete_flag = 0 AND eb_vendor_id IS NULL", [d.categoryId]);
  }
  if (hasProduct && !category && !d.newCategory) return { ok: false, error: "Pick a product category or create your own.", step: 5 };

  let email = signedIn?.email ?? d.email.toLowerCase();
  if (!signedIn) {
    if (d.name.length < 2) return { ok: false, error: "Tell us your full name.", step: 7 };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "Enter a valid email address.", step: 7 };
    if (!/^[0-9+\s-]{8,15}$/.test(d.mobile)) return { ok: false, error: "Enter a valid mobile number so our team can reach you.", step: 7 };
    if ((password ?? "").length < 8) return { ok: false, error: "Choose a password with at least 8 characters.", step: 7 };
    if (await findEntrepreneurByEmail(email)) {
      return {
        ok: false,
        error: `${alreadyRegistered("entrepreneur")} Your answers will be waiting.`,
        step: 7,
        loginHref: `/login?as=business&next=${encodeURIComponent("/start?resume=1")}`,
      };
    }
    // One program at a time: a seller, network member, franchise or shopper uses Switch program instead.
    const other = await activeProgramFor(email, d.mobile);
    if (other && other.role !== "entrepreneur") return { ok: false, error: alreadyRegistered(other.role), step: 7, loginHref: `/login?as=${other.role}` };
  }

  const legal = LEGAL.includes(d.legal) ? d.legal : null;
  const typeName = skyType?.name ?? mod?.name ?? "";
  const typeSlug = skyType?.slug ?? mod?.module_key ?? null;
  const idea = d.ideaName || typeName;
  const typeCategory = skyType?.legacyCategory ?? mod?.category ?? null;
  const brand = d.brandName;
  const templateSlug = skyType?.template ?? pickTemplate(mod?.module_key ?? null, typeCategory, platforms, category?.name ?? d.newCategory);
  const heroImage = d.productImage ?? skyType?.image ?? moduleImage(mod?.module_key, typeCategory);
  const docs = d.docs as Record<string, { mode: "have" | "help" | "skip"; number: string; file: string | null }>;
  const gst = docs.gst?.mode === "have" ? docs.gst.number.toUpperCase().replace(/\s/g, "").slice(0, 15) || null : null;
  const pan = docs.pan?.mode === "have" ? docs.pan.number.toUpperCase().replace(/\s/g, "").slice(0, 10) || null : null;
  const completion =
    40 +
    (d.logoUrl ? 10 : 0) +
    (hasProduct ? 15 : 0) +
    (d.description.length > 30 ? 10 : 0) +
    (legal ? 5 : 0) +
    (Object.values(docs).some((x) => x.mode === "have") ? 10 : 0) +
    (d.city ? 5 : 0) +
    (d.productImage ? 5 : 0);

  try {
    const out = await transaction(async (conn) => {
      // 1. Account
      let uid: number;
      let ownerName: string;
      if (signedIn) {
        uid = signedIn.uid;
        ownerName = signedIn.name;
      } else {
        uid = await createEntrepreneur({ name: d.name, email, mobile: d.mobile, password, profileImage: d.logoUrl, businessName: brand }, conn);
        ownerName = d.name;
      }

      // 2. Business profile
      await exec(
        `UPDATE eb_vendor_list SET
           business_name = ?, business_category = ?, business_subcategory = ?, business_description = ?, business_type = ?,
           business_preference = ?, industry_sector = ?, business_city = ?, business_state = ?, business_country = ?,
           profile_image = COALESCE(?, profile_image), banner_image = COALESCE(?, banner_image),
           mobile = IF(? = '', mobile, ?), gstin = COALESCE(?, gstin), pan_number = COALESCE(?, pan_number),
           gst_certificate_image = COALESCE(?, gst_certificate_image), pan_image = COALESCE(?, pan_image),
           profile_completion_percentage = GREATEST(profile_completion_percentage, ?)
         WHERE id = ?`,
        [
          brand,
          (mod?.module_key ?? skyType?.slug ?? "custom_idea").slice(0, 100),
          (d.ideaName || typeName).slice(0, 100),
          d.description || null,
          legal,
          JSON.stringify({ idea, platforms, typeKey: typeSlug, businessType: skyType?.slug ?? null, source: "wizard", launchedAt: new Date().toISOString() }),
          typeCategory,
          d.city || null,
          d.state,
          country.name,
          d.logoUrl,
          d.productImage,
          d.mobile,
          d.mobile,
          gst,
          pan,
          docs.gst?.mode === "have" ? docs.gst.file : null,
          docs.pan?.mode === "have" ? docs.pan.file : null,
          Math.min(100, completion),
          uid,
        ],
        conn,
      );

      // 2b. Which way it sells: cart, routes, rooms, slots, tickets, quotes, listings, portfolio (src/features/models)
      const bm = modelsFor(platforms);
      await exec("INSERT INTO sky_biz_models (eb_vendor_id, primary_model, models) VALUES (?,?,?) ON DUPLICATE KEY UPDATE primary_model = VALUES(primary_model), models = VALUES(models)", [uid, bm.primary, bm.models.join(",")], conn);

      // 3. How the business works (user_modules)
      const moduleIds = new Set<number>(platforms.flatMap((p) => PLATFORMS.find((x) => x.key === p)?.moduleIds ?? []));
      if (mod) moduleIds.add(mod.id);
      for (const mid of moduleIds) {
        await exec("INSERT IGNORE INTO user_modules (user_id, module_id, plan_type, is_active) VALUES (?, ?, 'free', 1)", [uid, mid], conn);
      }

      // 4. First product (+ the founder's own category if new)
      if (hasProduct) {
        let categoryId = category?.id ?? null;
        if (!categoryId) {
          const c = await exec(
            "INSERT INTO category_list (vendor_id, eb_vendor_id, name, description, image, status, delete_flag, sort_order) VALUES (0, ?, ?, '', ?, 1, 0, 0)",
            [uid, d.newCategory, d.productImage],
            conn,
          );
          categoryId = c.insertId;
        }
        const image = d.productImage ?? heroImage;
        const stock = Math.max(0, Math.round(money(d.productStock))) || 25;
        const tags = [brand, typeName, category?.name ?? d.newCategory, ...platforms].filter(Boolean).join(",").toLowerCase().slice(0, 250);
        const desc = d.description || `${d.productName} by ${brand}. Packed with care and shipped with tracking. Easy returns within 7 days.`;
        const p = await exec(
          `INSERT INTO product_list (vendor_id, eb_vendor_id, category_id, name, headline, sku, pack_name, pack_info, description, tags, key_text,
             reg_price, price, stock, image_path, status, is_featured, delivery_free, tax, date_created)
           VALUES (NULL, ?, ?, ?, ?, ?, 'Unit', '', ?, ?, ?, ?, ?, ?, ?, 1, 1, ?, '18', NOW())`,
          [
            uid,
            categoryId,
            d.productName,
            `${brand} · ${category?.name ?? d.newCategory}`.slice(0, 150),
            `SKY-E${uid}-${Date.now().toString(36).toUpperCase()}`,
            desc,
            tags,
            d.productName.slice(0, 250),
            String(mrp),
            String(price),
            String(stock),
            image,
            price >= 999 ? 1 : 0,
          ],
          conn,
        );
        await exec("INSERT INTO product_image (product_id, image_url, image_order) VALUES (?, ?, 1)", [String(p.insertId), image], conn);
      }

      // 5. Documents the founder has (or wants help with)
      const types = await query<{ id: number; code: string }>("SELECT id, code FROM registration_types WHERE code IN ('GST', 'UDYAM')", [], conn);
      for (const doc of DOCS) {
        const v = docs[doc.key];
        const type = types.find((t) => t.code === doc.code);
        if (!v || v.mode === "skip" || !type) continue;
        await exec(
          "INSERT INTO user_registrations (user_id, registration_type_id, registration_number, document_path, status, notes) VALUES (?, ?, ?, ?, ?, ?)",
          [
            uid,
            type.id,
            v.mode === "have" ? v.number || null : null,
            v.mode === "have" ? v.file : null,
            v.mode === "have" ? "completed" : "pending",
            v.mode === "have" ? "Added during onboarding." : "Requested during onboarding — your advisor will help file this.",
          ],
          conn,
        );
      }

      // 6. Storefront
      const template = await one<{ id: number }>("SELECT id FROM website_templates WHERE slug = ? LIMIT 1", [templateSlug], conn);
      const b2b = platforms.every((p) => ["b2b", "manufacturing", "import_export"].includes(p));
      const settings: StorefrontSettings = {
        template: templateSlug,
        tagline: `made with care in ${d.city || d.state}.`.toLowerCase(),
        headline: firstSentence(d.description) || (d.ideaName ? d.ideaName.replace(/\.?$/, ".") : `${typeName || "Something new"}, by ${brand}.`),
        intro:
          d.description ||
          `${brand} is a new ${typeName.toLowerCase() || "business"} on Sky Brand${d.city ? ` from ${d.city}` : ""}. Every order is tracked, packed with care and backed by easy returns.`,
        heroImage,
        announcement: b2b ? "Wholesale enquiries welcome · GST invoice · Pan-India freight" : "Free delivery over ₹999 · Easy 7-day returns",
        sections: DEFAULT_SECTIONS,
        contact: {
          phone: d.mobile || undefined,
          whatsapp: d.mobile || undefined,
          email,
          address: [d.city, d.state, country.name].filter(Boolean).join(", "),
        },
      };
      const existing = await one<{ id: number; subdomain: string }>("SELECT id, subdomain FROM user_websites WHERE user_id = ? ORDER BY id LIMIT 1", [uid], conn);
      let slug: string;
      if (existing) {
        slug = existing.subdomain;
        await exec("UPDATE user_websites SET template_id = ?, title = ?, settings = ?, is_published = 1, published_at = COALESCE(published_at, NOW()), updated_at = NOW() WHERE id = ?", [
          template?.id ?? 1,
          brand,
          JSON.stringify(settings),
          existing.id,
        ], conn);
      } else {
        slug = await uniqueSlug(brand, conn);
        await exec(
          `INSERT INTO user_websites (user_id, template_id, domain, is_custom_domain, subdomain, title, pages, settings, is_published, published_at)
           VALUES (?, ?, ?, 0, ?, ?, ?, ?, 1, NOW())`,
          [
            uid,
            template?.id ?? 1,
            storeHostLabel(slug),
            slug,
            brand,
            JSON.stringify([{ slug: "home", title: "Home" }, { slug: "shop", title: "Shop" }, { slug: "about", title: "About" }, { slug: "contact", title: "Contact" }]),
            JSON.stringify(settings),
          ],
          conn,
        );
      }

      // 7. A human from the team, and a hello
      let advisor = await one<{ id: number; name: string }>(
        "SELECT a.id, a.name FROM user_advisors ua JOIN operations_advisors a ON a.id = ua.advisor_id WHERE ua.user_id = ? ORDER BY ua.is_primary DESC LIMIT 1",
        [uid],
        conn,
      );
      if (!advisor) {
        advisor = await one<{ id: number; name: string }>(
          `SELECT a.id, a.name FROM operations_advisors a LEFT JOIN user_advisors ua ON ua.advisor_id = a.id
           WHERE a.is_active = 1 GROUP BY a.id, a.name, a.max_clients ORDER BY COUNT(ua.id) / GREATEST(a.max_clients, 1), a.id LIMIT 1`,
          [],
          conn,
        );
        if (advisor) await exec("INSERT INTO user_advisors (user_id, advisor_id, is_primary) VALUES (?, ?, 1)", [uid, advisor.id], conn);
      }
      const first = ownerName.split(" ")[0] || "there";
      await exec("INSERT INTO eb_messages (user_id, sender, staff_id, body) VALUES (?, 'team', ?, ?)", [
        uid,
        advisor?.id ?? null,
        `Hi ${first}, I'm ${advisor?.name ?? "your launch advisor"} from Sky Brand. ${brand} is live at /store/${slug}. I'll help you with documents, your catalogue and your first orders — reply here any time, or book a call from Team.`,
      ], conn);

      return { uid, slug, ownerName };
    });

    if (!signedIn) await createSession({ uid: out.uid, role: "entrepreneur", name: out.ownerName, email });
    return { ok: true, slug: out.slug };
  } catch (e) {
    if (e instanceof Friendly) return { ok: false, error: e.message, step: e.step, loginHref: e.loginHref };
    if ((e as { code?: string }).code === "ER_DUP_ENTRY") {
      return { ok: false, error: "That email was just registered. Sign in to continue.", step: 7, loginHref: "/login?as=business&next=%2Fstart%3Fresume%3D1" };
    }
    console.error("submitWizardAction failed", e);
    return { ok: false, error: "Something went wrong while launching. Your answers are saved — try again in a moment." };
  }
}
