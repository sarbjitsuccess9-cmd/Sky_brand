// Client-safe admin catalogue: permission modules, the sidebar, and which module guards which route.
// (No "server-only" here — the sidebar, command palette and breadcrumbs import it in the browser.)

export type Action = "view" | "edit" | "delete" | "export";
export const ACTIONS: Action[] = ["view", "edit", "delete", "export"];
export type ModuleDef = { key: string; label: string; group: string };

export const ADMIN_MODULES: ModuleDef[] = [
  { key: "dashboard", label: "Dashboard & insights", group: "Overview" },
  { key: "desk", label: "My desk, team chat & notices", group: "Overview" },
  { key: "users360", label: "User 360 / support console", group: "People" },
  { key: "entrepreneurs", label: "Entrepreneurs", group: "People" },
  { key: "customers", label: "Customers", group: "People" },
  { key: "sellers", label: "Sellers (B2B / retail)", group: "People" },
  { key: "network", label: "MLM network & franchise", group: "People" },
  { key: "pros", label: "Professional partners (CA, lawyer, documenter…)", group: "People" },
  { key: "experts", label: "Experts & consultants", group: "People" },
  { key: "staff", label: "Staff, roles & permissions", group: "People" },
  { key: "positions", label: "Positions, staff types & accountability", group: "People" },
  { key: "offices", label: "Companies, offices & GST", group: "People" },
  { key: "scoring", label: "Staff scoring & reviews", group: "People" },
  { key: "hiring", label: "Hiring: opportunities, HR desk & pipelines", group: "People" },
  { key: "orders", label: "Orders & returns", group: "Commerce" },
  { key: "products", label: "Products, categories & inventory", group: "Commerce" },
  { key: "plans", label: "Plans, trials & billing", group: "Commerce" },
  { key: "coupons", label: "Coupons, links & plan expiry", group: "Commerce" },
  { key: "finance", label: "Books: billing, returns, ITR, balance sheet", group: "Commerce" },
  { key: "funding", label: "Funding & loans (lender desk)", group: "Commerce" },
  { key: "leads", label: "Leads & enquiries", group: "Growth" },
  { key: "documents", label: "Documentation management", group: "Growth" },
  { key: "keywords", label: "Keyword management", group: "Growth" },
  { key: "ads", label: "Advertising management", group: "Growth" },
  { key: "influencers", label: "Influencers & creators", group: "Growth" },
  { key: "seo", label: "SEO & content", group: "Growth" },
  { key: "academy", label: "Degrees, courses & webinars", group: "Content" },
  { key: "tutorials", label: "Tutorials & guides", group: "Content" },
  { key: "ventures", label: "Future ventures & modern business systems", group: "Content" },
  { key: "pdf", label: "PDF designer (starter templates, fonts, limits)", group: "Content" },
  { key: "occasions", label: "Occasions, festival logos & rush hours", group: "Content" },
  { key: "youtube", label: "Videos & YouTube: upload videos, publish them to the Sky Brand channel, video SEO", group: "Content" },
  { key: "security", label: "Security centre: sign-in protection, lock-outs, failed sign-ins, new devices", group: "System" },
  { key: "developer", label: "Developer: design studio (colours, logo, CSS, sign-in options, store designs)", group: "Content" },
  { key: "support", label: "Live chat, callbacks & requests", group: "Support" },
  { key: "messages", label: "Messages & notifications", group: "Support" },
  { key: "market", label: "Sky market chart & trading insight", group: "Insight" },
  { key: "automation", label: "Automation, AI & webhooks", group: "System" },
  { key: "settings", label: "Settings & feature switches", group: "System" },
  { key: "audit", label: "Audit log", group: "System" },
  { key: "backups", label: "Retention & backups", group: "System" },
];

export const MODULE_GROUPS = [...new Set(ADMIN_MODULES.map((m) => m.group))];
export const moduleLabel = (key: string) => ADMIN_MODULES.find((m) => m.key === key)?.label ?? key;

export type NavBadge = "docs" | "messages" | "leads" | "meetings" | "orders";
export type NavItem = { href: string; label: string; icon: string; module: string; badge?: NavBadge; keywords?: string };

/** Every sidebar link. Each one is shown only when the signed-in staff member can view its `module`; groups come from ADMIN_MODULES. */
export const ADMIN_NAV: NavItem[] = [
  { href: "/admin", label: "Overview", icon: "dashboard", module: "dashboard", keywords: "home dashboard kpi" },
  { href: "/admin/desk", label: "My desk", icon: "staff", module: "desk", keywords: "my queue score team followups notices position layout" },
  { href: "/admin/team-chat", label: "Team chat", icon: "message", module: "desk", keywords: "staff internal channels escalations handoff recorded" },
  { href: "/admin/insights", label: "Trading insights", icon: "dashboard", module: "dashboard", keywords: "charts gmv orders signups cohorts funnel" },
  { href: "/admin/market", label: "Sky market", icon: "chart", module: "market", keywords: "activity index chart heat map ticker candlestick switch users panels" },
  // People
  { href: "/admin/users", label: "Find anyone (User 360)", icon: "search", module: "users360", keywords: "customer lookup 360 mobile email order code support console" },
  { href: "/admin/entrepreneurs", label: "Entrepreneurs", icon: "users", module: "entrepreneurs", keywords: "business owners vendors" },
  { href: "/admin/meetings", label: "Meetings", icon: "calendar", module: "entrepreneurs", badge: "meetings", keywords: "advisor calls" },
  { href: "/admin/experts", label: "Experts", icon: "expert", module: "experts", keywords: "consultants bookings" },
  { href: "/admin/seller-desk", label: "Seller desk", icon: "shield", module: "sellers", keywords: "b2b retail sellers approvals" },
  { href: "/admin/pros", label: "Professionals", icon: "briefcase", module: "pros", keywords: "ca lawyer documenter accountant partners verification plans credits payouts chains" },
  { href: "/admin/franchise", label: "Franchise", icon: "network", module: "network", keywords: "territory targets royalty agreements outlets distributors" },
  { href: "/admin/b2b", label: "B2B sellers", icon: "shield", module: "sellers", keywords: "wholesale bulk vendors" },
  { href: "/admin/b2c", label: "Retail & entrepreneurs", icon: "users", module: "sellers", keywords: "retail sellers entrepreneurs storefront chain" },
  { href: "/admin/mlm", label: "MLM network", icon: "network", module: "network", keywords: "binary members payouts" },
  { href: "/admin/mlm-programs", label: "MLM programmes", icon: "network", module: "network", keywords: "brand plans" },
  { href: "/admin/mlm-media", label: "MLM videos & ads", icon: "network", module: "network" },
  { href: "/admin/influencers", label: "Influencers", icon: "video", module: "influencers", keywords: "creators campaigns" },
  { href: "/admin/staff", label: "Staff", icon: "staff", module: "staff", keywords: "team people access permissions invite" },
  { href: "/admin/roles", label: "Roles & permissions", icon: "roles", module: "staff", keywords: "rbac matrix" },
  { href: "/admin/positions", label: "Positions & staff types", icon: "network", module: "positions", keywords: "ladder hierarchy reports to escalation accountability probation demotion loan agent documentation customer care" },
  { href: "/admin/staff-hours", label: "Login hours", icon: "calendar", module: "staff", keywords: "shift timing holidays ip allow list roster leave passes" },
  { href: "/admin/staff-hr", label: "Staff lifecycle", icon: "filecheck", module: "staff", keywords: "onboarding kyc training quiz access review notices attendance leave 2fa break glass" },
  { href: "/admin/scoring", label: "Scoring & reviews", icon: "chart", module: "scoring", keywords: "score leaderboard csat badges targets qa review weights monthly report" },
  { href: "/admin/hiring", label: "Hiring desk", icon: "briefcase", module: "hiring", keywords: "opportunities jobs candidates applications hr screening shortlist interview offer hired pipeline funnel time to hire" },
  { href: "/admin/offices", label: "Companies & offices", icon: "boxes", module: "offices", keywords: "gst gstin company branch org chart timeline invoice series" },
  // Commerce
  { href: "/admin/orders", label: "Orders", icon: "cart", module: "orders", badge: "orders", keywords: "shipping fulfilment" },
  { href: "/admin/products", label: "Products", icon: "package", module: "products", keywords: "catalog inventory stock" },
  { href: "/admin/categories", label: "Categories", icon: "folder", module: "products" },
  { href: "/admin/banners", label: "Banners", icon: "image", module: "products", keywords: "home hero adverts" },
  { href: "/admin/occasions", label: "Occasions & rush hours", icon: "calendar", module: "occasions", keywords: "festival logo diwali holi shaheedi republic independence calendar history banner rush hour offers splash app icon" },
  { href: "/admin/youtube", label: "Videos & YouTube", icon: "video", module: "youtube", keywords: "youtube video upload channel publish shorts vlog seo marketing watch" },
  { href: "/admin/security", label: "Security centre", icon: "shield", module: "security", keywords: "security lockout locked 2fa two step totp failed sign in login devices ip starter password secret path" },
  { href: "/admin/developer", label: "Developer & design", icon: "sliders", module: "developer", keywords: "design studio theme colours colors tokens css logo template store design layout sign in sign up options paid free code default reset" },
  { href: "/admin/sales", label: "Upcoming sales", icon: "percent", module: "products", keywords: "offers discounts" },
  { href: "/admin/plans", label: "Plans & trial", icon: "tags", module: "plans", keywords: "pricing subscription spark ignite" },
  { href: "/admin/coupons", label: "Coupons & grants", icon: "percent", module: "coupons", keywords: "promo code discount link grant trial free months plan expiry renewal grace downgrade referral campaign" },
  { href: "/admin/invoices", label: "Invoices", icon: "receipt", module: "finance", keywords: "billing gst" },
  { href: "/admin/finance", label: "Finance & books", icon: "bank", module: "finance", keywords: "books balance sheet itr gst tds returns revenue refunds payouts ledger" },
  { href: "/admin/lender-desk", label: "Lender desk", icon: "bank", module: "funding", keywords: "loans funding applications agent" },
  // Growth
  { href: "/admin/leads", label: "Leads", icon: "briefcase", module: "leads", badge: "leads", keywords: "enquiries crm" },
  { href: "/admin/enquiries", label: "Enquiries", icon: "briefcase", module: "leads", keywords: "enquiry engine offers picks partners anonymised professionals assign quota" },
  { href: "/admin/leadgen", label: "Lead batches", icon: "briefcase", module: "leads", keywords: "leadgen lead generator send leads to members claim round robin caps audience batches csv" },
  { href: "/admin/documents", label: "Documents", icon: "filecheck", module: "documents", badge: "docs", keywords: "gst msme kyc review cases checklist renewals templates turnaround" },
  { href: "/admin/keywords", label: "Keywords", icon: "search", module: "keywords", keywords: "seo rank tracker clusters search terms cannibalisation" },
  { href: "/admin/ads", label: "Advertising", icon: "megaphone", module: "ads", keywords: "ads campaigns advertisers slots inventory wallet approvals sponsored" },
  { href: "/admin/visibility", label: "Visibility & reviews", icon: "megaphone", module: "ads", keywords: "ranking promotions highlights" },
  { href: "/admin/seo", label: "SEO & content", icon: "search", module: "seo", keywords: "blog sitemap faq" },
  // Content
  { href: "/admin/academy/courses", label: "Degrees & courses", icon: "grad", module: "academy", keywords: "academy certificates" },
  { href: "/admin/webinars", label: "Webinars", icon: "video", module: "academy", keywords: "events tickets" },
  { href: "/admin/tutorials", label: "Tutorials", icon: "book", module: "tutorials", keywords: "guides learning tours help drawer walkthrough spotlight characters mascot hindi lessons" },
  { href: "/admin/ventures", label: "Future ventures", icon: "bolt", module: "ventures", keywords: "future ventures drone dark factory automation briefs requests price approval guided scripts" },
  { href: "/admin/pdf", label: "PDF designer", icon: "filecheck", module: "pdf", keywords: "pdf templates starter fonts limits brand kit catalogue price list certificate" },
  // Support
  { href: "/admin/support/desk", label: "Support desk", icon: "headset", module: "support", keywords: "agent console customer card canned replies" },
  { href: "/admin/support/guide", label: "Guided scripts", icon: "headset", module: "support", keywords: "guide questionnaire call script gst msme trademark agent no training" },
  { href: "/admin/support", label: "Support & payments", icon: "headset", module: "support", keywords: "chat callbacks requests payments" },
  { href: "/admin/messages", label: "Messages", icon: "message", module: "messages", badge: "messages", keywords: "inbox" },
  { href: "/admin/notifications", label: "Notifications", icon: "mail", module: "messages", keywords: "broadcast bell templates delivery log push email" },
  { href: "/admin/messages-audit", label: "Message audit", icon: "message", module: "messages", keywords: "recorded chat" },
  { href: "/admin/newsletter", label: "Newsletter", icon: "mail", module: "messages", keywords: "subscribers" },
  // System
  { href: "/admin/business-types", label: "Business types", icon: "boxes", module: "settings", keywords: "wizard" },
  { href: "/admin/app-config", label: "App settings", icon: "sliders", module: "settings", keywords: "mobile programs" },
  { href: "/admin/settings", label: "Settings", icon: "settings", module: "settings", keywords: "site keys" },
  { href: "/admin/automation", label: "Automation & AI", icon: "bolt", module: "automation", keywords: "rules webhooks ai assistant scheduler jobs events triggers workflow when then" },
  { href: "/admin/flags", label: "Feature switches", icon: "flag", module: "settings", keywords: "flags toggles beta" },
  { href: "/admin/audit", label: "Audit log", icon: "audit", module: "audit", keywords: "history who did what" },
  { href: "/admin/backups", label: "Retention & backups", icon: "settings", module: "backups", keywords: "purge delete 30 days backup download restore viewer dry run" },
];

/** Routes that are not in the sidebar (yet) but belong to a module — used by the route guard and breadcrumbs. */
const EXTRA_ROUTES: [string, string | null][] = [
  ["/admin/forbidden", null],
  ["/admin/account", null],
  ["/admin/users", "users360"],
  ["/admin/insights", "dashboard"],
  ["/admin/market", "market"],
  ["/admin/ads", "ads"],
  ["/admin/keywords", "keywords"],
  ["/admin/pros", "pros"],
  ["/admin/franchise", "network"],
  ["/admin/b2b", "sellers"],
  ["/admin/b2c", "sellers"],
  ["/admin/finance", "finance"],
  ["/admin/ventures", "ventures"],
  ["/admin/automation", "automation"],
  ["/admin/notifications", "messages"],
  ["/admin/customers", "customers"],
  ["/admin/staff", "staff"],
  ["/admin/roles", "staff"],
  ["/admin/door", null], // custom login types (Admin → Roles → Login types) send people here first
];

/** Which permission module guards a path. `null` = open to any active staff member; `undefined` = unknown route. */
export function routeModule(pathname: string): string | null | undefined {
  if (pathname === "/admin") return "dashboard";
  let best: { len: number; mod: string | null } | undefined;
  const consider = (href: string, mod: string | null) => {
    if ((pathname === href || pathname.startsWith(`${href}/`)) && (!best || href.length > best.len)) best = { len: href.length, mod };
  };
  for (const n of ADMIN_NAV) if (n.href !== "/admin") consider(n.href, n.module);
  for (const [h, m] of EXTRA_ROUTES) consider(h, m);
  return best ? best.mod : undefined;
}

export type PermSet = Record<Action, boolean>;
export const NO_PERMS: PermSet = { view: false, edit: false, delete: false, export: false };
export const ALL_PERMS: PermSet = { view: true, edit: true, delete: true, export: true };
