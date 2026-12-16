import type { BooksAccess } from "../owner";
import type { SP } from "../components/kit";

export type Ctx = { a: BooksAccess; base: string; sp: SP; rest: string[]; disclaimer: string };
export const pageNo = (v: string | string[] | undefined) => Math.max(1, Math.trunc(Number(Array.isArray(v) ? v[0] : v)) || 1);
