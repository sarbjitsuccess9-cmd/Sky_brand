// Re-audit contact privacy: prints every place that could render a phone / email / WhatsApp / social handle to someone other than the owner.
//   node scripts/privacy-audit.mjs            suspects in code shown to non-owners
//   node scripts/privacy-audit.mjs --all      include owner-only areas too
// Each hit should either be (a) the viewer's own data, (b) guarded by contactAccess()/canSeeContact()/getStoreBySlug's contactOpen, or (c) Sky's own support contacts.
// See docs/modules/privacy.md for the reviewed allow-list.
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..", "src");
const all = process.argv.includes("--all");
const RISK = /\b(mobile|phone|whatsapp|contact_no|contact_number|manager_contact|alternate_mobile|instagram|buyer_phone|buyer_email)\b|\.email\b|tel:|mailto:|wa\.me/;
// Owner-only / staff-only / reviewed areas (the person sees their own data, or it is Sky staff). Skipped unless --all.
const OWN = [
  /features\/(admin|auth|accounts|payments|email|newsletter|funding|invoicing|gateways|privacy|messaging|appsupport|support|webinars)\//,
  /app\/(admin|api|engine|legacy|start)\//, /app\/seller\/(settings|compliance|orders|customers|ads)\//,
  /features\/(engine|seller\/(settings|compliance|orders|returns|ads|shell|queries|identity))/,
  /features\/mlm\/(profile|media|orders|actions|catalog|queries|components)/, /features\/programs\//, /features\/orders\//,
  /app\/(network|franchise)\//, /components\/layout\//, /features\/appConfig\//,
  /app\/\(site\)\/(login|signup|forgot|reset|checkout|track|account|support|webinars|warehousing|learn|programs|experts\/apply)/, // own data, or Sky's own staff/support contacts /features\/shop\/components\/(Checkout|Profile)/,
];
const hits = [];
(function walk(dir) {
  for (const f of readdirSync(dir)) {
    const p = path.join(dir, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(tsx?|mjs)$/.test(f)) {
      const rel = path.relative(root, p).replaceAll("\\", "/");
      if (!all && OWN.some((r) => r.test(rel + "/".repeat(0)) || r.test(`${rel}`))) continue;
      readFileSync(p, "utf8").split("\n").forEach((line, i) => {
        if (RISK.test(line) && !/^\s*(\/\/|\*|import)/.test(line) && !/placeholder=|type="(tel|email)"|inputMode|autoComplete|z\.(string|union)|regex\(/.test(line)) hits.push(`${rel}:${i + 1}: ${line.trim().slice(0, 150)}`);
      });
    }
  }
})(root);
console.log(hits.join("\n") || "no suspects");
console.error(`\n${hits.length} suspect line(s). Review each against docs/modules/privacy.md.`);
