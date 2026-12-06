export type ActionResult = { ok?: boolean; error?: string; message?: string; id?: number; redirect?: string; at?: number } | undefined;
export const ok = (message: string, extra: { id?: number; redirect?: string } = {}): ActionResult => ({ ok: true, message, ...extra, at: Date.now() });
export const fail = (error: string): ActionResult => ({ ok: false, error, at: Date.now() });
