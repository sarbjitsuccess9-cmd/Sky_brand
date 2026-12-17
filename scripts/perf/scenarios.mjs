// Realistic request mix for the benchmark. `role` = which demo account's session cookie to send (null = anonymous).
// weight = share of traffic. Dynamic slugs ({product}, {category}, {post}, {venture}) are discovered from the live site.
export const ROLES = {
  customer: { email: "rhea.khanna@example.in", query: "SELECT id, CONCAT_WS(' ', firstname, lastname) AS name FROM client_list WHERE email = ?" },
  entrepreneur: { email: "meera@halodecor.in", query: "SELECT id, COALESCE(NULLIF(business_name,''), email) AS name FROM eb_vendor_list WHERE email = ?" },
  vendor: { email: "b2b@kraftbulk.in", query: "SELECT id, email AS name FROM vendor_list WHERE email = ?" },
  network: { email: "network@skybrand.in", query: "SELECT id, email AS name FROM m_vendor_list WHERE email = ?" },
  admin: { email: "admin@skybrand.in", query: "SELECT id, email AS name FROM users WHERE email = ?" },
};

export const SCENARIOS = [
  // public (anonymous) -- ~70% of real traffic
  { name: "home", path: "/", role: null, weight: 20 },
  { name: "shop list", path: "/shop", role: null, weight: 14 },
  { name: "shop category", path: "/shop/category/{category}", role: null, weight: 6 },
  { name: "product page", path: "/shop/p/{product}", role: null, weight: 14 },
  { name: "search", path: "/shop?q=lamp", role: null, weight: 6 },
  { name: "blog", path: "/blog", role: null, weight: 4 },
  { name: "future", path: "/future", role: null, weight: 3 },
  { name: "you (landing)", path: "/you", role: null, weight: 3 },
  // signed in
  { name: "account (customer)", path: "/account", role: "customer", weight: 5 },
  { name: "account wishlist", path: "/account/wishlist", role: "customer", weight: 3 },
  { name: "engine home", path: "/engine", role: "entrepreneur", weight: 6 },
  { name: "engine products", path: "/engine/products", role: "entrepreneur", weight: 3 },
  { name: "engine orders", path: "/engine/orders", role: "entrepreneur", weight: 2 },
  { name: "seller hub", path: "/seller", role: "vendor", weight: 3 },
  { name: "seller products", path: "/seller/products", role: "vendor", weight: 2 },
  { name: "network home", path: "/network", role: "network", weight: 2 },
  { name: "admin dashboard", path: "/admin", role: "admin", weight: 2 },
  { name: "admin orders", path: "/admin/orders", role: "admin", weight: 1 },
];
