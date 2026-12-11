# Betanty (logo font)

`betanty.ttf` is the Sky-brand logo font (supplied by the owner, who is responsible for holding the commercial licence —
the font is free for personal use only; designer Nanang Jamaludin, sold via Creative Fabrica).

- Live logo text uses it through `@font-face` in `src/app/globals.css`.
- Static assets (logo.svg, logo-dark.svg, mark.svg, `src/lib/brandMark.ts`) have the glyph outlines baked in: run
  `python3 scripts/brand-assets.py` (needs `pip install fonttools`) then `npm run native:icons` after any change.
