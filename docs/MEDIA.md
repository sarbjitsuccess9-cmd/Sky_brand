# Media (images & videos)

All photos and videos live in `public/media/` and are served at `/media/...`. Code never hard-codes a
file path: it uses the **slots** in `src/lib/media.ts`.

```ts
import { media, businessImage } from "@/lib/media";

<img src={media.product.perfume} alt="Black glass perfume bottle" loading="lazy" />
<video src={media.video.city.src} poster={media.video.city.poster} autoPlay muted loop playsInline />
<img src={businessImage(module.category)} alt="" />   // business_modules.category → picture
```

## Folders and sizes

| Folder | Used for | Size (px) | Max weight |
|---|---|---|---|
| `hero/` | Home hero slider | 1920×1080 | 500 KB |
| `banners/` | Wide promo banners | 1920×960 | 400 KB |
| `business/` | Industries, business types | 1200×900 | 300 KB |
| `wizard/` | Business Engine wizard cards | 1200×900 | 300 KB |
| `categories/` | Shop categories | 800×800 | 300 KB |
| `products/` | Product shots (seed catalog) | 900×900 | 300 KB |
| `people/` | Personas, founders, advisors | 800×1000 | 300 KB |
| `video/` | Background clips + posters | 1280×720 H.264, no audio, ≤4 MB | — |
| `brand/` | Logo, mark (SVG), `og-image.jpg` 1200×630 | — | — |

JPEGs are progressive mozjpeg at quality ~80 with metadata stripped. Videos are 8–15 s, `-movflags +faststart`,
and every video has a poster `.jpg` with the same name.

## Lighter copies (WebP + hero thumbs)

`npm run media:optimize` writes a `.webp` next to every JPEG (about 30% fewer bytes, same picture) and 64×64 hero button thumbnails in `hero/thumbs/`, and lists them in `src/lib/mediaWebp.json`. `<Img>`, the home hero and the product gallery offer the WebP to browsers that can show it and keep the JPEG as fallback. **After adding or swapping a photo, run it again and commit the new `.webp`** — a photo that is not listed is simply served as the JPEG. Videos below the fold use `LazyVideo` (starts downloading ~400 px before it scrolls into view; the poster shows meanwhile).

## Swap a file (no code change)

1. Prepare the replacement at the size in the table above (crop to fill, keep the subject centred).
2. Save it over the old file **with the same name**, e.g. `public/media/products/p-perfume.jpg`.
3. Update its row in `public/media/CREDITS.md` (or delete the row if it is your own photo).
4. Run `npm run media:optimize`; if browsers/Cloudflare still show the old picture, purge that URL (media files are cached 7 days in browsers, 30 days on a CDN).

To add a new slot: put the file in the right folder, add a key to `src/lib/media.ts`, add a prompt entry to
`scripts/media-prompts.json`, and a credits row.

## Presenter video

`video/presenter.mp4` is a **placeholder** (36 s) cut from stock clips with text overlays carrying the founder
script: *"Finally — after half of your success years, you want to start your business. Don't waste any more time.
Let's begin — without touching your success hours."* then the five steps — 01 Your Idea · 02 Your Domain ·
03 Your Documentation · 04 Your Market · 05 Straight to Orders — and a Sky Brand end card. Replace it with the
recorded presenter (1280×720 or 1920×1080 MP4, H.264, ideally ≤ 8 MB) and update `video/presenter.jpg`.

## Where the current files come from

Free-licensed stock, recorded file-by-file in `public/media/CREDITS.md`:
- **Burst** (Shopify Stock Photos) — free commercial use, no attribution required; don't resell the photos.
- **Mixkit** — free commercial video licence, no attribution required.
- **NASA Black Marble** (via Wikimedia Commons) — public domain (`hero-globe`, `banner-global-network`).

## Generating with AI (Gemini / Veo / OpenAI)

`scripts/generate-media.mjs` creates any slot from the prompts in `scripts/media-prompts.json`
(one entry per slot: `path`, `aspect`, final `size`, `prompt`).

```bash
npm run media:generate -- --dry-run                 # what would be generated
npm run media:generate -- --only=hero-city --force  # regenerate one slot (substring of the path)
npm run media:generate -- --force                   # regenerate everything (replaces the stock files)
```

- Images: `gemini-3-pro-image`, then `gemini-2.5-flash-image`; falls back to OpenAI `gpt-image-1` when
  `OPENAI_API_KEY` is set. Output is cropped to the slot size and saved as JPEG.
- Videos: Veo `veo-3.1-fast-generate-preview` (8 s, 16:9), re-encoded with ffmpeg, poster frame refreshed.
- Existing files are skipped unless `--force`. Keys come from `.env.local` (`GEMINI_API_KEY`, `OPENAI_API_KEY`).

**Status:** the project's current Gemini key is on the **free tier**, which allows **0** image requests and has
no Veo access, so the script stops with `quota exhausted (429)`. Enable billing on the Google AI Studio project
(or add an `OPENAI_API_KEY`), then run the commands above. After a successful run, update `CREDITS.md`
(AI-generated rows: creator "Generated with Gemini/Veo", licence "Sky Brand owned"). Once you no longer need it,
the script and prompts file can be deleted.

## Round 8 · Production content imagery (`samples/`, `editorial/`)

- `public/media/samples/<key>.jpg|.webp` (900x900) — product photos for the labelled **Sample** brands. `public/media/editorial/<key>.jpg|.webp` (1600x1000) — wide images for posts and guides.
- Source: **Unsplash** (https://unsplash.com/license — free for commercial use, no attribution required; the photos may not be sold unaltered as-is or used to build a competing photo service). Each file is fetched by photo id from `images.unsplash.com`; the id list lives in `scripts/content/images.json` and `node scripts/content/fetch-images.mjs` re-downloads and crops them (`fit=crop&crop=entropy&q=78`). Run `npm run media:optimize` afterwards to write the `.webp` copies.
- Photographer names are not recorded per file (not needed by the licence); the source URL pattern is `https://images.unsplash.com/photo-<id>`. Photos showing another company's visible brand or logo (fashion houses, sportswear, tech) were left out on purpose.
- Some sample products reuse existing Burst images from `public/media/products/` (see CREDITS.md).
- `public/media/samples/logos/*.svg` — 12 monogram logos drawn for the sample brands by `scripts/content/build-seeds.mjs` (Sky Brand originals).
- No images were taken from Pinterest or any site that forbids re-use. Pexels, Pixabay and Gemini were not reachable from the build environment.
