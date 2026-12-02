import { Briefcase, Calculator, FileCheck2, Landmark, Megaphone, Scale, Server, Ship, Sparkles, UsersRound } from "lucide-react";

const ICONS = {
  business_coach: Briefcase,
  compliance: FileCheck2,
  ca_tax: Calculator,
  legal: Scale,
  marketing: Megaphone,
  funding: Landmark,
  tech: Server,
  export: Ship,
  hr: UsersRound,
} as const;

export function TypeIcon({ type, className }: { type: string; className?: string }) {
  const Icon = ICONS[type as keyof typeof ICONS] ?? Sparkles;
  return <Icon className={className} aria-hidden />;
}
