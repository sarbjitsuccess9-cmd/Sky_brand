// Portfolio + resume data. Safe on server and client. `cleanPortfolio` is the only door in: every field is trimmed, capped and URL-checked.
export type PortfolioData = {
  name: string; headline: string; about: string; photo: string; email: string; phone: string; city: string; open_to: string;
  show_contact: boolean; accent: string; theme: "light" | "dark" | "warm";
  links: { label: string; url: string }[]; skills: string[]; languages: string[]; services: string[];
  experience: { role: string; org: string; from: string; to: string; summary: string }[];
  education: { degree: string; school: string; year: string }[];
  projects: { title: string; url: string; image: string; summary: string }[];
};
export const emptyPortfolio = (): PortfolioData => ({
  name: "", headline: "", about: "", photo: "", email: "", phone: "", city: "", open_to: "", show_contact: false, accent: "#0a6ad8", theme: "light",
  links: [], skills: [], languages: [], services: [], experience: [], education: [], projects: [],
});

const s = (v: unknown, n: number) => String(v ?? "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, n);
const ml = (v: unknown, n: number) => String(v ?? "").replace(/[<>]/g, "").replace(/\r/g, "").trim().slice(0, n);
const url = (v: unknown) => { const t = String(v ?? "").trim().slice(0, 300); return /^https?:\/\/[^\s]+$/i.test(t) ? t : ""; };
const path = (v: unknown) => { const t = String(v ?? "").trim().slice(0, 300); return /^(\/uploads\/|https?:\/\/)[^\s<>"]+$/i.test(t) ? t : ""; };
const arr = <T,>(v: unknown, max: number, f: (x: Record<string, unknown>) => T): T[] => (Array.isArray(v) ? v.slice(0, max).map((x) => f((x ?? {}) as Record<string, unknown>)) : []);
const strs = (v: unknown, max: number, n: number) => (Array.isArray(v) ? v : String(v ?? "").split(/[,\n]/)).map((x) => s(x, n)).filter(Boolean).slice(0, max);

export function cleanPortfolio(raw: unknown): PortfolioData {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const accent = /^#[0-9a-f]{6}$/i.test(String(r.accent ?? "")) ? String(r.accent) : "#0a6ad8";
  return {
    name: s(r.name, 80), headline: s(r.headline, 140), about: ml(r.about, 2500), photo: path(r.photo), email: s(r.email, 120), phone: s(r.phone, 24), city: s(r.city, 80), open_to: s(r.open_to, 120),
    show_contact: !!r.show_contact, accent, theme: r.theme === "dark" || r.theme === "warm" ? r.theme : "light",
    links: arr(r.links, 8, (x) => ({ label: s(x.label, 30), url: url(x.url) })).filter((l) => l.url),
    skills: strs(r.skills, 40, 40), languages: strs(r.languages, 10, 30), services: strs(r.services, 12, 80),
    experience: arr(r.experience, 12, (x) => ({ role: s(x.role, 80), org: s(x.org, 80), from: s(x.from, 20), to: s(x.to, 20), summary: ml(x.summary, 600) })).filter((e) => e.role || e.org),
    education: arr(r.education, 8, (x) => ({ degree: s(x.degree, 100), school: s(x.school, 100), year: s(x.year, 20) })).filter((e) => e.degree || e.school),
    projects: arr(r.projects, 12, (x) => ({ title: s(x.title, 100), url: url(x.url), image: path(x.image), summary: ml(x.summary, 400) })).filter((p) => p.title),
  };
}
