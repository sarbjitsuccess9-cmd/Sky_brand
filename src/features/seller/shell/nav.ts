// Seller Hub navigation — one list drives the top nav, the "More" menu, the mobile tab bar and the Ctrl+K palette.
// Add a page: add its route under src/app/seller/<route> and one line here.

export type NavItem = { href: string; label: string; icon: string; group: "main" | "commerce" | "grow"; keywords?: string };

export const SELLER_NAV: NavItem[] = [
  { href: "/seller", label: "Overview", icon: "LayoutDashboard", group: "main", keywords: "home dashboard revenue" },
  { href: "/seller/orders", label: "Orders", icon: "ShoppingBag", group: "main", keywords: "sales shipments" },
  { href: "/seller/products", label: "Products", icon: "Package", group: "main", keywords: "catalogue listing" },
  { href: "/seller/customers", label: "Customers", icon: "Users", group: "main", keywords: "buyers clients" },
  { href: "/seller/analytics", label: "Analytics", icon: "BarChart3", group: "main", keywords: "reports revenue charts" },
  { href: "/seller/inventory", label: "Inventory", icon: "Boxes", group: "commerce", keywords: "stock low stock" },
  { href: "/seller/reviews", label: "Reviews", icon: "Star", group: "commerce", keywords: "feedback ratings reply" },
  { href: "/seller/returns", label: "Returns", icon: "Undo2", group: "commerce", keywords: "refunds rto" },
  { href: "/seller/shipping", label: "Shipping & regions", icon: "Truck", group: "commerce", keywords: "courier charges city delivery region" },
  { href: "/seller/settings", label: "Settings", icon: "Settings", group: "commerce", keywords: "profile store bank upi password" },
  { href: "/seller/promote", label: "Promote", icon: "Zap", group: "grow", keywords: "highlight sponsored featured advertise visibility home top search" },
  { href: "/seller/ads", label: "Ads", icon: "Megaphone", group: "grow", keywords: "campaigns banner video slider promote" },
  { href: "/seller/leads", label: "Leads", icon: "Magnet", group: "grow", keywords: "enquiries buyers lead finder messages" },
  { href: "/seller/leadgen", label: "Lead generator", icon: "Megaphone", group: "grow", keywords: "lead generation google seo domain ads facebook instagram youtube amazon impressions" },
  { href: "/seller/supply", label: "Supply network", icon: "Truck", group: "grow", keywords: "suppliers pipeline automation warehouse warehousing distributors" },
  { href: "/seller/growth", label: "Growth", icon: "Sprout", group: "grow", keywords: "tutorials tips events posts practices" },
  { href: "/seller/pdf", label: "PDF designer", icon: "FileText", group: "grow", keywords: "pdf catalogue price list brochure certificate flyer letterhead brand kit logo templates slides" },
  { href: "/seller/design", label: "Design studio", icon: "Palette", group: "grow", keywords: "design product mockup" },
  { href: "/seller/funding", label: "Funding & loans", icon: "Landmark", group: "grow", keywords: "loan finance credit working capital lender" },
  { href: "/seller/sales", label: "Upcoming sales", icon: "BadgePercent", group: "grow", keywords: "sale festival deal opt in promotion" },
  { href: "/seller/promote", label: "Promote & highlight", icon: "Zap", group: "grow", keywords: "advertise highlight sponsored featured boost" },
  { href: "/seller/influencers", label: "Creators & influencers", icon: "Clapperboard", group: "grow", keywords: "influencer creator video reel promote brand" },
  { href: "/seller/messages", label: "Business chat", icon: "MessageSquareText", group: "commerce", keywords: "chat messages inbox buyers suppliers" },
  { href: "/seller/help", label: "Talk to us", icon: "LifeBuoy", group: "commerce", keywords: "support help call callback chat ca documentation" },
  { href: "/seller/compliance", label: "Compliance", icon: "ShieldCheck", group: "grow", keywords: "gst gstin msme ca certificates licence" },
];

export function isActive(pathname: string, href: string) {
  return href === "/seller" ? pathname === "/seller" : pathname === href || pathname.startsWith(`${href}/`);
}
