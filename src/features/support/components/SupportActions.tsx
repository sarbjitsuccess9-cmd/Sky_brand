"use client";

import Link from "next/link";
import { MessageCircle, PhoneCall } from "lucide-react";
import { cn } from "@/lib/utils";

// Shared contract: live chat + "call me" buttons for any page (platform connections, lead generator, MLM support,
// warehousing, automation…). The support workstream replaces these stubs with the real chat drawer and callback form,
// keeping the same props. `topic` groups conversations for agents, e.g. "platform:amazon", "leadgen", "mlm", "warehouse".
type Props = { topic: string; context?: string; label?: string; className?: string; variant?: "solid" | "outline" | "ghost" };

const base = "inline-flex h-11 items-center justify-center gap-2 rounded-full px-5 text-[14px] font-semibold transition active:scale-95";
const styles = { solid: "bg-brand text-white hover:bg-brand-600", outline: "border border-line bg-white hover:border-ink", ghost: "hover:bg-mist" };

export function LiveChatButton({ topic, label = "Live chat with us", className, variant = "solid" }: Props) {
  return (
    <Link href={`/support?topic=${encodeURIComponent(topic)}#chat`} className={cn(base, styles[variant], className)}>
      <MessageCircle className="size-4" /> {label}
    </Link>
  );
}

export function CallbackButton({ topic, label = "Get a call", className, variant = "outline" }: Props) {
  return (
    <Link href={`/support?topic=${encodeURIComponent(topic)}#call`} className={cn(base, styles[variant], className)}>
      <PhoneCall className="size-4" /> {label}
    </Link>
  );
}
