-- Default design assets for Admin → Developer. INSERT IGNORE: re-running never overwrites a staff edit.
INSERT IGNORE INTO sky_design_assets (asset_key, kind, title, description, lang, default_code, audience) VALUES ('site.tokens','tokens','Colours, radius & brand tokens','Every colour and corner radius used across the site (buttons, cards, headers). Change a value and it is live everywhere.','json','{
  "colors": {
    "brand": "#004099", "brand-600": "#003580", "brand-700": "#002c6b", "brand-400": "#24b2ff", "brand-50": "#eaf5ff",
    "glow": "#24b2ff", "ink": "#05070d", "night": "#070b16", "mist": "#f3f6fb", "line": "#e3e8f1",
    "muted": "#5b6476", "faint": "#8e96a8", "gold": "#ffb020", "sale": "#e5484d", "ok": "#12b76a", "warn": "#f79009"
  },
  "radius": { "xl": "14px", "2xl": "20px", "3xl": "28px" }
}','site');
INSERT IGNORE INTO sky_design_assets (asset_key, kind, title, description, lang, default_code, audience) VALUES ('site.css','css','Global custom CSS','Free-form CSS loaded after the built-in styles on every public page.','css','/* Custom CSS for the whole site. Anything here loads after the built-in styles, on every page.
   Example: make buttons rounder  →  .btn { border-radius: 999px }
   Keep it to styling: <script>, @import and external code are blocked. */
','site');
INSERT IGNORE INTO sky_design_assets (asset_key, kind, title, description, lang, default_code, audience) VALUES ('logo.style','logo','Logo look (wordmark gradient & size)','CSS for the Sky-brand wordmark in the header, footer and app.','css','/* The Sky-brand wordmark\'s look. Change the gradient colours or size; "Reset to default" brings the original back. */
.logo-grad { background-image: linear-gradient(54deg, #004099, #24b2ff); }
.logo-grad-dark { background-image: linear-gradient(54deg, #2f8cf0, #7fd3ff); }
.logo-font { font-style: normal; }','site');
INSERT IGNORE INTO sky_design_assets (asset_key, kind, title, description, lang, default_code, audience) VALUES ('auth.options','auth','Sign in & sign up options','Google button, mobile field, simple one-step sign-up, and the headings shown on /login and /signup.','json','{
  "google": true,
  "simpleByDefault": true,
  "mobile": "optional",
  "signupTitle": "",
  "signupSubtitle": "",
  "loginTitle": "",
  "loginSubtitle": ""
}','site');
INSERT IGNORE INTO sky_design_assets (asset_key, kind, title, description, lang, default_code, audience) VALUES ('store.sections','sections','Store parts: free or paid','Which parts of a user\'s store (gallery, newsletter, testimonials…) are free and which need a paid plan.','json','{
  "hero": { "paid": false, "minPlan": null },
  "products": { "paid": false, "minPlan": null },
  "categories": { "paid": false, "minPlan": null },
  "banner": { "paid": false, "minPlan": null },
  "story": { "paid": false, "minPlan": null },
  "gallery": { "paid": false, "minPlan": null },
  "testimonials": { "paid": false, "minPlan": null },
  "faq": { "paid": false, "minPlan": null },
  "contact": { "paid": false, "minPlan": null },
  "newsletter": { "paid": false, "minPlan": null }
}','store');

-- Every store design (website_templates) becomes an editable asset: default = its config today; is_paid mirrors is_premium.
INSERT IGNORE INTO sky_design_assets (asset_key, kind, title, description, lang, default_code, is_paid, audience)
SELECT CONCAT('template.', slug), 'template', name, description, 'json', COALESCE(NULLIF(config, ''), '{}'), COALESCE(is_premium, 0), 'store' FROM website_templates;
