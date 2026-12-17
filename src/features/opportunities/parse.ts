import { field } from "@/lib/utils";
import { CATEGORIES, JOB_KINDS, LOCATION_MODES, PAY_PERIODS } from "./types";

// Reads and validates the posting form (Engine + Admin share it). Text only: descriptions are shown as plain text, never as HTML.
export type JobInput = {
  title: string; kind: string; category: string; summary: string | null; description: string; requirements: string | null; perks: string | null; skills: string | null;
  location_mode: string; city: string | null; state: string | null; pay_min: number | null; pay_max: number | null; pay_period: string; show_pay: number;
  openings: number; experience_min: number; apply_by: string | null; hire_mode: "sky" | "direct";
};
const CAT_KEYS = CATEGORIES.map(([k]) => k).filter((k) => k !== "talent-pool");

const clean = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim();
const num = (fd: FormData, name: string): number | null => {
  const raw = field(fd, name).replace(/[, ₹]/g, "");
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : NaN;
};

export function parseJob(fd: FormData): { ok: true; v: JobInput } | { ok: false; error: string } {
  const title = clean(field(fd, "title")).slice(0, 120);
  if (title.length < 5) return { ok: false, error: "Give the role a clear title (at least 5 characters)." };
  const kind = field(fd, "kind");
  if (!(JOB_KINDS as readonly string[]).includes(kind)) return { ok: false, error: "Choose the type: job, internship, freelance, gig or contract." };
  const category = field(fd, "category") || "general";
  if (!CAT_KEYS.includes(category)) return { ok: false, error: "Choose a category." };
  const description = clean(field(fd, "description")).slice(0, 8000);
  if (description.length < 60) return { ok: false, error: "Describe the work in at least a few sentences (60 characters) so candidates know what to expect." };
  const mode = field(fd, "location_mode");
  if (!(LOCATION_MODES as readonly string[]).includes(mode)) return { ok: false, error: "Choose on-site, remote or hybrid." };
  const city = clean(field(fd, "city")).slice(0, 80);
  if (mode !== "remote" && !city) return { ok: false, error: "Add the city, or choose Remote." };
  const period = field(fd, "pay_period") || "month";
  if (!(PAY_PERIODS as readonly string[]).includes(period)) return { ok: false, error: "Choose how the pay is counted." };
  const pay_min = num(fd, "pay_min");
  const pay_max = num(fd, "pay_max");
  if (Number.isNaN(pay_min) || Number.isNaN(pay_max)) return { ok: false, error: "Pay must be a number." };
  if (pay_min != null && pay_max != null && pay_max < pay_min) return { ok: false, error: "The top of the pay range is lower than the bottom." };
  const openings = Math.round(Number(field(fd, "openings") || 1));
  if (!Number.isFinite(openings) || openings < 1 || openings > 500) return { ok: false, error: "Openings must be between 1 and 500." };
  const exp = Math.round(Number(field(fd, "experience_min") || 0));
  if (!Number.isFinite(exp) || exp < 0 || exp > 30) return { ok: false, error: "Years of experience must be between 0 and 30." };
  const applyBy = field(fd, "apply_by");
  if (applyBy) {
    const d = new Date(`${applyBy}T23:59:59`);
    if (Number.isNaN(d.getTime())) return { ok: false, error: "That closing date doesn't look right." };
    if (d.getTime() < Date.now()) return { ok: false, error: "The closing date is in the past." };
    if (d.getTime() > Date.now() + 366 * 86_400_000) return { ok: false, error: "Choose a closing date within a year." };
  }
  const skills = clean(field(fd, "skills")).split(/[,\n]/).map((s) => s.trim()).filter(Boolean).slice(0, 12).map((s) => s.slice(0, 40));
  return {
    ok: true,
    v: {
      title, kind, category, summary: clean(field(fd, "summary")).slice(0, 300) || null, description,
      requirements: clean(field(fd, "requirements")).slice(0, 4000) || null, perks: clean(field(fd, "perks")).slice(0, 2000) || null,
      skills: skills.join(", ") || null, location_mode: mode, city: city || null, state: clean(field(fd, "state")).slice(0, 80) || null,
      pay_min, pay_max, pay_period: period, show_pay: fd.get("show_pay") ? 1 : 0, openings, experience_min: exp, apply_by: applyBy || null,
      hire_mode: field(fd, "hire_mode") === "sky" ? "sky" : "direct",
    },
  };
}
