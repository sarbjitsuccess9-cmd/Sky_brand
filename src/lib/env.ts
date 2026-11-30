import "server-only";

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
  uploadDir: read("UPLOAD_DIR", "./storage/uploads"),
  google: {
    clientId: read("GOOGLE_CLIENT_ID"),
    clientSecret: read("GOOGLE_CLIENT_SECRET"),
  },
  razorpay: {
    keyId: read("RAZORPAY_KEY_ID"),
    keySecret: read("RAZORPAY_KEY_SECRET"),
  },
  isProd: process.env.NODE_ENV === "production",
};

export const googleEnabled = () => Boolean(env.google.clientId && env.google.clientSecret);
