import type { Metadata } from "next";
import { AI_BOTS, getSeoSettings } from "@/features/seo/settings";
import { listAllHandles } from "@/features/seo/social";
import { deleteSocialAction, saveSettingsAction, saveSocialAction } from "@/features/seo/actions";
import { Box, Btn, F, inputCls } from "@/features/seo/components/AdminBits";

export const metadata: Metadata = { title: "SEO settings" };

export default async function SeoSettingsPage() {
  const [s, handles] = await Promise.all([getSeoSettings(), listAllHandles()]);
  const field = (k: string, label: string, hint?: string) => <F key={k} label={label} hint={hint}><input name={k} defaultValue={s[k]} className={inputCls} /></F>;
  return (
    <>
      <form action={saveSettingsAction} className="space-y-5">
        <Box title="Organisation and verification">
          <div className="grid gap-3 md:grid-cols-3">
            {field("org_name", "Brand name")}{field("org_legal_name", "Registered company name", "Used in legal pages and Organization JSON-LD")}{field("twitter_handle", "X / Twitter handle")}
            {field("grievance_name", "Grievance officer name")}{field("grievance_email", "Grievance / privacy email")}{field("org_description", "Short description")}
            {field("gsc_verification", "Google Search Console meta content", "Search Console → Settings → Ownership verification → HTML tag: paste only the content value")}
            {field("bing_verification", "Bing Webmaster verification content")}{field("ga_measurement_id", "Google Analytics measurement ID", "G-XXXXXXXXXX. Add a consent banner if you enable it")}
            {field("gtm_id", "Google Tag Manager ID", "GTM-XXXXXXX")}
          </div>
        </Box>
        <Box title="Local pages quality gate and refresh thresholds">
          <div className="grid gap-3 md:grid-cols-4">{field("local_min_items", "State page: min real items without guidance")}{field("local_min_city_items", "City / category page: min real items to be indexable")}{field("stale_days", "Stale after (days)")}{field("stale_min_views", "Low engagement below (views)")}</div>
        </Box>
        <Box title="AI crawler policy (robots.txt)">
          <p className="mb-3 text-[12px] text-muted">Allow lets the crawler read public pages; deny adds Disallow: / for that bot. Private areas are always blocked. robots.txt is advisory, so well-behaved bots follow it.</p>
          <div className="mb-3 max-w-xl">{field("content_signal", "Content-Signal line (what crawlers may do with your content)", "Format: search=yes, ai-input=yes, ai-train=no. search = show in search results, ai-input = use in AI answers, ai-train = train AI models. Leave empty to publish no signal.")}</div>
          <div className="grid gap-2 md:grid-cols-2">{AI_BOTS.map((b) => <F key={b.key} label={`${b.ua} — ${b.label}`}><select name={b.key} defaultValue={s[b.key]} className={inputCls}><option>allow</option><option>deny</option></select></F>)}</div>
        </Box>
        <Btn>Save settings</Btn>
      </form>
      <Box title="Social handles">
        <p className="mb-3 text-[12px] text-muted">Used in the footer, Organization sameAs, share cards and the app config. Rows marked placeholder are hidden publicly until you tick off the placeholder box with the real URL.</p>
        <ul className="space-y-2">{handles.map((h) => (
          <li key={h.id}><form action={saveSocialAction} className="grid items-end gap-2 rounded-xl border border-line p-2 md:grid-cols-[110px_1fr_1.6fr_130px_70px_auto_auto]">
            <input type="hidden" name="id" value={h.id} />
            <F label="Platform"><input name="platform" defaultValue={h.platform} className={inputCls} /></F><F label="Label"><input name="label" defaultValue={h.label} className={inputCls} /></F>
            <F label="URL"><input name="url" defaultValue={h.url} className={inputCls} /></F><F label="Handle"><input name="handle" defaultValue={h.handle ?? ""} className={inputCls} /></F>
            <F label="Sort"><input name="sort_order" type="number" defaultValue={h.sort_order} className={inputCls} /></F>
            <div className="flex flex-col text-[12px]"><label><input type="checkbox" name="is_active" defaultChecked={h.is_active === 1} /> active</label><label><input type="checkbox" name="is_placeholder" defaultChecked={h.is_placeholder === 1} /> placeholder</label></div>
            <Btn tone="line">Save</Btn></form>
            <form action={deleteSocialAction} className="mt-1"><input type="hidden" name="id" value={h.id} /><button className="text-[11px] text-sale underline">remove</button></form></li>))}</ul>
        <form action={saveSocialAction} className="mt-4 grid items-end gap-2 md:grid-cols-[110px_1fr_1.6fr_130px_auto]">
          <F label="Platform"><input name="platform" required className={inputCls} placeholder="threads" /></F><F label="Label"><input name="label" required className={inputCls} /></F><F label="URL"><input name="url" required className={inputCls} /></F><F label="Handle"><input name="handle" className={inputCls} /></F>
          <input type="hidden" name="is_active" value="1" /><Btn>Add</Btn></form>
      </Box>
    </>
  );
}
