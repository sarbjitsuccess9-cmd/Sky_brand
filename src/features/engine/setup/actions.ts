"use server";

import { storeHostLabel } from "@/lib/storeHost";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { exec, one } from "@/lib/db";
import { slugify } from "@/lib/format";
import { saveUpload } from "@/lib/storage";
import { engineUid } from "@/features/engine/shared/context";
import { getEntrepreneur } from "@/features/accounts/entrepreneurs";
import { businessTypeForWizard } from "@/features/business/queries";
import { COUNTRIES, PLATFORMS, modelsFor, pickTemplate } from "@/features/onboarding/data";
import { moduleImage } from "@/features/onboarding/images";
import { buildLogoSvg, normaliseStyle } from "@/features/onboarding/logo";
import { DEFAULT_SECTIONS, type StorefrontSettings } from "@/features/storefront/types";
import { isSetupComplete, parsePreference, setupDone, SETUP_STEPS } from "./complete";
import { loadSetupRows, suggestTypeSlugs } from "./queries";

export type SetupResult = { ok: true; suggestions?: string[]; logo?: string } | { ok: false; error: string };
const bad = (error: string): SetupResult => ({ ok: false, error });

const asset = z.string().regex(/^\/(uploads|media)\/[\w\-./]+$/, "Invalid file").nullable().optional();
const schemas = {
  idea: z.object({ idea: z.string().trim().min(3, "Tell us a little more — at least a few words.").max(100, "Keep it short — 100 characters or less.") }),
  type: z.object({ typeKey: z.string().trim().min(1, "Pick the closest business type.").max(80) }),
  brand: z.object({
    name: z.string().trim().min(2, "Your brand needs a name (at least 2 letters).").max(80),
    logoUrl: asset,
    logoStyle: z.object({ shape: z.string(), bg: z.string(), fg: z.string(), font: z.string() }).partial().optional(),
  }),
  where: z.object({ country: z.string().length(2), state: z.string().trim().min(1, "Choose your state or region.").max(60), city: z.string().trim().max(60) }),
  platforms: z.object({ platforms: z.array(z.string()).min(1, "Pick at least one way you sell.") }),
  phone: z.object({ phone: z.string().trim().regex(/^[0-9+\s-]{8,15}$/, "Enter a valid mobile number."), confirm: z.literal(true, { error: "Please confirm this is your number." }) }),
} as const;

/** Merge keys into eb_vendor_list.business_preference (same JSON the /start wizard writes). */
async function mergePreference(uid: number, patch: Record<string, unknown>) {
  const r = await one<{ business_preference: string | null }>("SELECT business_preference FROM eb_vendor_list WHERE id = ?", [uid]);
  const cur = parsePreference(r?.business_preference ?? null);
  await exec("UPDATE eb_vendor_list SET business_preference = ? WHERE id = ?", [JSON.stringify({ source: "setup", ...cur, ...patch }), uid]);
}

/** Saves one mandatory step. Every write is for the signed-in entrepreneur only. */
export async function saveSetupStepAction(step: string, data: unknown): Promise<SetupResult> {
  const uid = await engineUid();
  if (!(SETUP_STEPS as readonly { key: string }[]).some((s) => s.key === step)) return bad("Unknown step.");

  if (step === "idea") {
    const p = schemas.idea.safeParse(data);
    if (!p.success) return bad(p.error.issues[0]?.message ?? "Check your answer.");
    const { idea } = p.data;
    await exec("UPDATE eb_vendor_list SET business_subcategory = ? WHERE id = ?", [idea, uid]);
    await mergePreference(uid, { idea });
    const has = await one("SELECT id FROM eb_ideas WHERE user_id = ? LIMIT 1", [uid]);
    if (!has) await exec("INSERT INTO eb_ideas (user_id, title, stage) VALUES (?, ?, 'idea')", [uid, idea.slice(0, 160)]);
    return { ok: true, suggestions: await suggestTypeSlugs(idea) };
  }

  if (step === "type") {
    const p = schemas.type.safeParse(data);
    if (!p.success) return bad(p.error.issues[0]?.message ?? "Pick a business type.");
    const key = p.data.typeKey;
    if (key === "custom_idea") {
      await exec("UPDATE eb_vendor_list SET business_category = 'custom_idea' WHERE id = ?", [uid]);
      await mergePreference(uid, { typeKey: null, businessType: null });
      return { ok: true };
    }
    const t = await businessTypeForWizard(key);
    if (!t) return bad("We couldn't find that business type.");
    const mod = t.moduleKey ? await one<{ id: number }>("SELECT id FROM business_modules WHERE module_key = ? AND is_active = 1", [t.moduleKey]) : null;
    await exec("UPDATE eb_vendor_list SET business_category = ?, industry_sector = COALESCE(?, industry_sector) WHERE id = ?", [(t.moduleKey ?? t.slug).slice(0, 100), t.legacyCategory, uid]);
    if (mod) await exec("INSERT IGNORE INTO user_modules (user_id, module_id, plan_type, is_active) VALUES (?, ?, 'free', 1)", [uid, mod.id]);
    await mergePreference(uid, { typeKey: t.moduleKey ?? t.slug, businessType: t.slug });
    return { ok: true };
  }

  if (step === "brand") {
    const p = schemas.brand.safeParse(data);
    if (!p.success) return bad(p.error.issues[0]?.message ?? "Check your brand name.");
    const { name, logoStyle } = p.data;
    let logo = p.data.logoUrl ?? null;
    if (!logo && logoStyle) {
      const svg = buildLogoSvg(name, normaliseStyle(logoStyle as never));
      logo = await saveUpload(new File([svg], "logo.svg", { type: "image/svg+xml" }), "onboarding/logo").catch(() => null);
    }
    await exec("UPDATE eb_vendor_list SET business_name = ?, profile_image = COALESCE(?, profile_image) WHERE id = ?", [name, logo, uid]);
    return { ok: true, logo: logo ?? undefined };
  }

  if (step === "where") {
    const p = schemas.where.safeParse(data);
    if (!p.success) return bad(p.error.issues[0]?.message ?? "Check your location.");
    const c = COUNTRIES.find((x) => x.code === p.data.country);
    if (!c || !c.states.includes(p.data.state)) return bad("Choose a country and one of its states.");
    await exec("UPDATE eb_vendor_list SET business_country = ?, business_state = ?, business_city = ? WHERE id = ?", [c.name, p.data.state, p.data.city || null, uid]);
    return { ok: true };
  }

  if (step === "platforms") {
    const p = schemas.platforms.safeParse(data);
    if (!p.success) return bad(p.error.issues[0]?.message ?? "Pick a platform.");
    const keys = p.data.platforms.filter((k) => PLATFORMS.some((x) => x.key === k));
    if (!keys.length) return bad("Pick at least one way you sell.");
    for (const id of new Set(keys.flatMap((k) => PLATFORMS.find((x) => x.key === k)?.moduleIds ?? []))) {
      await exec("INSERT INTO user_modules (user_id, module_id, plan_type, is_active) VALUES (?, ?, 'free', 1) ON DUPLICATE KEY UPDATE is_active = 1", [uid, id]);
    }
    await mergePreference(uid, { platforms: keys });
    const bm = modelsFor(keys); // cart, routes, rooms, slots, tickets, quotes, listings, portfolio
    await exec("INSERT INTO sky_biz_models (eb_vendor_id, primary_model, models) VALUES (?,?,?) ON DUPLICATE KEY UPDATE primary_model = VALUES(primary_model), models = VALUES(models)", [uid, bm.primary, bm.models.join(",")]);
    return { ok: true };
  }

  const p = schemas.phone.safeParse(data);
  if (!p.success) return bad(p.error.issues[0]?.message ?? "Check your number.");
  await exec("UPDATE eb_vendor_list SET mobile = ? WHERE id = ?", [p.data.phone, uid]);
  await mergePreference(uid, { phoneConfirmedAt: new Date().toISOString() });
  return { ok: true };
}

/** All six steps done → build the storefront the wizard would have built, then open the dashboard. */
export async function finishSetupAction(): Promise<SetupResult> {
  const uid = await engineUid();
  const me = await getEntrepreneur(uid);
  const rows = await loadSetupRows(uid);
  const done = setupDone(rows);
  const missing = SETUP_STEPS.find((s) => !done[s.key]);
  if (!me || missing || !isSetupComplete(me, rows)) return bad(`One more thing: ${missing?.label ?? "a step"} still needs an answer.`);

  const pref = parsePreference(rows.business_preference);
  const brand = rows.business_name ?? me.business_name ?? "My store";
  const platforms = (pref.platforms ?? []).filter((k) => PLATFORMS.some((x) => x.key === k));
  const skyType = pref.businessType ? await businessTypeForWizard(pref.businessType) : null;
  const mod = pref.typeKey ? await one<{ module_key: string; name: string; category: string | null }>("SELECT module_key, name, category FROM business_modules WHERE module_key = ?", [pref.typeKey]) : null;
  const typeName = skyType?.name ?? mod?.name ?? "";
  const templateSlug = skyType?.template ?? pickTemplate(mod?.module_key ?? null, skyType?.legacyCategory ?? mod?.category ?? null, platforms, "");

  const site = await one<{ id: number }>("SELECT id FROM user_websites WHERE user_id = ? LIMIT 1", [uid]);
  let slug = "";
  if (!site) {
    const root = slugify(brand).slice(0, 48) || "my-store";
    slug = root;
    for (let i = 2; await one("SELECT id FROM user_websites WHERE subdomain = ? LIMIT 1", [slug]); i++) slug = `${root}-${i}`;
    const template = await one<{ id: number }>("SELECT id FROM website_templates WHERE slug = ? LIMIT 1", [templateSlug]);
    const city = rows.business_city ?? "";
    const b2b = platforms.length > 0 && platforms.every((p) => ["b2b", "manufacturing", "import_export"].includes(p));
    const idea = pref.idea || rows.business_subcategory || "";
    const settings: StorefrontSettings = {
      template: templateSlug,
      tagline: `made with care in ${city || rows.business_state}.`.toLowerCase(),
      headline: idea ? idea.replace(/\.?$/, ".") : `${typeName || "Something new"}, by ${brand}.`,
      intro: `${brand} is a new ${typeName.toLowerCase() || "business"} on Sky Brand${city ? ` from ${city}` : ""}. Every order is tracked, packed with care and backed by easy returns.`,
      heroImage: skyType?.image ?? moduleImage(mod?.module_key, mod?.category ?? null),
      announcement: b2b ? "Wholesale enquiries welcome · GST invoice · Pan-India freight" : "Free delivery over ₹999 · Easy 7-day returns",
      sections: DEFAULT_SECTIONS,
      contact: { phone: rows.mobile || undefined, whatsapp: rows.mobile || undefined, email: me.email, address: [city, rows.business_state, rows.business_country].filter(Boolean).join(", ") },
    };
    await exec(
      `INSERT INTO user_websites (user_id, template_id, domain, is_custom_domain, subdomain, title, pages, settings, is_published, published_at)
       VALUES (?, ?, ?, 0, ?, ?, ?, ?, 1, NOW())`,
      [uid, template?.id ?? 1, storeHostLabel(slug), slug, brand, JSON.stringify([{ slug: "home", title: "Home" }, { slug: "shop", title: "Shop" }, { slug: "about", title: "About" }, { slug: "contact", title: "Contact" }]), JSON.stringify(settings)],
    );
  }

  // A human from the team + a hello (only if they have no advisor yet)
  const hasAdvisor = await one("SELECT id FROM user_advisors WHERE user_id = ? LIMIT 1", [uid]);
  if (!hasAdvisor) {
    const advisor = await one<{ id: number; name: string }>(
      `SELECT a.id, a.name FROM operations_advisors a LEFT JOIN user_advisors ua ON ua.advisor_id = a.id
       WHERE a.is_active = 1 GROUP BY a.id, a.name, a.max_clients ORDER BY COUNT(ua.id) / GREATEST(a.max_clients, 1), a.id LIMIT 1`,
    );
    if (advisor) {
      await exec("INSERT INTO user_advisors (user_id, advisor_id, is_primary) VALUES (?, ?, 1)", [uid, advisor.id]);
      await exec("INSERT INTO eb_messages (user_id, sender, staff_id, body) VALUES (?, 'team', ?, ?)", [
        uid, advisor.id, `Hi ${me.name.split(" ")[0] || "there"}, I'm ${advisor.name} from Sky Brand. ${brand} is set up — I'll help with documents, your catalogue and your first orders. Reply here any time.`,
      ]);
    }
  }
  await exec("UPDATE eb_vendor_list SET profile_completion_percentage = GREATEST(profile_completion_percentage, 60) WHERE id = ?", [uid]);
  (await cookies()).set("sky_welcome", "1", { path: "/", maxAge: 300, sameSite: "lax" });
  redirect("/engine");
}
