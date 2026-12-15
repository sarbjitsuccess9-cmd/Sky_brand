// Every kind of account that can sign in on the public login page (staff use /admin/login).
// Client-safe: labels, copy and pictures only. The database side lives in src/features/accounts/registry.ts.
//
//   role          table                 PHP folder
//   customer      client_list           (root) / client/
//   entrepreneur  eb_vendor_list        business_services/
//   vendor        vendor_list           vendor/ · vendor_b2b/
//   retailer      b_vendor_list         vendor_retail/
//   network       m_vendor_list         distributor/
//   franchise     f_distributor_list    franchise/

export type PublicRole = "customer" | "entrepreneur" | "vendor" | "retailer" | "network" | "franchise" | "pro";

export type UserType = {
  role: PublicRole;
  label: string; // short name on the picker
  title: string; // login heading
  blurb: string; // one line under the label
  image: string; // portrait on the picker card
  scene: string; // big picture on the left panel
  home: string; // where they land after signing in
  loginHint: string; // what the login field accepts
  cta: string; // sign-in button
  signupTitle: string;
  signupLine: string;
  perks: string[];
};

export const USER_TYPES: UserType[] = [
  {
    role: "customer",
    label: "Shopper",
    title: "Welcome back.",
    blurb: "Shop, track orders, save favourites",
    image: "/media/people/persona-homemaker.jpg",
    scene: "/media/hero/hero-shopping.jpg",
    home: "/account",
    loginHint: "Email",
    cta: "Sign in",
    signupTitle: "Create your shopping account",
    signupLine: "Shop 100+ categories with tracked delivery and easy returns.",
    perks: ["Orders, wishlist and returns in one place", "Tracked delivery and easy returns", "Faster checkout every time"],
  },
  {
    role: "entrepreneur",
    label: "Start a business",
    title: "Welcome back, founder.",
    blurb: "Business Engine, storefront, documents",
    image: "/media/people/persona-startup.jpg",
    scene: "/media/hero/hero-entrepreneur.jpg",
    home: "/engine",
    loginHint: "Email",
    cta: "Open my Business Engine",
    signupTitle: "Turn your idea into a business",
    signupLine: "Your account comes with a free start on the Entrepreneur plan.",
    perks: ["Your Business Engine and storefront", "GST, MSME and trademark help", "A team that picks up the phone"],
  },
  {
    role: "vendor",
    label: "B2B seller",
    title: "Your wholesale desk is ready.",
    blurb: "Sell in bulk to businesses",
    image: "/media/people/persona-distributor.jpg",
    scene: "/media/hero/hero-warehouse.jpg",
    home: "/seller",
    loginHint: "Email or username",
    cta: "Open my Seller Hub",
    signupTitle: "Open your wholesale desk",
    signupLine: "Sell in bulk to shops and businesses across India.",
    perks: ["Bulk orders and buyer leads", "Inventory, courier rates and regions", "Ads that put you in front of buyers"],
  },
  {
    role: "retailer",
    label: "Retail seller",
    title: "Your shop is waiting.",
    blurb: "List retail products for shoppers",
    image: "/media/people/persona-professional.jpg",
    scene: "/media/banners/banner-studio-portrait.jpg",
    home: "/seller",
    loginHint: "Email or mobile",
    cta: "Open my Seller Hub",
    signupTitle: "Open your shop on Sky",
    signupLine: "List your products and reach shoppers this week.",
    perks: ["List products in minutes", "Orders, returns and reviews in one place", "Grow with ads and seller tips"],
  },
  {
    role: "network",
    label: "Network partner",
    title: "Your network is growing.",
    blurb: "Earn by building a team",
    image: "/media/people/persona-employee.jpg",
    scene: "/media/hero/hero-globe.jpg",
    home: "/network",
    loginHint: "Email, mobile or member ID",
    cta: "Open my network",
    signupTitle: "Join the Sky network",
    signupLine: "Build a team, share products you love and earn as you grow.",
    perks: ["Track your team and earnings", "Share your referral link", "Rank and payout at a glance"],
  },
  {
    role: "franchise",
    label: "Franchise owner",
    title: "Welcome back, partner.",
    blurb: "Own an outlet in your city",
    image: "/media/people/persona-investor.jpg",
    scene: "/media/hero/hero-city-night.jpg",
    home: "/franchise",
    loginHint: "Email or mobile",
    cta: "Open my franchise desk",
    signupTitle: "Apply for a franchise",
    signupLine: "Tell us where you want your outlet. We review every application within 48 hours.",
    perks: ["Territory, outlet and agreement in one view", "Licences checklist", "Bulk stock and setup support"],
  },
  {
    role: "pro",
    label: "Professional partner",
    title: "Your clients are waiting.",
    blurb: "CA, lawyer, documenter and more",
    image: "/media/people/persona-professional.jpg",
    scene: "/media/hero/hero-entrepreneur.jpg",
    home: "/pro",
    loginHint: "Email, mobile or partner ID",
    cta: "Open my partner desk",
    signupTitle: "Join as a professional partner",
    signupLine: "Get matched with businesses that need a CA, lawyer, documenter or accountant. We review every application within 48 hours.",
    perks: ["Pick the enquiries you want", "Recorded chat keeps every client safe", "Quotes, deliverables and payouts in one place"],
  },
];

const ALIASES: Record<string, PublicRole> = { business: "entrepreneur", shop: "customer", b2b: "vendor", retail: "retailer", mlm: "network", distributor: "network" };

/** Reads `?as=` (also the old `business` / `shop` values). */
export function parseRole(raw: string | null | undefined, fallback: PublicRole = "customer"): PublicRole {
  const v = String(raw ?? "").toLowerCase();
  if (USER_TYPES.some((t) => t.role === v)) return v as PublicRole;
  return ALIASES[v] ?? fallback;
}

export function userType(role: string | null | undefined): UserType {
  return USER_TYPES.find((t) => t.role === role) ?? USER_TYPES[0]!;
}

/** Landing page after sign-in for any session role (admin included). */
export function homeFor(role: string): string {
  return role === "admin" ? "/admin" : userType(role).home;
}

/** Label inside a sentence ("your retail seller account", "your B2B seller account"). */
export function inSentence(label: string): string {
  return label.startsWith("B2B") ? label : label.toLowerCase();
}
