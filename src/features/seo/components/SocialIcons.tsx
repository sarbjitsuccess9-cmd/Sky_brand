import { Globe } from "lucide-react";
import type { SocialHandle } from "../social";

// lucide v1 has no brand icons, so these are small inline SVGs (24x24, currentColor).
const P: Record<string, React.ReactNode> = {
  instagram: <><rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="17.2" cy="6.8" r="1.2" fill="currentColor" /></>,
  facebook: <path fill="currentColor" d="M14 8V6.5c0-.7.3-1 1-1h2V2h-3c-3 0-4.5 1.8-4.5 4.5V8H7v3.5h2.5V22H14V11.5h2.7L17 8z" />,
  youtube: <><rect x="2.5" y="5" width="19" height="14" rx="4" fill="none" stroke="currentColor" strokeWidth="2" /><path fill="currentColor" d="M10 9l5 3-5 3z" /></>,
  x: <path fill="currentColor" d="M3 3h4.6l4.5 6.2L17.6 3H20l-6.8 7.7L21 21h-4.6l-4.8-6.6L5.8 21H3.4l7.2-8.2z" />,
  linkedin: <><rect x="3" y="3" width="18" height="18" rx="3" fill="none" stroke="currentColor" strokeWidth="2" /><path fill="currentColor" d="M7 10h2v7H7zM8 6.8a1.2 1.2 0 110 2.4 1.2 1.2 0 010-2.4zM11 10h1.9v1c.4-.7 1.2-1.2 2.3-1.2 2 0 2.8 1.2 2.8 3.2V17h-2v-3.5c0-1-.3-1.6-1.2-1.6-.9 0-1.8.6-1.8 1.8V17h-2z" /></>,
  whatsapp: <><path fill="none" stroke="currentColor" strokeWidth="2" d="M4 20l1.2-4A8 8 0 1112 20a8 8 0 01-3.8-1z" /><path fill="currentColor" d="M9 8c.3 3 3 5.5 6 6l1-1.5-1.8-.9-.8.8c-1-.4-2-1.3-2.4-2.3l.8-.8L11 7z" /></>,
  telegram: <path fill="currentColor" d="M21 4L3 11l5 2 2 6 3-4 5 4zM9 13l8-6-6 7z" />,
  pinterest: <path fill="currentColor" d="M12 2a10 10 0 00-3.6 19.3c-.1-.8-.2-2 0-2.9l1.1-4.7s-.3-.6-.3-1.4c0-1.4.8-2.4 1.8-2.4.8 0 1.2.6 1.2 1.400 0 .8-.5 2.100-.8 3.200-.2 1 .5 1.800 1.500 1.800 1.800 0 3.200-1.900 3.200-4.600 0-2.400-1.700-4.100-4.200-4.100-2.900 0-4.600 2.200-4.600 4.400 0 .9.300 1.800.8 2.300.1.100.1.200.1.300l-.3 1.100c0 .2-.1.200-.3.100-1.200-.6-2-2.400-2-3.900 0-3.200 2.300-6.100 6.700-6.100 3.500 0 6.200 2.500 6.200 5.800 0 3.500-2.200 6.300-5.200 6.300-1 0-2-.5-2.300-1.200l-.6 2.400c-.2.900-.8 2-1.300 2.700A10 10 0 1012 2z" />,
};

export function SocialIcon({ platform, className = "size-5" }: { platform: string; className?: string }) {
  const p = P[platform.toLowerCase()];
  if (!p) return <Globe className={className} />;
  return <svg viewBox="0 0 24 24" className={className} aria-hidden="true">{p}</svg>;
}

export function SocialLinks({ handles, className = "" }: { handles: SocialHandle[]; className?: string }) {
  if (!handles.length) return null;
  return (
    <ul className={`flex flex-wrap items-center gap-2 ${className}`} aria-label="Sky Brand on social media">
      {handles.map((h) => (
        <li key={h.id}>
          <a href={h.url} target="_blank" rel="noopener noreferrer me" aria-label={`${h.label}${h.handle ? ` (${h.handle})` : ""}`} className="grid size-9 place-items-center rounded-full bg-white/10 text-white/80 transition hover:bg-brand hover:text-white">
            <SocialIcon platform={h.platform} />
          </a>
        </li>
      ))}
    </ul>
  );
}
