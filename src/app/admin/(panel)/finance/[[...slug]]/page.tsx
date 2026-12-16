import { adminBooks } from "@/features/books/owner";
import { BooksRouter } from "@/features/books/BooksRouter";

export const metadata = { title: "Finance" };

// SKY BRAND FINANCE — the company's own books, platform revenue, refunds, payout liabilities, ITR/returns oversight. Docs: docs/modules/finance.md
export default async function AdminFinancePage({ params, searchParams }: { params: Promise<{ slug?: string[] }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const a = await adminBooks("view");
  return <BooksRouter a={a} slug={slug} sp={sp} />;
}
