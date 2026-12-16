import { notFound } from "next/navigation";
import { PageHeader } from "@/features/engine/shared/ui";
import { BooksNav, type NavItem } from "./components/Nav";
import { Overview } from "./pages/Overview";
import { Entries } from "./pages/Entries";
import { Bills } from "./pages/Bills";
import { Parties } from "./pages/Parties";
import { Accounts, Banks } from "./pages/Accounts";
import { Returns } from "./pages/Returns";
import { Gst, Tds } from "./pages/Gst";
import { Calendar } from "./pages/Calendar";
import { Filings } from "./pages/Filings";
import { TaxPage } from "./pages/TaxPage";
import { Reports } from "./pages/Reports";
import { Close } from "./pages/Close";
import { Settings } from "./pages/Settings";
import { Oversight, Payouts, Refunds, Rates, Revenue } from "./pages/AdminPages";
import type { Ctx } from "./pages/ctx";
import type { BooksAccess } from "./owner";
import type { SP } from "./components/kit";
import { ensureBooks } from "./core";
import { getDisclaimer } from "./config";
import { booksBase } from "./types";

type Def = { label: string; title: string; blurb: string; admin?: boolean; render: (c: Ctx) => Promise<React.ReactNode> };
const SECTIONS: Record<string, Def> = {
  overview: { label: "Overview", title: "Your books at a glance", blurb: "Profit, cash, what you owe and what is due - without the accounting jargon.", render: Overview },
  entries: { label: "Day book", title: "Day book", blurb: "Every sale, expense and payment you record. Bills you issue arrive here automatically.", render: Entries },
  bills: { label: "Supplier bills", title: "Bills you owe", blurb: "Track what suppliers bill you, when it is due and the TDS you deduct.", render: Bills },
  parties: { label: "Parties", title: "Customers & suppliers", blurb: "Who owes you and whom you owe, with a ledger for each.", render: Parties },
  banks: { label: "Bank & cash", title: "Bank, cash & wallets", blurb: "Every place your money sits, with live balances.", render: Banks },
  returns: { label: "Returns", title: "Returns & credit notes", blurb: "Sales returns, credit notes and refunds in one register.", render: Returns },
  gst: { label: "GST", title: "GST summary", blurb: "Tax collected, credit you can claim and what is payable - plus GSTR working sheets.", render: Gst },
  tds: { label: "TDS", title: "TDS tracker", blurb: "Tax you deduct from suppliers and tax customers deduct from you.", render: Tds },
  calendar: { label: "Calendar", title: "Returns calendar", blurb: "GST, TDS, advance tax and ITR due dates with reminders.", render: Calendar },
  filings: { label: "ITR & filings", title: "ITR & filings", blurb: "A tracker for every return - checklist, status, acknowledgement.", render: Filings },
  tax: { label: "Tax calculator", title: "Income-tax estimate", blurb: "Old vs new regime and presumptive 44AD / 44ADA, with the advance-tax schedule.", render: TaxPage },
  reports: { label: "Reports", title: "Reports & statements", blurb: "Profit & loss, balance sheet, cash flow, trial balance and more. Export or print.", render: Reports },
  accounts: { label: "Accounts", title: "Accounts & journal", blurb: "Chart of accounts, opening balances, journal and manual entries.", render: Accounts },
  close: { label: "Year-end", title: "Year-end close", blurb: "Close a financial year and lock it.", render: Close },
  settings: { label: "Settings", title: "Tax profile", blurb: "GST, PAN and filing details that shape your calendar and forms.", render: Settings },
  revenue: { label: "Revenue", title: "Platform revenue", blurb: "What Sky earned, by plan and by purpose.", admin: true, render: Revenue },
  payouts: { label: "Payouts owed", title: "Payout liabilities", blurb: "Partners, network members, creators, ad refunds and commissions still to be paid.", admin: true, render: Payouts },
  refunds: { label: "Refunds", title: "Refunds & returns register", blurb: "Platform refunds, ad-balance refunds and shop returns.", admin: true, render: Refunds },
  oversight: { label: "Client filings", title: "ITR & returns oversight", blurb: "Every client's filings and CA cases, with totals.", admin: true, render: Oversight },
  rates: { label: "Rates & rules", title: "Rates, rules & access", blurb: "Dated tax rates, reminder days and which plans get books.", admin: true, render: Rates },
};
const ORDER = ["overview", "entries", "bills", "parties", "banks", "returns", "gst", "tds", "calendar", "filings", "tax", "reports", "accounts", "close", "settings"];
const ADMIN_ORDER = ["overview", "revenue", "entries", "bills", "parties", "banks", "returns", "refunds", "payouts", "gst", "tds", "calendar", "filings", "oversight", "tax", "reports", "accounts", "close", "settings", "rates"];

/** One router for /engine/books/* and /admin/finance/*: same pages, different owner. The route files only resolve access and call this. */
export async function BooksRouter({ a, slug = [], sp }: { a: BooksAccess; slug?: string[]; sp: SP }) {
  const base = booksBase(a.owner);
  const key = slug[0] ?? "overview";
  const def = SECTIONS[key];
  if (!def || (def.admin && !a.isStaff)) notFound();
  await ensureBooks(a.owner);
  const disclaimer = await getDisclaimer();
  const nav: NavItem[] = (a.isStaff ? ADMIN_ORDER : ORDER).map((k) => ({ key: k, label: SECTIONS[k]!.label, href: `${base}/${k === "overview" ? "" : k}`.replace(/\/$/, "") }));
  const content = await def.render({ a, base, sp, rest: slug, disclaimer });
  return (
    <>
      <PageHeader eyebrow={a.isStaff ? "Finance · Sky Brand books" : "Run · Books & tax"} title={def.title} description={def.blurb} />
      <BooksNav items={nav} active={key} />
      {content}
    </>
  );
}
