import "server-only";
import { cache } from "react";
import { one } from "@/lib/db";
import { cleanPortfolio, type PortfolioData } from "./types";

export type PortfolioRow = { id: number; eb_vendor_id: number; slug: string; kind: "person" | "company"; is_published: number; data: PortfolioData; updated_at: string };
type Raw = Omit<PortfolioRow, "data"> & { data: string };
const parse = (r: Raw | null): PortfolioRow | null => { if (!r) return null; let d: unknown = {}; try { d = JSON.parse(r.data); } catch { /* corrupt row: show empty */ } return { ...r, data: cleanPortfolio(d) }; };
const COLS = "id, eb_vendor_id, slug, kind, is_published, data, updated_at";
export const portfolioOf = async (uid: number) => parse(await one<Raw>(`SELECT ${COLS} FROM sky_portfolios WHERE eb_vendor_id = ?`, [uid]).catch(() => null));
export const portfolioBySlug = cache(async (slug: string) => parse(await one<Raw>(`SELECT ${COLS} FROM sky_portfolios WHERE slug = ?`, [slug.toLowerCase().slice(0, 80)]).catch(() => null)));
