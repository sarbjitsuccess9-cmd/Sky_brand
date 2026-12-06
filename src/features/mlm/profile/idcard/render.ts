import { CARD_FONTS, type CardDesign } from "../schemas";
import { qrMatrix, qrPath } from "./qr";

// The member ID card as one SVG string per side. The same string is used for the live preview and for the PNG / PDF
// exports (SVG -> canvas), so what you see is what you download. Card = CR80 proportions (85.6 x 54 mm) at 1012 x 638.
export const CARD_W = 1012;
export const CARD_H = 638;

export type CardData = {
  name: string;
  memberId: string;
  rank: string;
  joined: string; // already formatted
  sponsor: string; // "Name (CODE)" or ""
  state: string;
  referralUrl: string;
  site: string; // host shown on the back, e.g. skybrand.in
  avatar: string | null; // data: URL (so the export can embed it)
  banner: string | null; // data: URL
  signature: string | null; // data: URL
  joinedIso: string; // YYYY-MM-DD (profile card corner tab)
  dob: string; // YYYY-MM-DD or ""
  phone: string; // as typed
  email: string;
};

export const PORTRAIT_W = 540;
export const PORTRAIT_H = 856;
export const isPortrait = (d: CardDesign) => d.template === "profile";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const fontStack = (key: string) => (CARD_FONTS.find((f) => f[0] === key) ?? CARD_FONTS[0])[2].replace(/"/g, "'");
/** Shrinks the font size so `text` fits `maxW` (rough width = 0.58 em per character). */
const fit = (text: string, maxW: number, size: number, min = 18) => Math.max(min, Math.min(size, Math.floor(maxW / (Math.max(1, text.length) * 0.58))));
const clip = (t: string, n: number) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);

type Look = { bg: string; fg: string; sub: string; chip: string; chipFg: string; line: string };

function look(d: CardDesign, p: string): Look {
  const grad = `<linearGradient id="${p}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${d.c1}"/><stop offset="1" stop-color="${d.c2}"/></linearGradient>`;
  switch (d.template) {
    case "carbon":
      return {
        bg: `<defs>${grad}<radialGradient id="${p}r" cx="0.85" cy="0.1" r="0.7"><stop offset="0" stop-color="${d.c1}" stop-opacity=".6"/><stop offset="1" stop-color="${d.c1}" stop-opacity="0"/></radialGradient>
          <pattern id="${p}p" width="46" height="46" patternUnits="userSpaceOnUse"><path d="M46 0H0V46" fill="none" stroke="#fff" stroke-opacity=".06"/></pattern></defs>
          <rect width="${CARD_W}" height="${CARD_H}" fill="#0A0F1C"/><rect width="${CARD_W}" height="${CARD_H}" fill="url(#${p}p)"/><rect width="${CARD_W}" height="${CARD_H}" fill="url(#${p}r)"/>
          <rect y="${CARD_H - 14}" width="${CARD_W}" height="14" fill="url(#${p}g)"/>`,
        fg: "#FFFFFF", sub: d.c2, chip: "rgba(255,255,255,.1)", chipFg: "#FFFFFF", line: "rgba(255,255,255,.18)",
      };
    case "clean":
      return {
        bg: `<defs><linearGradient id="${p}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${d.c1}"/><stop offset="1" stop-color="${d.c2}"/></linearGradient></defs>
          <rect width="${CARD_W}" height="${CARD_H}" fill="#FFFFFF"/><circle cx="${CARD_W - 40}" cy="40" r="260" fill="${d.c1}" fill-opacity=".08"/>
          <rect width="30" height="${CARD_H}" fill="url(#${p}g)"/><rect width="${CARD_W}" height="${CARD_H}" fill="none" stroke="#E2E8F0" stroke-width="3"/>`,
        fg: "#0B1020", sub: "#64748B", chip: d.c1, chipFg: "#FFFFFF", line: "#E2E8F0",
      };
    case "pulse":
      return {
        bg: `<defs>${grad}</defs><rect width="${CARD_W}" height="${CARD_H}" fill="#0B1020"/>
          <polygon points="0,0 640,0 430,${CARD_H} 0,${CARD_H}" fill="url(#${p}g)"/>
          <polygon points="640,0 700,0 490,${CARD_H} 430,${CARD_H}" fill="#fff" fill-opacity=".14"/>
          <circle cx="880" cy="560" r="200" fill="${d.c2}" fill-opacity=".14"/>`,
        fg: "#FFFFFF", sub: "rgba(255,255,255,.78)", chip: "rgba(0,0,0,.28)", chipFg: "#FFFFFF", line: "rgba(255,255,255,.25)",
      };
    case "wave":
      return {
        bg: `<defs>${grad}</defs><rect width="${CARD_W}" height="${CARD_H}" fill="url(#${p}g)"/>
          <path d="M0 470 C 180 400 330 540 520 480 S 860 380 1012 450 V638 H0Z" fill="#fff" fill-opacity=".10"/>
          <path d="M0 520 C 200 470 360 600 560 540 S 880 470 1012 520 V638 H0Z" fill="#fff" fill-opacity=".12"/>
          <path d="M0 575 C 220 540 380 640 600 595 S 900 560 1012 590 V638 H0Z" fill="#000" fill-opacity=".14"/>`,
        fg: "#FFFFFF", sub: "rgba(255,255,255,.8)", chip: "rgba(255,255,255,.2)", chipFg: "#FFFFFF", line: "rgba(255,255,255,.3)",
      };
    default: // aurora
      return {
        bg: `<defs>${grad}</defs><rect width="${CARD_W}" height="${CARD_H}" fill="url(#${p}g)"/>
          <circle cx="860" cy="90" r="300" fill="#fff" fill-opacity=".13"/><circle cx="960" cy="170" r="170" fill="#fff" fill-opacity=".10"/>
          <circle cx="90" cy="650" r="260" fill="#000" fill-opacity=".14"/>`,
        fg: "#FFFFFF", sub: "rgba(255,255,255,.8)", chip: "rgba(255,255,255,.22)", chipFg: "#FFFFFF", line: "rgba(255,255,255,.3)",
      };
  }
}

const mark = (x: number, y: number, s: number, p: string) =>
  `<g transform="translate(${x} ${y}) scale(${s / 48})"><defs><linearGradient id="${p}m" x1="8" y1="6" x2="40" y2="42" gradientUnits="userSpaceOnUse"><stop stop-color="#85ADFF"/><stop offset=".45" stop-color="#1463FF"/><stop offset="1" stop-color="#22D3EE"/></linearGradient></defs>
  <rect width="48" height="48" rx="14" fill="#05070D"/><path d="M33.5 15.2c-2.3-2.1-5.6-3.4-9.3-3.4-5.7 0-9.9 3-9.9 7.6 0 4.5 3.7 6.3 9.5 7.5 4.5.9 6.1 1.9 6.1 3.8 0 2.1-2.3 3.5-5.8 3.5-3.5 0-6.6-1.4-8.8-3.7" stroke="url(#${p}m)" stroke-width="4.6" stroke-linecap="round" fill="none"/><circle cx="35.6" cy="34.6" r="2.9" fill="#22D3EE"/></g>`;

const label = (x: number, y: number, t: string, l: Look) => `<text x="${x}" y="${y}" font-size="15" letter-spacing="3" fill="${l.sub}" font-weight="700">${esc(t.toUpperCase())}</text>`;

function wrap(inner: string, d: CardDesign, id: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CARD_W} ${CARD_H}" width="${CARD_W}" height="${CARD_H}" style="font-family:${fontStack(d.font)}">
  <defs><clipPath id="${id}c"><rect width="${CARD_W}" height="${CARD_H}" rx="38"/></clipPath></defs><g clip-path="url(#${id}c)">${inner}</g></svg>`;
}

/** `uid` keeps gradient/clip ids unique when several cards are inline in one page (preview + thumbnails). */
export function cardSvg(side: "front" | "back", d: CardDesign, c: CardData, uid = ""): string {
  if (isPortrait(d)) return portraitSvg(d, c, uid);
  const p = `${uid}${side === "front" ? "f" : "b"}`;
  const l = look(d, p);
  let o = l.bg;
  const brand = `${mark(52, 44, 66, p)}<text x="132" y="82" font-size="34" font-weight="800" letter-spacing="1" fill="${l.fg}">SKY BRAND</text>
    <text x="133" y="106" font-size="13" letter-spacing="4" font-weight="700" fill="${l.sub}">NETWORK MEMBER</text>`;

  if (side === "front") {
    o += brand;
    const photo = d.show.photo;
    const tx = photo ? 290 : 56;
    if (photo) {
      o += `<defs><clipPath id="${p}ph"><rect x="56" y="190" width="200" height="200" rx="34"/></clipPath></defs>
        <rect x="50" y="184" width="212" height="212" rx="40" fill="${l.chip}"/>`;
      o += c.avatar
        ? `<image href="${c.avatar}" x="56" y="190" width="200" height="200" preserveAspectRatio="xMidYMid slice" clip-path="url(#${p}ph)"/>`
        : `<rect x="56" y="190" width="200" height="200" rx="34" fill="${d.c1}" fill-opacity=".85"/><text x="156" y="318" text-anchor="middle" font-size="110" font-weight="800" fill="#fff">${esc((c.name[0] ?? "S").toUpperCase())}</text>`;
    }
    const nm = clip(c.name, 28);
    o += `<text x="${tx}" y="250" font-size="${fit(nm, CARD_W - tx - 50, 58)}" font-weight="800" letter-spacing="-1" fill="${l.fg}">${esc(nm)}</text>`;
    if (d.show.rank) {
      const w = Math.max(150, c.rank.length * 15 + 56);
      o += `<rect x="${tx}" y="278" width="${w}" height="44" rx="22" fill="${l.chip}"/><text x="${tx + w / 2}" y="307" text-anchor="middle" font-size="19" font-weight="700" letter-spacing="2" fill="${l.chipFg}">${esc(c.rank.toUpperCase())}</text>`;
    }
    if (d.show.memberId) {
      o += label(tx, 372, "Member ID", l) + `<text x="${tx}" y="424" font-size="${fit(c.memberId, CARD_W - tx - 50, 54)}" font-weight="800" letter-spacing="3" fill="${l.fg}" style="font-family:${fontStack("mono")}">${esc(c.memberId)}</text>`;
    }
    if (d.show.tagline && d.tagline) o += `<line x1="56" y1="540" x2="${CARD_W - 56}" y2="540" stroke="${l.line}" stroke-width="2"/><text x="56" y="588" font-size="${fit(d.tagline, CARD_W - 112, 28, 16)}" font-style="italic" fill="${l.fg}">${esc(d.tagline)}</text>`;
    return wrap(o, d, p);
  }

  // back
  o += `<rect x="0" y="48" width="${CARD_W}" height="70" fill="#000" fill-opacity=".72"/>`;
  o += `${mark(52, 150, 44, p)}<text x="108" y="182" font-size="22" font-weight="800" letter-spacing="1" fill="${l.fg}">SKY BRAND</text>`;
  const rows: [string, string][] = [];
  if (d.show.joined && c.joined) rows.push(["Member since", c.joined]);
  if (d.show.sponsor && c.sponsor) rows.push(["Sponsor", c.sponsor]);
  if (d.show.state && c.state) rows.push(["State", c.state]);
  if (d.show.memberId) rows.push(["Member ID", c.memberId]);
  const maxW = d.show.qr ? 560 : CARD_W - 112;
  rows.slice(0, 4).forEach(([k, v], i) => {
    const y = 250 + i * 78;
    o += label(56, y, k, l) + `<text x="56" y="${y + 38}" font-size="${fit(v, maxW, 34, 20)}" font-weight="700" fill="${l.fg}">${esc(clip(v, 34))}</text>`;
  });
  if (d.show.qr) {
    const { d: path, size } = qrPath(qrMatrix(c.referralUrl));
    const box = 262;
    const mod = (box - 36) / size;
    o += `<rect x="690" y="150" width="${box}" height="${box}" rx="26" fill="#fff"/><g transform="translate(${690 + 18} ${150 + 18}) scale(${mod})"><path d="${path}" fill="#05070D" shape-rendering="crispEdges"/></g>
      <text x="${690 + box / 2}" y="${150 + box + 36}" text-anchor="middle" font-size="19" font-weight="700" fill="${l.fg}">Scan to join my network</text>
      <text x="${690 + box / 2}" y="${150 + box + 62}" text-anchor="middle" font-size="13" fill="${l.sub}" style="font-family:${fontStack("mono")}">${esc(clip(c.referralUrl.replace(/^https?:\/\//, ""), 40))}</text>`;
  }
  o += `<text x="56" y="${CARD_H - 40}" font-size="14" fill="${l.sub}">This card identifies a Sky Brand network member. It is not a payment card.  ${esc(c.site)}</text>`;
  return wrap(o, d, p);
}


/** The reference "profile" card (portrait): banner with dark gradient, notch, joined-date tab, round photo overlapping the banner,
 *  name + SKY NETWORK tag, member ID, DOB, local QR, phone, email and the signature (or the word "Signature" in script). */
function portraitSvg(d: CardDesign, c: CardData, uid: string): string {
  const p = `${uid}p`;
  const W = PORTRAIT_W;
  const H = PORTRAIT_H;
  const phone = c.phone ? (c.phone.startsWith("+") ? c.phone : `+91 ${c.phone}`) : "";
  let o = `<defs><linearGradient id="${p}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${d.c1}"/><stop offset="1" stop-color="${d.c2}"/></linearGradient>
    <linearGradient id="${p}s" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#0B1020" stop-opacity=".95"/><stop offset=".55" stop-color="#0B1020" stop-opacity=".35"/><stop offset="1" stop-color="#000" stop-opacity=".05"/></linearGradient>
    <clipPath id="${p}c"><rect width="${W}" height="${H}" rx="40"/></clipPath><clipPath id="${p}a"><circle cx="121" cy="330" r="73"/></clipPath>
    <filter id="${p}w"><feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 1 0"/></filter></defs>
    <g clip-path="url(#${p}c)"><rect width="${W}" height="${H}" fill="#0B1020"/>`;
  o += c.banner
    ? `<image href="${c.banner}" x="0" y="0" width="${W}" height="340" preserveAspectRatio="xMidYMid slice"/>`
    : `<rect width="${W}" height="340" fill="url(#${p}g)"/><circle cx="440" cy="60" r="200" fill="#fff" fill-opacity=".14"/><circle cx="60" cy="300" r="170" fill="#000" fill-opacity=".16"/>`;
  o += `<rect width="${W}" height="340" fill="url(#${p}s)"/><rect x="${W / 2 - 34}" y="14" width="68" height="10" rx="5" fill="#fff" fill-opacity=".4"/>`;
  if (d.show.joined) o += `<path d="M366 0H${W}V66H398Q366 66 366 34Z" fill="#05070D" fill-opacity=".82"/><text x="452" y="26" text-anchor="middle" font-size="11" letter-spacing="3" font-weight="700" fill="#fff" fill-opacity=".6">JOINED</text><text x="452" y="52" text-anchor="middle" font-size="22" font-weight="700" fill="#fff" style="font-family:${fontStack("mono")}">${esc(c.joinedIso)}</text>`;
  if (d.show.photo) {
    o += `<circle cx="121" cy="330" r="79" fill="#0B1020"/>`;
    o += c.avatar
      ? `<image href="${c.avatar}" x="48" y="257" width="146" height="146" preserveAspectRatio="xMidYMid slice" clip-path="url(#${p}a)"/>`
      : `<circle cx="121" cy="330" r="73" fill="${d.c1}"/><text x="121" y="354" text-anchor="middle" font-size="72" font-weight="800" fill="#fff">${esc((c.name[0] ?? "S").toUpperCase())}</text>`;
  }
  const nm = clip(c.name, 26);
  o += `<text x="40" y="468" font-size="${fit(nm, 292, 46, 24)}" font-weight="800" letter-spacing="-1" fill="#fff">${esc(nm)}</text>`;
  o += `<rect x="352" y="436" width="148" height="38" rx="19" fill="url(#${p}g)"/><text x="426" y="461" text-anchor="middle" font-size="14" font-weight="800" letter-spacing="2" fill="#fff">SKY NETWORK</text>`;
  if (d.show.memberId) o += `<text x="40" y="512" font-size="28" font-weight="700" letter-spacing="2" fill="${d.c2}" style="font-family:${fontStack("mono")}">${esc(c.memberId)}</text>`;
  if (d.show.dob && c.dob) o += `<text x="40" y="566" font-size="22" fill="#fff" fill-opacity=".8">DOB: ${esc(c.dob)}</text>`;
  if (d.show.qr) {
    const { d: path, size } = qrPath(qrMatrix(c.referralUrl));
    const box = 140;
    const mod = (box - 20) / size;
    o += `<rect x="360" y="528" width="${box}" height="${box}" rx="16" fill="#fff"/><g transform="translate(370 538) scale(${mod})"><path d="${path}" fill="#05070D" shape-rendering="crispEdges"/></g>`;
  }
  if (d.show.phone && phone) o += `<text x="40" y="620" font-size="24" font-weight="600" fill="#fff">${esc(phone)}</text>`;
  if (d.show.email && c.email) o += `<text x="40" y="660" font-size="${fit(c.email, 440, 20, 12)}" fill="#fff" fill-opacity=".75">${esc(c.email)}</text>`;
  if (d.show.rank) o += `<rect x="40" y="702" width="${Math.max(120, c.rank.length * 13 + 44)}" height="36" rx="18" fill="#fff" fill-opacity=".12"/><text x="${40 + Math.max(120, c.rank.length * 13 + 44) / 2}" y="726" text-anchor="middle" font-size="14" font-weight="700" letter-spacing="2" fill="#fff">${esc(c.rank.toUpperCase())}</text>`;
  if (d.show.signature) {
    o += `<line x1="290" y1="800" x2="500" y2="800" stroke="#fff" stroke-opacity=".3" stroke-width="2"/>`;
    o += c.signature
      ? `<image href="${c.signature}" x="290" y="716" width="210" height="80" preserveAspectRatio="xMidYMax meet" filter="url(#${p}w)"/>`
      : `<text x="500" y="784" text-anchor="end" font-size="44" fill="#fff" fill-opacity=".5" style="font-family:'Brush Script MT','Segoe Script','Lucida Handwriting',cursive;font-style:italic">Signature</text>`;
  }
  if (d.show.tagline && d.tagline) o += `<text x="40" y="${H - 24}" font-size="${fit(d.tagline, 230, 16, 11)}" font-style="italic" fill="#fff" fill-opacity=".7">${esc(d.tagline)}</text>`;
  o += `</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="font-family:${fontStack(d.font)}">${o}</svg>`;
}

/* ── exports ─────────────────────────────────────────────────────────────────────────── */

/** Fetches a picture and returns a data: URL so it can be embedded in the SVG. Null on failure. */
export async function toDataUrl(src: string | null): Promise<string | null> {
  if (!src) return null;
  try {
    const blob = await (await fetch(src)).blob();
    return await new Promise((res) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result));
      r.onerror = () => res(null);
      r.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

async function toCanvas(svg: string, scale: number, bg?: string): Promise<HTMLCanvasElement> {
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  const cv = document.createElement("canvas");
  cv.width = img.width * scale;
  cv.height = img.height * scale;
  const ctx = cv.getContext("2d")!;
  if (bg) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, cv.width, cv.height);
  }
  ctx.drawImage(img, 0, 0, cv.width, cv.height);
  return cv;
}
const blobOf = (cv: HTMLCanvasElement, type: string, q?: number) => new Promise<Blob>((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error("export failed"))), type, q));

export async function cardPng(svg: string, scale = 2): Promise<Blob> {
  return blobOf(await toCanvas(svg, scale), "image/png");
}

export function download(blob: Blob, filename: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/** One A4 page with the card(s) at true size (landscape 85.6 x 54 mm, portrait 54 x 85.6 mm) and cut guides. No PDF library needed. */
export async function cardPdf(svgs: string[]): Promise<Blob> {
  const imgs = await Promise.all(
    svgs.map(async (svg) => {
      const cv = await toCanvas(svg, 3, "#ffffff");
      return { bytes: new Uint8Array(await (await blobOf(cv, "image/jpeg", 0.95)).arrayBuffer()), w: cv.width, h: cv.height };
    }),
  );
  const W = 595.28;
  const H = 841.89;
  const long = 242.65; // 85.6 mm
  const short = 153; // 54 mm
  const sizes = imgs.map((i) => (i.w >= i.h ? { w: long, h: short } : { w: short, h: long }));
  let y = H - 110;
  const ops: string[] = [`BT /F1 15 Tf 0.1 g 60 ${H - 60} Td (Sky Brand member ID card) Tj ET`, `BT /F1 9 Tf 0.4 g 60 ${H - 78} Td (Print at 100% scale on card stock, then cut along the grey guides.) Tj ET`];
  const pos = sizes.map((z) => {
    y -= z.h + 40;
    return { x: (W - z.w) / 2, y };
  });
  pos.forEach((q, i) => {
    const z = sizes[i]!;
    ops.push(`0.75 G 0.5 w ${q.x - 6} ${q.y - 6} ${z.w + 12} ${z.h + 12} re S`, `q ${z.w} 0 0 ${z.h} ${q.x} ${q.y} cm /Im${i + 1} Do Q`);
  });
  const content = ops.join("\n");

  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let len = 0;
  const add = (u: Uint8Array | string) => {
    const bytes = typeof u === "string" ? enc.encode(u) : u;
    parts.push(bytes);
    len += bytes.length;
  };
  const obj = (n: number, body: string, stream?: Uint8Array) => {
    offsets[n] = len;
    add(`${n} 0 obj\n${body}`);
    if (stream) {
      add("\nstream\n");
      add(stream);
      add("\nendstream");
    }
    add("\nendobj\n");
  };
  const fontObj = 4 + imgs.length + 1;
  add("%PDF-1.4\n");
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  obj(2, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  obj(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << ${imgs.map((_, i) => `/Im${i + 1} ${5 + i} 0 R`).join(" ")} >> /Font << /F1 ${fontObj} 0 R >> >> /Contents 4 0 R >>`);
  const cs = enc.encode(content);
  obj(4, `<< /Length ${cs.length} >>`, cs);
  imgs.forEach((i, k) => obj(5 + k, `<< /Type /XObject /Subtype /Image /Width ${i.w} /Height ${i.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${i.bytes.length} >>`, i.bytes));
  obj(fontObj, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>");
  const xref = len;
  const n = fontObj + 1;
  add(`xref\n0 ${n}\n0000000000 65535 f \n${offsets.slice(1).map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`);
  add(`trailer\n<< /Size ${n} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(parts as BlobPart[], { type: "application/pdf" });
}

/** Opens the browser print dialog with front and back at true size (via a hidden iframe, so no pop-up is blocked). */
export async function printCards(svgs: string[]) {
  const urls = (await Promise.all(svgs.map((x) => cardPng(x, 3)))).map((b) => URL.createObjectURL(b));
  const ifr = document.createElement("iframe");
  ifr.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  document.body.appendChild(ifr);
  const doc = ifr.contentDocument!;
  doc.open();
  doc.write(`<!doctype html><title>Sky Brand member ID card</title><style>@page{size:A4;margin:18mm}body{margin:0;font:12px sans-serif;color:#555}img{display:block;height:auto;margin:0 0 12mm}p{margin:0 0 4mm}</style>
    <p>Sky Brand member ID card. Print at 100% scale.</p>${urls.map((u, i) => `<img src="${u}" style="width:${svgs[i]!.includes(`viewBox="0 0 ${PORTRAIT_W} `) ? "54mm" : "85.6mm"}">`).join("")}`);
  doc.close();
  await Promise.all(Array.from(doc.images).map((i) => i.decode().catch(() => undefined)));
  ifr.contentWindow!.focus();
  ifr.contentWindow!.print();
  setTimeout(() => {
    ifr.remove();
    urls.forEach((u) => URL.revokeObjectURL(u));
  }, 60_000);
}
