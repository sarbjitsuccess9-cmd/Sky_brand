import Link from "next/link";
import { Search } from "lucide-react";
import { PageHeader } from "@/features/engine/shared/ui";
import type { InvoicingAccess } from "../owner";
import { catalogCategories, customerDuplicates, customerTags, getProfile, getSavedDesign, listCatalog, listCustomers, listProducts } from "../queries";
import { skyFontFilesPresent } from "../doc/skyFonts";
import { CatalogAdmin, CustomersManager, ProductsManager } from "../components/Managers";
import { DesignEditor } from "../components/DesignEditor";
import { SettingsForm } from "../components/SettingsForm";
import { invoicingBase } from "../types";
import { InvoicingTabs } from "./Tabs";

type SP = Record<string, string | undefined>;

function Toolbar({ action, q, placeholder }: { action: string; q?: string; placeholder: string }) {
  return (
    <form action={action} className="mb-4 flex h-11 w-full items-center gap-2 rounded-full border border-line bg-white px-4 sm:max-w-sm">
      <Search className="size-4 text-faint" />
      <input name="q" defaultValue={q} placeholder={placeholder} className="h-full flex-1 bg-transparent text-[14px] outline-none placeholder:text-faint" />
    </form>
  );
}
function Pager({ href, page, total, pageSize, q }: { href: string; page: number; total: number; pageSize: number; q?: string }) {
  const pages = Math.ceil(total / pageSize);
  if (pages <= 1) return null;
  const to = (p: number) => `${href}?${new URLSearchParams({ ...(q ? { q } : {}), page: String(p) })}`;
  return (
    <div className="mt-4 flex items-center justify-between text-[13px]">
      {page > 1 ? <Link href={to(page - 1)} className="rounded-full border border-line px-4 py-2 font-semibold hover:bg-mist">Previous</Link> : <span />}
      <span className="text-muted">Page {page} of {pages}</span>
      {page < pages ? <Link href={to(page + 1)} className="rounded-full border border-line px-4 py-2 font-semibold hover:bg-mist">Next</Link> : <span />}
    </div>
  );
}

export async function ProductsPage({ access, sp }: { access: InvoicingAccess; sp: SP }) {
  const base = invoicingBase(access.owner);
  const [data, profile] = await Promise.all([listProducts(access.owner, { q: sp.q, page: Number(sp.page) || 1 }), getProfile(access.owner)]);
  return (
    <>
      <PageHeader eyebrow="Sell · Bill generator" title="Products & services" description="Everything you bill is remembered here and suggested next time. Default products stay available for everyone." />
      <InvoicingTabs base={base} active="products" admin={access.owner.role === "admin"} />
      <Toolbar action={`${base}/products`} q={sp.q} placeholder="Search your products" />
      <ProductsManager rows={data.rows} total={data.total} gstRegistered={profile.gstRegistered} />
      <Pager href={`${base}/products`} page={data.page} total={data.total} pageSize={data.pageSize} q={sp.q} />
    </>
  );
}

export async function CustomersPage({ access, sp }: { access: InvoicingAccess; sp: SP }) {
  const base = invoicingBase(access.owner);
  const [data, dups, tags] = await Promise.all([listCustomers(access.owner, { q: sp.q, tag: sp.tag, page: Number(sp.page) || 1 }), customerDuplicates(access.owner), customerTags(access.owner)]);
  return (
    <>
      <PageHeader eyebrow="Sell · Bill generator" title="Customers" description="Everyone you bill, fully editable. Click a customer for their bills, payments, orders and what they owe." />
      <InvoicingTabs base={base} active="customers" admin={access.owner.role === "admin"} />
      <Toolbar action={`${base}/customers`} q={sp.q} placeholder="Search name, mobile, GSTIN or tag" />
      <CustomersManager rows={data.rows} total={data.total} base={base} isAdmin={access.owner.role === "admin"} dups={dups} tags={tags} activeTag={sp.tag} />
      <Pager href={`${base}/customers`} page={data.page} total={data.total} pageSize={data.pageSize} q={sp.q} />
    </>
  );
}

export async function SettingsPage({ access }: { access: InvoicingAccess }) {
  const base = invoicingBase(access.owner);
  const profile = await getProfile(access.owner);
  return (
    <>
      <PageHeader eyebrow="Sell · Bill generator" title="Business details & numbering" description="What prints on every bill, and how your bill numbers run." />
      <InvoicingTabs base={base} active="settings" admin={access.owner.role === "admin"} />
      <SettingsForm profile={profile} />
    </>
  );
}

export async function DesignsPage({ access }: { access: InvoicingAccess }) {
  const base = invoicingBase(access.owner);
  const [profile, saved] = await Promise.all([getProfile(access.owner), getSavedDesign(access.owner)]);
  return (
    <>
      <PageHeader eyebrow="Sell · Bill generator" title="Bill designs" description="Pick a look, tune colours, fonts and columns, and watch the sample bill change." />
      <InvoicingTabs base={base} active="designs" admin={access.owner.role === "admin"} />
      <DesignEditor profile={profile} isAdmin={access.owner.role === "admin"} saved={saved} skyFonts={skyFontFilesPresent()} />
    </>
  );
}

export async function CatalogPage({ access, sp }: { access: InvoicingAccess; sp: SP }) {
  const base = invoicingBase(access.owner);
  const [data, cats] = await Promise.all([listCatalog({ q: sp.q, category: sp.category, page: Number(sp.page) || 1, pageSize: 50, includeInactive: true }), catalogCategories()]);
  return (
    <>
      <PageHeader eyebrow="Admin · Bill generator" title="Default catalogue" description="Products and services with HSN/SAC and reference GST rates that every user can pick. Rates are reference only — mark anything uncertain as “verify”." />
      <InvoicingTabs base={base} active="catalog" admin />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Toolbar action={`${base}/catalog`} q={sp.q} placeholder="Search name, keyword or code" />
        <div className="no-scrollbar -mt-4 flex gap-1.5 overflow-x-auto pb-2">
          <Link href={`${base}/catalog`} className={`whitespace-nowrap rounded-full px-3 py-1.5 text-[12.5px] font-semibold ${!sp.category ? "bg-ink text-white" : "bg-mist text-muted"}`}>All ({cats.reduce((s, c) => s + c.n, 0)})</Link>
          {cats.map((c) => <Link key={c.category} href={`${base}/catalog?category=${encodeURIComponent(c.category)}`} className={`whitespace-nowrap rounded-full px-3 py-1.5 text-[12.5px] font-semibold ${sp.category === c.category ? "bg-ink text-white" : "bg-mist text-muted"}`}>{c.category} ({c.n})</Link>)}
        </div>
      </div>
      <CatalogAdmin rows={data.rows} categories={cats.map((c) => c.category)} />
      <Pager href={`${base}/catalog`} page={data.page} total={data.total} pageSize={data.pageSize} q={sp.q} />
    </>
  );
}
