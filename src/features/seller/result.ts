// Shared result shape for Seller Hub server actions (safe to import from client components).
export type ActionResult = { ok?: boolean; error?: string; message?: string; id?: number; at?: number } | undefined;
export const ok = (message: string, id?: number): ActionResult => ({ ok: true, message, id, at: Date.now() });
export const fail = (error: string): ActionResult => ({ ok: false, error, at: Date.now() });
