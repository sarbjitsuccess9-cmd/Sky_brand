import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ExternalLink, LogOut } from "lucide-react";
import { env } from "@/lib/env";
import { STAFF_IDLE_SECONDS, requireRole, toStaffLogin } from "@/lib/session";
import { logoutAction } from "@/features/auth/actions";
import { sidebarCounts } from "@/features/admin/queries";
import { attentionCounts } from "@/features/admin/dashboard";
import { AdminMobileNav, AdminSidebar, type NavGroupData } from "@/features/admin/components/AdminNav";
import { CommandPaletteProvider, PaletteTrigger, type PaletteItem } from "@/features/admin/components/CommandPalette";
import { Breadcrumbs, NotificationBell, ReadOnlyBanner } from "@/features/admin/components/ShellBits";
import { ADMIN_MODULES, ADMIN_NAV, MODULE_GROUPS, routeModule } from "@/features/admin/modules";
import { getStaffAccess, hasPerm } from "@/features/admin/rbac";
import { Avatar } from "@/components/ui/Bits";
import { StaffHeartbeat } from "@/features/support/components/StaffConsole";
import { ShiftWatch } from "@/features/staffv2/components/ShiftWatch";
import { IdleGuard } from "@/features/admin/components/IdleGuard";
import { usesStarterPassword } from "@/features/admin/staff/defaultCredential";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · Sky Admin" }, robots: { index: false } };

// Staff-only shell. Every page below this layout requires an active staff session; the layout also enforces the module permission for the
// current path (src/features/admin/modules.ts → routeModule) so no page can be reached without "view" on its module.
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await requireRole("admin", "/admin");
  const access = await getStaffAccess();
  if (!access) toStaffLogin();
  const path = (await headers()).get("x-sky-path") ?? "/admin";
  if (access.status !== "active") redirect(`${env.adminLoginPath}?blocked=${access.status}`);
  if (access.gate && !access.gate.ok) redirect(`/admin/signed-out?why=${access.gate.reason}`); // STF: login hours, holidays, leave, network rules
  if (access.mustReset && !path.startsWith("/admin/account")) redirect("/admin/account?reset=1");
  if (access.gate?.ok && access.gate.twofa === "overdue" && !path.startsWith("/admin/account")) redirect("/admin/account?twofa=1");
  const mod = routeModule(path);
  // STF: people whose role has no dashboard (loan agents, documentation…) start on their own desk instead of a "forbidden" page
  // H: a role can have its own landing page (Admin → Roles → role → Landing page); used when the role has no dashboard
  if (path === "/admin" && access.landing && access.landing !== "/admin" && !hasPerm(access, "dashboard", "view") && hasPerm(access, routeModule(access.landing) ?? "desk", "view")) redirect(access.landing);
  if (path === "/admin" && !hasPerm(access, "dashboard", "view") && hasPerm(access, "desk", "view")) redirect("/admin/desk");
  if (mod && !hasPerm(access, mod, "view")) redirect(`/admin/forbidden?module=${encodeURIComponent(mod)}&need=view`);

  const can = (m: string, a: "view" | "edit" | "delete" | "export" = "view") => hasPerm(access, m, a);
  const visible = ADMIN_NAV.filter((n) => can(n.module, "view"));
  const groups: NavGroupData[] = MODULE_GROUPS.map((g) => ({
    title: g === "Overview" ? "" : g,
    items: visible
      .filter((n) => ADMIN_MODULES.find((m) => m.key === n.module)?.group === g)
      .sort((a, b) => ADMIN_MODULES.findIndex((m) => m.key === a.module) - ADMIN_MODULES.findIndex((m) => m.key === b.module))
      .map((n) => ({ href: n.href, label: n.label, icon: n.icon, badge: n.badge })),
  })).filter((g) => g.items.length);

  const [counts, attention] = await Promise.all([sidebarCounts(), attentionCounts()]);
  const badgeCounts = {
    docs: can("documents") ? counts.docs : 0, messages: can("messages") ? counts.messages : 0, leads: can("leads") ? counts.leads : 0,
    meetings: can("entrepreneurs") ? counts.meetings : 0, orders: can("orders") ? counts.orders : 0,
  };
  const bell = attention.filter((a) => can(a.module));

  const items: PaletteItem[] = visible.map((n) => ({ id: `nav:${n.href}`, label: n.label, hint: n.href.replace("/admin", "") || "/", href: n.href, icon: n.icon, group: "Go to", keywords: n.keywords }));
  const quick: (PaletteItem & { need?: [string, "view" | "edit"] })[] = [
    { id: "q:product", label: "Add a product", hint: "Quick action", href: "/admin/products", icon: "package", group: "Quick actions", keywords: "new create house", need: ["products", "edit"] },
    { id: "q:staff", label: "Add a staff member", hint: "Quick action", href: "/admin/staff?new=1", icon: "staff", group: "Quick actions", keywords: "invite new person team", need: ["staff", "edit"] },
    { id: "q:role", label: "Create a role", hint: "Quick action", href: "/admin/roles/new", icon: "roles", group: "Quick actions", keywords: "permissions new", need: ["staff", "edit"] },
    { id: "q:docs", label: "Review pending documents", hint: "Quick action", href: "/admin/documents?status=pending", icon: "filecheck", group: "Quick actions", need: ["documents", "view"] },
    { id: "q:orders", label: "Orders waiting to be confirmed", hint: "Quick action", href: "/admin/orders?status=0", icon: "cart", group: "Quick actions", need: ["orders", "view"] },
    { id: "q:leads", label: "New leads", hint: "Quick action", href: "/admin/leads?status=new", icon: "briefcase", group: "Quick actions", need: ["leads", "view"] },
    { id: "q:flags", label: "Switch a feature on or off", hint: "Quick action", href: "/admin/flags", icon: "flag", group: "Quick actions", keywords: "flag toggle maintenance", need: ["settings", "edit"] },
    { id: "q:audit", label: "See who changed what", hint: "Quick action", href: "/admin/audit", icon: "audit", group: "Quick actions", keywords: "history log", need: ["audit", "view"] },
    { id: "q:pw", label: "Change my password", hint: "Quick action", href: "/admin/account", icon: "roles", group: "Quick actions", keywords: "account profile" },
    { id: "q:site", label: "Open the live site", hint: "Quick action", href: "/", icon: "dashboard", group: "Quick actions", keywords: "storefront view site" },
  ];
  items.push(...quick.filter((q) => !q.need || can(q.need[0], q.need[1])).map(({ need: _n, ...q }) => q));
  const canSearchPeople = ["customers", "entrepreneurs", "sellers", "network", "staff", "orders", "users360"].some((m) => can(m));
  const readOnly = visible.filter((n) => !can(n.module, "edit") && !["dashboard", "audit"].includes(n.module)).map((n) => ({ prefix: n.href, label: n.label.toLowerCase() }));
  const me = { name: session.name || "Staff", role: access.roleName };
  const starterPassword = await usesStarterPassword(session.uid); // the published seed password is still in use

  return (
    <CommandPaletteProvider items={items} canSearchPeople={canSearchPeople}>
      <div className="flex min-h-dvh bg-mist">
        {can("support", "edit") && <StaffHeartbeat />}
        <AdminSidebar groups={groups} counts={badgeCounts} me={me} />
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 border-b border-line bg-white/85 pt-safe backdrop-blur-xl">
            <div className="flex h-16 items-center gap-2 px-4 sm:gap-3 sm:px-6">
              <AdminMobileNav groups={groups} counts={badgeCounts} me={me} />
              <PaletteTrigger />
              <div className="ml-auto flex items-center gap-1">
                <Link href="/" target="_blank" className="hidden h-10 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium text-muted hover:bg-mist hover:text-ink md:flex">
                  View site <ExternalLink className="size-3.5" />
                </Link>
                <NotificationBell items={bell.map((b) => ({ label: b.label, count: b.count, href: b.href }))} />
                <Link href="/admin/account" className="ml-1 hidden items-center gap-2 border-l border-line pl-3 sm:flex" aria-label="My account">
                  <Avatar name={session.name || "Admin"} size={32} />
                  <div className="hidden leading-tight md:block">
                    <p className="max-w-[140px] truncate text-[13px] font-semibold">{session.name}</p>
                    <p className="text-[11px] text-muted">{access.roleName}</p>
                  </div>
                </Link>
                <form action={logoutAction}>
                  <button className="grid size-10 place-items-center rounded-full text-muted hover:bg-sale/10 hover:text-sale" aria-label="Sign out" title="Sign out">
                    <LogOut className="size-4" />
                  </button>
                </form>
              </div>
            </div>
          </header>
          <main className="mx-auto w-full max-w-[1500px] flex-1 px-4 py-5 pb-safe sm:px-6">
            <IdleGuard idleSeconds={STAFF_IDLE_SECONDS} loginPath={env.adminLoginPath} />
            {starterPassword && (
              <div role="alert" className="mb-4 rounded-2xl border border-sale/40 bg-sale/10 px-4 py-3 text-[13.5px] text-sale">
                <strong>This account still uses the published starter password.</strong> Anyone who has read the setup notes can sign in as you. Choose a new password now in{" "}
                <Link href="/admin/account" className="font-semibold underline">My account</Link>, or ask an Owner to send you a set-password link.
              </div>
            )}
            <Breadcrumbs />
            <ShiftWatch gate={access.gate?.ok ? { restricted: access.gate.restricted, minutesLeft: access.gate.minutesLeft, twofa: access.gate.twofa, twofaDaysLeft: access.gate.twofaDaysLeft } : null} breakGlass={!!access.breakGlass} />
            <ReadOnlyBanner rules={readOnly} />
            {children}
          </main>
        </div>
      </div>
    </CommandPaletteProvider>
  );
}
