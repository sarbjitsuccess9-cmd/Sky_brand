-- Storefront design system.
-- sky_storefront_themes: the owner's design tokens per storefront (user_websites.id). JSON keys: bg, ink, accent, soft,
--   radius, density, button, imageRatio, header, hero, productLayout, headingFont, bodyFont, headingCase,
--   storyStyle, testimonialStyle, faqStyle, contactStyle (validated by src/features/storefront/tokens.ts → parseTokens).
--   No row = the template's defaults. Content (headline, sections, contact) stays in user_websites.settings.
-- sky_fonts: Google Fonts the editor offers (add a row to offer a new font; family must exist on fonts.google.com).
CREATE TABLE IF NOT EXISTS sky_storefront_themes (
  website_id   INT          NOT NULL PRIMARY KEY,          -- user_websites.id
  tokens       LONGTEXT     NULL,
  heading_font VARCHAR(80)  NULL,                          -- copy of tokens.headingFont for reporting
  body_font    VARCHAR(80)  NULL,
  updated_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sky_fonts (
  id         INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  family     VARCHAR(80)  NOT NULL,
  category   ENUM('sans','serif','display','mono','script') NOT NULL DEFAULT 'sans',
  weights    VARCHAR(60)  NOT NULL DEFAULT '400;700',
  is_active  TINYINT(1)   NOT NULL DEFAULT 1,
  sort_order INT          NOT NULL DEFAULT 0,
  UNIQUE KEY uq_sky_fonts_family (family)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
