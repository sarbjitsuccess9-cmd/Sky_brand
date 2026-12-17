import "server-only";
import { resolveAdminLoginPath } from "./adminPath";

function read(name: string, fallback = ""): string {
  return process.env[name] ?? fallback;
}

export const env = {
  db: {
    host: read("DB_HOST", "127.0.0.1"),
    port: Number(read("DB_PORT", "3306")),
    user: read("DB_USER", "root"),
    password: read("DB_PASSWORD"),
    database: read("DB_NAME", "skybrand"),
  },
  appUrl: read("APP_URL", "http://localhost:3000").replace(/\/$/, ""),
  sessionSecret: read("SESSION_SECRET"),
  // ONE root for everything written to disk (uploads + storage/private/*). Point it at a mounted volume when you run several copies or move hosts.
  storageDir: read("STORAGE_DIR", "./storage"),
  // Public uploads (served at /uploads/...). Defaults to <STORAGE_DIR>/uploads; UPLOAD_DIR still wins when set.
  uploadDir: read("UPLOAD_DIR", `${read("STORAGE_DIR", "./storage")}/uploads`),
  // Folder of the old PHP project (the one containing index.php, uploads/, images/). Lets the app show legacy images.
  legacyPublicDir: read("LEGACY_PUBLIC_DIR"),
  google: {
    clientId: read("GOOGLE_CLIENT_ID"),
    clientSecret: read("GOOGLE_CLIENT_SECRET"),
  },
  razorpay: {
    keyId: read("RAZORPAY_KEY_ID"),
    keySecret: read("RAZORPAY_KEY_SECRET"),
  },
  adminLoginPath: resolveAdminLoginPath(read("ADMIN_LOGIN_PATH")),
  isProd: process.env.NODE_ENV === "production",
};

export const googleEnabled = () => Boolean(env.google.clientId && env.google.clientSecret);
