import { engineBooks } from "@/features/books/owner";
import { BooksRouter } from "@/features/books/BooksRouter";
import { BooksLocked } from "@/features/books/components/Locked";

export const metadata = { title: "Books & tax" };

// BOOKS & TAX — double-entry books, GST/TDS, returns calendar, ITR manager. Plans up to the price ceiling. Docs: docs/modules/finance.md
export default async function EngineBooksPage({ params, searchParams }: { params: Promise<{ slug?: string[] }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const a = await engineBooks(`/engine/books${slug?.length ? `/${slug.join("/")}` : ""}`);
  if (!a.allowed) return <BooksLocked a={a} />;
  return <BooksRouter a={a} slug={slug} sp={sp} />;
}
