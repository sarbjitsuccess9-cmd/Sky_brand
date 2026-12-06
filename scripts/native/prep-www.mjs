// Writes capacitor/www/server-url.js so the offline screen knows which site to retry. Run automatically by `npm run cap:sync`.
import { writeFile } from "node:fs/promises";
import path from "node:path";
const url = (process.env.CAP_SERVER_URL || "http://10.0.2.2:3000").replace(/\/$/, "");
await writeFile(path.resolve(import.meta.dirname, "../../capacitor/www/server-url.js"), `window.SKY_SERVER_URL=${JSON.stringify(url)};\n`);
console.log("capacitor/www/server-url.js →", url);
