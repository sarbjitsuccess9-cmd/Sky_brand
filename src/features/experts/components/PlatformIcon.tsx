import { Handshake, MessageCircle, Phone, Video } from "lucide-react";
import type { Platform } from "../types";

const ICONS = { zoom: Video, in_person: Handshake, call: Phone, chat: MessageCircle } as const;

export function PlatformIcon({ platform, className }: { platform: Platform | string; className?: string }) {
  const Icon = ICONS[platform as Platform] ?? Video;
  return <Icon className={className} aria-hidden />;
}
