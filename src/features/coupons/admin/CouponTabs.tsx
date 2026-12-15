import { LinkTabs } from "@/features/admin/components/AdminUI";

const TABS = [
  { key: "coupons", label: "Coupons", href: "/admin/coupons" },
  { key: "links", label: "Links", href: "/admin/coupons/links" },
  { key: "grants", label: "Grants & trials", href: "/admin/coupons/grants" },
  { key: "expiry", label: "Plan expiry", href: "/admin/coupons/expiry" },
  { key: "reports", label: "Reports", href: "/admin/coupons/reports" },
];
export function CouponTabs({ active }: { active: string }) {
  return <LinkTabs active={active} items={TABS} />;
}
