// Smoke test for /api/v1.   node scripts/native/api-smoke.mjs [baseUrl]
// Needs the demo shopper (rhea.khanna@example.in / demo1234) or SMOKE_EMAIL / SMOKE_PASSWORD. Exit code 1 on any failure.
const base = (process.argv[2] || process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
const email = process.env.SMOKE_EMAIL || "rhea.khanna@example.in";
const password = process.env.SMOKE_PASSWORD || "demo1234";
let bad = 0;
const t = AbortSignal.timeout;
async function call(method, path, { token, json, headers = {} } = {}) {
  const res = await fetch(base + "/api/v1" + path, {
    method,
    headers: { ...(json ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    body: json ? JSON.stringify(json) : undefined,
    signal: t(120000),
  });
  const text = await res.text();
  let body = null;
  try { body = JSON.parse(text); } catch {}
  return { res, body };
}
function check(name, ok, extra = "") {
  if (!ok) bad++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
}

let r = await call("GET", "/config?platform=android&v=0.0.1");
check("config 200 + envelope", r.res.status === 200 && r.body?.data?.update?.required === true, `etag=${r.res.headers.get("etag")}`);
const etag = r.res.headers.get("etag");
r = await call("GET", "/config?platform=android&v=0.0.1", { headers: { "If-None-Match": etag } });
check("config conditional GET → 304", r.res.status === 304);
r = await call("GET", "/home");
check("home feed", r.res.status === 200 && Array.isArray(r.body?.data?.categories), `cats=${r.body?.data?.categories?.length} trending=${r.body?.data?.trending?.length}`);
r = await call("GET", "/categories");
check("categories", r.res.status === 200 && r.body.data.length > 0);
r = await call("GET", "/products?limit=3&sort=price_asc");
check("products paged", r.res.status === 200 && r.body.meta?.limit === 3 && r.body.data.length <= 3, `total=${r.body.meta?.total}`);
const pid = r.body?.data?.[0]?.id;
r = await call("GET", `/products/${pid}`);
check("product detail", r.res.status === 200 && r.body.data.id === pid && Array.isArray(r.body.data.images));
r = await call("GET", "/products/999999999");
check("product 404 envelope", r.res.status === 404 && r.body?.error?.code === "not_found");
r = await call("POST", "/cart/summary", { json: { items: [{ id: pid, qty: 2 }] } });
check("cart summary", r.res.status === 200 && r.body.data.total > 0, `total=${r.body.data?.total}`);
r = await call("POST", "/cart/summary", { json: { items: "nope" } });
check("cart validation 422", r.res.status === 422 && r.body?.error?.code === "validation_failed");
r = await call("GET", "/courses");
check("courses", r.res.status === 200 && Array.isArray(r.body.data));
r = await call("GET", "/me");
check("me without token → 401", r.res.status === 401 && r.body?.error?.code === "unauthorized");
r = await call("POST", "/auth/token", { json: { email, password: "wrong-password" } });
check("bad password → 401", r.res.status === 401);
r = await call("POST", "/auth/token", { json: { email, password } });
check("login → bearer token", r.res.status === 200 && !!r.body?.data?.access_token, `role=${r.body?.data?.user?.role}`);
const token = r.body?.data?.access_token;
if (!token) process.exit(1);
r = await call("GET", "/me", { token });
check("me with token", r.res.status === 200 && r.body.data.email === email);
r = await call("POST", "/auth/refresh", { token });
check("refresh", r.res.status === 200 && !!r.body.data.access_token);
r = await call("GET", "/orders", { token });
check("orders list", r.res.status === 200 && Array.isArray(r.body.data), `n=${r.body.data?.length}`);
const code = r.body?.data?.[0]?.code;
if (code) {
  r = await call("GET", `/orders/${code}`, { token });
  check("order detail", r.res.status === 200 && r.body.data.items.length > 0);
  r = await call("GET", `/orders/${code}/track`, { token });
  check("order track", r.res.status === 200 && r.body.data.steps.length === 5);
}
r = await call("GET", "/orders/NOPE123", { token });
check("foreign/unknown order → 404", r.res.status === 404);
const dev = "test-fcm-token-" + "x".repeat(40);
r = await call("POST", "/devices", { token, json: { token: dev, platform: "android", app_version: "1.0.0", locale: "en-IN" } });
check("device register", r.res.status === 201, JSON.stringify(r.body?.data));
r = await call("POST", "/notifications/test", { token });
check("test push stored (console mode without FCM creds)", r.res.status === 200 && r.body.data.stored === 1, JSON.stringify(r.body?.data));
r = await call("GET", "/notifications?unread=1", { token });
check("inbox + unread meta", r.res.status === 200 && r.body.meta.unread >= 1, `unread=${r.body.meta?.unread}`);
r = await call("POST", "/notifications/read", { token, json: {} });
check("mark all read", r.res.status === 200 && r.body.data.unread === 0);
r = await call("GET", "/support/threads", { token });
check("support threads", r.res.status === 200 && Array.isArray(r.body.data));
r = await call("DELETE", "/devices", { token, json: { token: dev } });
check("device unregister", r.res.status === 200 && r.body.data.removed === true);
r = await call("OPTIONS", "/home", { headers: { Origin: "capacitor://localhost" } });
check("CORS preflight for capacitor://localhost", r.res.status === 204 && r.res.headers.get("access-control-allow-origin") === "capacitor://localhost");
console.log(bad ? `\n${bad} check(s) FAILED` : "\nAll checks passed");
process.exit(bad ? 1 : 0);
