# Design system

**Direction:** premium, dense, magazine-meets-commerce. Blue · white · black. Light content areas broken by deep
"night" bands with glow. Every section carries imagery or video — no text walls, no empty cubicle space.
References the founder gave: a dense Sky Brand e-commerce home (structure), a red/black bold portfolio (big type, numbered stats),
NORD (huge headline over a product on a stone plinth, sand tones), AERIS (airy glass cards over misty landscapes),
a dark purple-glow agency site (glowing service cards), and a motion-graphics studio (marquees, kinetic type).

## Tokens (`src/app/globals.css`)
- Colour: `brand` #1463FF (+50…800), `glow` #22D3EE, `ink` #05070D, `night` / `night-2` / `night-3` dark bands, `mist` light bands, `line` borders, `muted` / `faint` text, `gold` deals, `sale` red, `ok` green, `sand` editorial beige, `crimson`, `violet` for one-off accents.
- Type: `font-display` (Bricolage Grotesque — headings, bold/extrabold, tight tracking), `font-sans` (Inter — body), `font-serif` italic (Instrument Serif — the emotional accent word, e.g. "Turn your idea into a *business*"), `font-mono` (labels/eyebrows via `.eyebrow`).
- Width: `.wrap` = max 1560px with 16/24/32px gutters. Hero/banners can go full-bleed.
- Radius: cards `rounded-2xl`, big panels `rounded-3xl`, pills `rounded-full`.
- Shadows: `shadow-card`, `shadow-lift` (hover), `shadow-glow` (blue CTAs).
- Utilities: `.eyebrow`, `.text-gradient` (on dark), `.text-gradient-brand` (on light), `.glass` / `.glass-light`, `.grid-lines` / `.grid-lines-dark`, `.noise`, `.skeleton`, `.no-scrollbar`, `.pb-safe` / `.pt-safe`.
- Animations: `animate-marquee`, `animate-float`, `animate-pan` (slow Ken-Burns for images), `animate-pulse-ring`, `animate-shimmer`.

## Kit (`src/components`)
- `ui/Button.tsx` — `Button`, `ButtonLink` (variants primary/dark/light/outline/ghost/glass/danger, sizes sm/md/lg, `arrow`).
- `ui/Form.tsx` — `Input`, `Textarea`, `Select`, `Label`, `Field`, `FormError`.
- `ui/Bits.tsx` — `Badge`, `SectionHeading` (eyebrow + title + italic accent + "View all"), `Price`, `Rating`, `Avatar`, `EmptyState`, `Card`, `Img`.
- `ui/Interactive.tsx` (client) — `Countdown`, `Carousel` (Embla), `Sheet` (bottom sheet on phones), `Tabs`.
- `ui/Toast.tsx` — `useToast().toast({kind,title,body,actions})`.
- `ui/LiquidGlass.tsx` (client) — `LiquidToggle` (switch) and `LiquidSlider` (range): a white knob that swells into a glass lens while pressed (SVG goo filter + inset shadows; styles in `ui/liquid-glass.css`). Colours inherit via `--lq-checked` / `--lq-unchecked` / `--lq-surface` / `--lq-lens-track`. `name` renders a form value. Used for the presenter volume, "Compare every plan", shop filters and Seller Hub switches.
- Overlays (full-screen loaders, drawers) render through `BodyPortal` from `layout/HeaderClient.tsx` — anything with `backdrop-blur`, `transform` or `filter` traps `position: fixed` children.
- `motion/Motion.tsx` — `Reveal`, `Marquee`, `CountUp`, `Parallax`, `SmoothScroll`.
- `features/catalog/components/ProductCard.tsx` — the only product tile; use it everywhere.

## Rules
- Density: product rails show 6 across on desktop, 2 on phones. Pair every promo block with an image or video.
- Headlines are short and sized for reading (hero ≤ 64px desktop); never let one sentence span the whole screen height.
- Use real imagery from `src/lib/media.ts` with `<Img>` / `<video autoPlay muted loop playsInline poster>`.
- Motion: entrance reveals, hover lifts (`hover:-translate-y-1`), image zoom on hover, marquees for logos/industries. Respect reduced motion (handled globally).
- Mobile = app: bottom tab bar (site), sticky action bars, bottom sheets, 44px tap targets, safe areas.
- Copy is emotional and specific: "Start your business tonight", "Your first order before your coffee goes cold".

## Logo (Sky-brand wordmark)
`src/components/layout/Logo.tsx`: flipped gradient "S" + gradient "ky" + "-brand", set in the **Betanty** font (`.logo-font`, `.logo-grad`, `.logo-grad-dark` in `globals.css`). The font file is licensed (free for personal use only) and is not in the repo — drop it at `public/fonts/betanty.woff2|otf|ttf` (see `public/fonts/README.md`). `Mark` = the flipped S on a dark tile for panel headers/loaders. Home-screen/PWA icons are raster files and still show the old mark until regenerated with `npm run native:icons`.

## Magazine type scale (Round 8 · I)
Hub pages and section openers use the editorial classes in `src/features/intent/editorial.css` (`.mag-kicker`, `.mag-title`, `.mag-display`, `.mag-lede`, `.mag-accent`) through `SectionHeading` and `components/ui/Editorial.tsx` (`Lane`, `Masthead`, `Kicker`). One calm hierarchy per section: numbered mono kicker → big headline with one italic serif accent → one-paragraph lede → content; sections 56 px (phone) to 96-104 px (desktop) apart; big panels `rounded-[28px]`. Brand colours are #004099 → #24B2FF (`brand` / `glow`).
