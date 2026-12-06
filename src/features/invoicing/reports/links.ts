// Where the bill screens (owned by the invoicing core) live. Change here if the core moves a route.
import type { OwnerRole } from "../types";
import { invoicingBase } from "../types";

export const billLinks = (role: OwnerRole | "admin") => {
  const base = invoicingBase(role);
  return {
    base,
    reports: `${base}/reports`,
    recurring: `${base}/reports/recurring`,
    create: `${base}/new`,
    view: (id: number) => `${base}/${id}`,
    edit: (id: number) => `${base}/${id}/edit`,
    print: (id: number) => `${base}/${id}?print=1`,
    duplicate: (id: number) => `${base}/new?duplicate=${id}`,
    creditNote: (id: number) => `${base}/new?creditNote=${id}`,
    share: (token: string) => `/inv/${token}`,
  };
};
