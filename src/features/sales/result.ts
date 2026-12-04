// Result shape shared by sales actions (matches Engine + Seller Hub toasts). Safe for client imports.
export type SaleResult = { ok?: boolean; error?: string; message?: string; at?: number } | undefined;
export const saleOk = (message: string): SaleResult => ({ ok: true, message, at: Date.now() });
export const saleFail = (error: string): SaleResult => ({ ok: false, error, at: Date.now() });
