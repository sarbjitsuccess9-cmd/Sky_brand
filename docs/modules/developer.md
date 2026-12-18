# Developer panel / Design Studio (`/admin/developer`)

One place where staff edit the look of the site **as code**, with the shipped **default** always kept next to the **current** copy and a one-click **Reset to default**. Permission module: `developer` (view / edit).

| Table (migration 180, seed 181) | Purpose |
|---|---|
| `sky_design_assets` | One row per editable item: `asset_key`, `kind`, `lang` (json/css), `default_code` (never edited from the UI), `current_code` (NULL = on the default), `is_paid` + `min_plan`, `audience` (site/store), `status` (live/draft), `version` |
| `sky_design_versions` | Every save / publish / reset / restore (history, "Restore" brings a version back as a draft) |

## What is editable and where it is applied
| Item (`asset_key`) | Applied by |
|---|---|
| `site.tokens` — brand colours + radius (JSON) | `getSiteDesignCss()` → `<style id="sky-design">` in the root layout. Only values that differ from the default are emitted (`:root:root{--color-brand:…}`), so Tailwind utilities (`bg-brand`, `text-ink`…) change site-wide. |
| `site.css` — free-form CSS | same style tag |
| `logo.style` — wordmark gradient/size (CSS for `.logo-grad`, `.logo-font`) | same style tag |
| `custom.<name>` — your own CSS or JSON snippets | CSS items go into the same style tag once published; JSON items are stored/versioned for future features |
| `auth.options` — Google button, simple sign-up, mobile field (optional/required/hidden), headings | `/login`, `/signup` (`AuthScreen options`), enforced in `signupAction` for "required" |
| `store.sections` — free/paid + minimum plan per store part (gallery, newsletter…) | `storefrontGate()` in `saveStorefrontAction` (a part already switched on is never taken away) |
| `template.<slug>` — every store design (`website_templates`) | Saving writes `website_templates.config` and `is_premium`; Reset writes the default back. Paid designs need the minimum plan in `saveStorefrontAction` and `changeDesignAction` (a store keeps the design it already has). "Show in picker" = `website_templates.is_active`. |

## Safety
- All code is validated before it is saved (`validate.ts`): CSS cannot contain `<`, `@import`, scripts, legacy IE hooks, unquoted/foreign `url()`; JSON is checked against a schema per kind. The public read re-validates, so a bad row can never reach a page.
- Published pages refresh immediately (`publicChanged("site")`); reads are cached 60 s and busted on write (`sky_design_assets` is in `MEMO_TABLES`).
- Every change is audited (`design.publish|draft|reset|restore|access|create`).
- Free/paid never removes something a store already uses.

## Not (yet) editable here
Occasion logos (`/admin/occasions`), PDF templates (`/admin/pdf`), plans (`/admin/plans`), app settings (`/admin/app-config`) have their own editors (linked from the Developer page). Layout blocks for extra store pages, subscription models and extra sign-up steps on user stores are planned as new `kind`s.
