import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink, LogOut, Search } from "lucide-react";
import { requireRole } from "@/lib/session";
import { logoutAction } from "@/features/auth/actions";
import { sidebarCounts } from "@/features/admin/queries";
import { AdminMobileNav, AdminSidebar, InboxLink } from "@/features/admin/components/AdminNav";
import { Avatar } from "@/components/ui/Bits";
import { StaffHeartbeat } from "@/features/support/components/StaffConsole";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · Sky Admin" }, robots: { index: false } };

// Staff-only shell. Every page below this layout requires an admin session.
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await requireRole("admin", "/admin");
  const counts = await sidebarCounts();
  return (
    <div className="flex min-h-dvh bg-mist">
      <StaffHeartbeat />
      <AdminSidebar counts={counts} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-line bg-white/85 pt-safe backdrop-blur-xl">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
            <AdminMobileNav counts={counts} />
            <form action="/admin/entrepreneurs" className="flex h-10 max-w-md flex-1 items-center gap-2 rounded-full border border-line bg-mist px-3.5 focus-within:border-brand focus-within:bg-white">
              <Search className="size-4 shrink-0 text-faint" />
              <input name="q" placeholder="Search entrepreneurs, emails, cities…" className="h-full min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-faint" />
            </form>
            <div className="ml-auto flex items-center gap-1">
              <Link href="/" target="_blank" className="hidden h-10 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium text-muted hover:bg-mist hover:text-ink md:flex">
                View site <ExternalLink className="size-3.5" />
              </Link>
              <InboxLink count={counts.messages} />
              <div className="ml-1 hidden items-center gap-2 border-l border-line pl-3 sm:flex">
                <Avatar name={session.name || "Admin"} size={32} />
                <div className="hidden leading-tight md:block">
                  <p className="text-[13px] font-semibold">{session.name}</p>
                  <p className="text-[11px] text-muted">Administrator</p>
                </div>
              </div>
              <form action={logoutAction}>
                <button className="grid size-10 place-items-center rounded-full text-muted hover:bg-sale/10 hover:text-sale" aria-label="Sign out" title="Sign out">
                  <LogOut className="size-4" />
                </button>
              </form>
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1500px] flex-1 px-4 py-6 pb-safe sm:px-6">{children}</main>
      </div>
    </div>
  );
}
