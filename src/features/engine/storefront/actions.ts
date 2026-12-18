"use server";

import { revalidatePath } from "next/cache";
import { exec, one } from "@/lib/db";
import { saveUpload, UploadError } from "@/lib/storage";
import { slugify } from "@/lib/format";
import { field } from "@/lib/utils";
import { engineUid, fail, ok, type ActionResult } from "../shared/context";
import { DEFAULT_SECTIONS, parseSettings, type SectionType, type StorefrontSettings } from "@/features/storefront/types";
import { parseTokens } from "@/features/storefront/tokens";
import { storeAddress, storeHostLabel } from "@/lib/storeHost";
import { storefrontGate } from "@/features/devstudio/gate";

const SECTION_TYPES: SectionType[] = ["hero", "products", "categories", "story", "gallery", "testimonials", "banner", "faq", "contact", "newsletter"];

async function uniqueSubdomain(base: string, excludeId = 0): Promise<string> {
  const root = slugify(base).slice(0, 40) || "my-store";
  for (let i = 0; i < 50; i++) {
    const s = i ? `${root}-${i + 1}` : root;
    const hit = await one("SELECT id FROM user_websites WHERE subdomain = ? AND id <> ?", [s, excludeId]);
    if (!hit) return s;
  }
  return `${root}-${Date.now().toString(36)}`;
}

/** For entrepreneurs who signed up without the wizard: create their storefront row. */
export async function createStorefrontAction() {
  const uid = await engineUid();
  const existing = await one("SELECT id FROM user_websites WHERE user_id = ?", [uid]);
  if (existing) return;
  const me = await one<{ business_name: string | null; name: string; business_description: string | null; personal_message: string | null; email: string; mobile: string }>(
    "SELECT business_name, name, business_description, personal_message, email, mobile FROM eb_vendor_list WHERE id = ?",
    [uid],
  );
  const title = me?.business_name || `${me?.name ?? "My"} Store`;
  const sub = await uniqueSubdomain(title);
  const settings: StorefrontSettings = {
    template: "aurora",
    tagline: me?.personal_message || "made with care.",
    headline: title,
    intro: me?.business_description || "Welcome to our store.",
    heroImage: "/media/hero/hero-shopping.jpg",
    sections: DEFAULT_SECTIONS,
    contact: { email: me?.email, phone: me?.mobile || undefined },
  };
  await exec(
    `INSERT INTO user_websites (user_id, template_id, domain, is_custom_domain, subdomain, title, pages, settings, is_published, published_at)
     VALUES (?, 1, ?, 0, ?, ?, '[]', ?, 1, NOW())`,
    [uid, storeHostLabel(sub), sub, title, JSON.stringify(settings)],
  );
  revalidatePath("/engine", "layout");
}

export async function saveStorefrontAction(_prev: ActionResult, fd: FormData): Promise<ActionResult> {
  const uid = await engineUid();
  const site = await one<{ id: number; subdomain: string; settings: string | null }>("SELECT id, subdomain, settings FROM user_websites WHERE user_id = ? ORDER BY id LIMIT 1", [uid]);
  if (!site) return fail("Create your storefront first.");

  let incoming: Partial<StorefrontSettings>;
  try {
    incoming = JSON.parse(field(fd, "settings")) as Partial<StorefrontSettings>;
  } catch {
    return fail("Couldn't read your changes. Refresh and try again.");
  }
  const tpl = await one<{ id: number; slug: string }>("SELECT id, slug FROM website_templates WHERE slug = ? AND is_active = 1", [String(incoming.template ?? "")]);
  if (!tpl) return fail("Pick one of the available designs.");

  let heroUpload: string | null = null;
  try {
    heroUpload = await saveUpload(fd.get("hero_upload") as File | null, `storefronts/${uid}`);
  } catch (e) {
    return fail(e instanceof UploadError ? e.message : "Hero image upload failed.");
  }

  {
    const before = parseSettings(site.settings);
    const gate = await storefrontGate(uid, {
      template: tpl.slug,
      currentTemplate: before.template,
      enabled: (Array.isArray(incoming.sections) ? incoming.sections : []).filter((x) => x?.enabled).map((x) => String(x.type)),
      wasEnabled: before.sections.filter((x) => x.enabled).map((x) => x.type),
    });
    if (gate) return fail(gate);
  }

  const sub = slugify(field(fd, "subdomain"));
  if (sub.length < 3) return fail("Your store address needs at least 3 letters or numbers.");
  if (sub !== site.subdomain && (await one("SELECT id FROM user_websites WHERE subdomain = ? AND id <> ?", [sub, site.id]))) {
    return fail(`${storeAddress(sub).replace(/^https?:\/\//, "")} is taken. Try another address.`);
  }

  const prev = parseSettings(site.settings);
  // Design tokens (colours, fonts, layout variants) are validated against allow-lists — unknown keys/values are dropped.
  const tokens = parseTokens(field(fd, "tokens"));
  const accent = typeof incoming.accent === "string" && /^#[0-9a-f]{6}$/i.test(incoming.accent) ? incoming.accent : undefined;
  const seen = new Set<string>();
  const sections = (Array.isArray(incoming.sections) ? incoming.sections : prev.sections)
    .filter((s) => SECTION_TYPES.includes(s.type) && !seen.has(s.id) && seen.add(s.id))
    .map((s) => ({ id: String(s.id).slice(0, 40), type: s.type, title: s.title ? String(s.title).slice(0, 80) : undefined, enabled: Boolean(s.enabled) }));
  const clip = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
  const contact = incoming.contact ?? {};
  const settings: StorefrontSettings = {
    template: tpl.slug,
    tagline: clip(incoming.tagline, 120),
    headline: clip(incoming.headline, 140) || prev.headline,
    intro: clip(incoming.intro, 600),
    heroImage: heroUpload ?? (clip(incoming.heroImage, 255) || prev.heroImage),
    accent,
    announcement: clip(incoming.announcement, 140) || undefined,
    sections: sections.length ? sections : DEFAULT_SECTIONS,
    contact: {
      phone: clip(contact.phone, 30) || undefined,
      email: clip(contact.email, 150) || undefined,
      whatsapp: clip(contact.whatsapp, 30) || undefined,
      address: clip(contact.address, 255) || undefined,
      instagram: clip(contact.instagram, 80) || undefined,
    },
  };
  const published = field(fd, "is_published") === "1" ? 1 : 0;
  await exec(
    `UPDATE user_websites SET template_id = ?, subdomain = ?, domain = ?, title = ?, settings = ?, is_published = ?,
       published_at = IF(? = 1 AND published_at IS NULL, NOW(), published_at), updated_at = NOW()
     WHERE id = ? AND user_id = ?`,
    [tpl.id, sub, storeHostLabel(sub), clip(fd.get("title"), 255) || settings.headline, JSON.stringify(settings), published, published, site.id, uid],
  );
  if (Object.keys(tokens).length) {
    await exec(
      `INSERT INTO sky_storefront_themes (website_id, tokens, heading_font, body_font) VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE tokens = VALUES(tokens), heading_font = VALUES(heading_font), body_font = VALUES(body_font)`,
      [site.id, JSON.stringify(tokens), tokens.headingFont ?? null, tokens.bodyFont ?? null],
    );
  } else {
    await exec("DELETE FROM sky_storefront_themes WHERE website_id = ?", [site.id]); // "Reset to template"
  }
  revalidatePath("/engine", "layout");
  revalidatePath(`/store/${sub}`);
  return ok(published ? "Storefront saved and live" : "Storefront saved as draft");
}
