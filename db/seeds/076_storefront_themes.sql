-- Premium storefront templates + the font list for the storefront editor. Insert-only (re-runnable):
-- website_templates rows are matched by slug, sky_fonts by family. Template configs mirror TEMPLATE_DEFAULTS in
-- src/features/storefront/theme.ts (the code copy is the fallback).

INSERT IGNORE INTO website_templates (name, slug, description, preview_image, category, is_premium, is_active, config)
  VALUES ('Mono', 'mono', 'Minimal monochrome — big type, quiet grid, portrait product shots. For fashion, design and studios.', '/media/products/p-sunglasses.jpg', 'fashion', 1, 1, '{"bg": "#fafaf8", "ink": "#0a0a0a", "accent": "#0a0a0a", "soft": "#efefec", "font": "sans", "hero": "minimal", "radius": "none", "header": "minimal", "productLayout": "grid", "button": "underline", "density": "airy", "imageRatio": "portrait", "headingFont": "Inter Tight", "bodyFont": "Inter", "storyStyle": "quote", "testimonialStyle": "spotlight", "faqStyle": "columns", "contactStyle": "minimal"}');
INSERT IGNORE INTO website_templates (name, slug, description, preview_image, category, is_premium, is_active, config)
  VALUES ('Editorial', 'editorial', 'A magazine cover hero and an editorial product list in elegant serifs. For brands with a story.', '/media/banners/banner-studio-portrait.jpg', 'lifestyle', 1, 1, '{"bg": "#f6f1e8", "ink": "#1b1612", "accent": "#8c3b2a", "soft": "#ece4d6", "font": "serif", "hero": "cover", "radius": "none", "header": "centered", "productLayout": "list", "button": "outline", "density": "cozy", "imageRatio": "portrait", "headingFont": "Playfair Display", "bodyFont": "Source Serif 4", "storyStyle": "quote", "testimonialStyle": "spotlight", "contactStyle": "split"}');
INSERT IGNORE INTO website_templates (name, slug, description, preview_image, category, is_premium, is_active, config)
  VALUES ('Luxe Noir', 'luxe', 'Black and gold, full-bleed imagery and a slow carousel. For jewellery, perfume and premium goods.', '/media/products/p-perfume.jpg', 'luxury', 1, 1, '{"bg": "#0b0b0c", "ink": "#f4f1ea", "accent": "#c8a96a", "soft": "#161618", "font": "serif", "hero": "fullbleed", "radius": "none", "header": "centered", "productLayout": "carousel", "button": "outline", "density": "airy", "imageRatio": "tall", "headingCase": "upper", "headingFont": "Cormorant Garamond", "bodyFont": "Montserrat", "storyStyle": "split", "testimonialStyle": "spotlight", "contactStyle": "minimal"}');
INSERT IGNORE INTO website_templates (name, slug, description, preview_image, category, is_premium, is_active, config)
  VALUES ('Swiss Grid', 'swiss', 'Precise grid, red accents and a numbered product index. For architecture, tools and modern brands.', '/media/products/p-desk-lamp.jpg', 'design', 1, 1, '{"bg": "#ffffff", "ink": "#111111", "accent": "#e30613", "soft": "#f2f2f2", "font": "sans", "hero": "swiss", "radius": "none", "header": "split", "productLayout": "index", "button": "solid", "density": "compact", "imageRatio": "square", "headingFont": "Archivo", "bodyFont": "Inter", "storyStyle": "stats", "testimonialStyle": "wall", "faqStyle": "columns", "contactStyle": "minimal"}');
INSERT IGNORE INTO website_templates (name, slug, description, preview_image, category, is_premium, is_active, config)
  VALUES ('Soft Pastel', 'pastel', 'Rounded shapes, blush tones and friendly serif headings. For beauty, kids, gifting and wellness.', '/media/products/p-skincare-serum.jpg', 'beauty', 0, 1, '{"bg": "#fff6f2", "ink": "#2d2433", "accent": "#e8857a", "soft": "#ffe4da", "font": "serif", "hero": "blob", "radius": "xl", "header": "classic", "productLayout": "grid", "button": "pill", "density": "cozy", "imageRatio": "square", "headingFont": "Fraunces", "bodyFont": "Nunito", "storyStyle": "split", "testimonialStyle": "cards", "contactStyle": "cards"}');
INSERT IGNORE INTO website_templates (name, slug, description, preview_image, category, is_premium, is_active, config)
  VALUES ('Brutalist', 'brutal', 'Thick borders, hard shadows and loud uppercase type. For streetwear, drops and youth brands.', '/media/products/p-sneakers.jpg', 'streetwear', 1, 1, '{"bg": "#f4f1ea", "ink": "#000000", "accent": "#ffde00", "soft": "#ffffff", "font": "display", "hero": "brutal", "radius": "none", "header": "brutal", "productLayout": "grid", "button": "brutal", "density": "compact", "imageRatio": "square", "headingCase": "upper", "headingFont": "Archivo Black", "bodyFont": "Space Mono", "storyStyle": "stats", "testimonialStyle": "wall", "faqStyle": "columns", "contactStyle": "split"}');
INSERT IGNORE INTO website_templates (name, slug, description, preview_image, category, is_premium, is_active, config)
  VALUES ('Nordic Air', 'nordic', 'Lots of air, sage tones and a calm masonry grid. For home, decor, ceramics and slow living.', '/media/products/p-armchair.jpg', 'home', 0, 1, '{"bg": "#f5f5f0", "ink": "#2b2e2a", "accent": "#6b8f71", "soft": "#e9e9e2", "font": "sans", "hero": "airy", "radius": "md", "header": "centered", "productLayout": "masonry", "button": "pill", "density": "airy", "imageRatio": "portrait", "headingFont": "Manrope", "bodyFont": "Manrope", "storyStyle": "quote", "testimonialStyle": "spotlight", "contactStyle": "split"}');
INSERT IGNORE INTO website_templates (name, slug, description, preview_image, category, is_premium, is_active, config)
  VALUES ('Gallery', 'gallery', 'Edge-to-edge image wall with the header floating over it. For art, photography and visual products.', '/media/products/p-handbag.jpg', 'art', 1, 1, '{"bg": "#ffffff", "ink": "#111111", "accent": "#111111", "soft": "#f3f3f3", "font": "display", "hero": "gallery", "radius": "none", "header": "transparent", "productLayout": "bleed", "button": "underline", "density": "compact", "imageRatio": "portrait", "headingFont": "Syne", "bodyFont": "DM Sans", "storyStyle": "split", "testimonialStyle": "wall", "contactStyle": "minimal"}');
INSERT IGNORE INTO website_templates (name, slug, description, preview_image, category, is_premium, is_active, config)
  VALUES ('Handmade', 'kraft', 'Warm paper tones and handwritten headings. For bakeries, crafts, candles and small-batch makers.', '/media/products/p-candle.jpg', 'crafts', 0, 1, '{"bg": "#f7f0e3", "ink": "#3b2a1a", "accent": "#b5542c", "soft": "#efe3cc", "font": "sans", "hero": "blob", "radius": "lg", "header": "classic", "productLayout": "masonry", "button": "pill", "density": "cozy", "imageRatio": "portrait", "headingFont": "Caveat", "bodyFont": "Outfit", "storyStyle": "split", "testimonialStyle": "cards", "contactStyle": "cards"}');
INSERT IGNORE INTO website_templates (name, slug, description, preview_image, category, is_premium, is_active, config)
  VALUES ('Neon Future', 'neon', 'Dark, glowing and bold. For gadgets, EV, gaming and creator brands.', '/media/products/p-headphones.jpg', 'tech', 1, 1, '{"bg": "#07070d", "ink": "#f2f2ff", "accent": "#a855f7", "soft": "#12121f", "font": "display", "hero": "minimal", "radius": "lg", "header": "minimal", "productLayout": "carousel", "button": "pill", "density": "cozy", "imageRatio": "square", "headingFont": "Unbounded", "bodyFont": "Sora", "storyStyle": "stats", "testimonialStyle": "wall", "contactStyle": "split"}');

INSERT IGNORE INTO sky_fonts (family, category, weights, sort_order) VALUES
  ('Inter', 'sans', '400;500;600;700;800', 0),
  ('Inter Tight', 'sans', '400;500;600;700;800', 10),
  ('Manrope', 'sans', '400;500;600;700;800', 20),
  ('DM Sans', 'sans', '400;500;600;700', 30),
  ('Plus Jakarta Sans', 'sans', '400;500;600;700;800', 40),
  ('Outfit', 'sans', '300;400;500;600;700', 50),
  ('Poppins', 'sans', '400;500;600;700', 60),
  ('Montserrat', 'sans', '400;500;600;700', 70),
  ('Nunito', 'sans', '400;600;700;800', 80),
  ('Work Sans', 'sans', '400;500;600;700', 90),
  ('Archivo', 'sans', '400;500;600;700;800;900', 100),
  ('Space Grotesk', 'sans', '400;500;600;700', 110),
  ('Sora', 'sans', '400;500;600;700;800', 120),
  ('Urbanist', 'sans', '400;500;600;700;800', 130),
  ('Hind', 'sans', '400;500;600;700', 140),
  ('Playfair Display', 'serif', '400;500;600;700;800', 150),
  ('Cormorant Garamond', 'serif', '400;500;600;700', 160),
  ('Fraunces', 'serif', '400;500;600;700;800', 170),
  ('DM Serif Display', 'serif', '400', 180),
  ('Libre Baskerville', 'serif', '400;700', 190),
  ('Lora', 'serif', '400;500;600;700', 200),
  ('Source Serif 4', 'serif', '400;600;700', 210),
  ('Instrument Serif', 'serif', '400', 220),
  ('Marcellus', 'serif', '400', 230),
  ('Syne', 'display', '500;600;700;800', 240),
  ('Bricolage Grotesque', 'display', '400;500;600;700;800', 250),
  ('Archivo Black', 'display', '400', 260),
  ('Bebas Neue', 'display', '400', 270),
  ('Unbounded', 'display', '400;500;600;700;800', 280),
  ('JetBrains Mono', 'mono', '400;500;700', 290),
  ('IBM Plex Mono', 'mono', '400;500;600;700', 300),
  ('Space Mono', 'mono', '400;700', 310),
  ('Caveat', 'script', '400;600;700', 320),
  ('Dancing Script', 'script', '400;600;700', 330);
