import { Bell, BadgeIndianRupee, Boxes, Clapperboard, CreditCard, FileCheck2, GraduationCap, Inbox, Landmark, LifeBuoy, Megaphone, MessageSquare, Package, Share2, ShieldCheck, Star, Video, type LucideIcon } from "lucide-react";

// Icon + colour per topic, shared by the bell drawer and the Inbox page (client-safe).
export const TOPIC_META: Record<string, { icon: LucideIcon; label: string; tint: string }> = {
  orders: { icon: Package, label: "Orders", tint: "bg-brand/10 text-brand" },
  payments: { icon: CreditCard, label: "Payments", tint: "bg-ok/10 text-ok" },
  messages: { icon: MessageSquare, label: "Chats", tint: "bg-glow/15 text-brand" },
  support: { icon: LifeBuoy, label: "Support", tint: "bg-warn/15 text-warn" },
  leads: { icon: Inbox, label: "Enquiries", tint: "bg-brand/10 text-brand" },
  plans: { icon: BadgeIndianRupee, label: "Plan", tint: "bg-gold/20 text-gold" },
  documents: { icon: FileCheck2, label: "Documents", tint: "bg-ok/10 text-ok" },
  reviews: { icon: Star, label: "Reviews", tint: "bg-gold/20 text-gold" },
  stock: { icon: Boxes, label: "Stock", tint: "bg-warn/15 text-warn" },
  learning: { icon: GraduationCap, label: "Learning", tint: "bg-brand/10 text-brand" },
  webinars: { icon: Video, label: "Webinars", tint: "bg-brand/10 text-brand" },
  funding: { icon: Landmark, label: "Funding", tint: "bg-ok/10 text-ok" },
  influencers: { icon: Clapperboard, label: "Creators", tint: "bg-glow/15 text-brand" },
  network: { icon: Share2, label: "Network", tint: "bg-brand/10 text-brand" },
  offers: { icon: Megaphone, label: "Offers", tint: "bg-sale/10 text-sale" },
  account: { icon: ShieldCheck, label: "Account", tint: "bg-ink/10 text-ink" },
  general: { icon: Bell, label: "Updates", tint: "bg-mist text-muted" },
};
export const topicMeta = (t: string) => TOPIC_META[t] ?? TOPIC_META.general!;
