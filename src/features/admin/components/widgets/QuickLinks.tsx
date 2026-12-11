import Link from "next/link";
import { can } from "../../access";
import { QUICK_LINKS } from "./Classic";

export async function QuickLinks() {
  const perms = await Promise.all(QUICK_LINKS.map((l) => can(l.module, "view")));
  const links = QUICK_LINKS.filter((_, i) => perms[i]);
  if (!links.length) return null;
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {links.map(({ href, label, icon: Icon, note }) => (
        <Link key={href} href={href} className="group flex items-center gap-3 rounded-2xl border border-line bg-white p-3.5 transition hover:border-ink/15 hover:shadow-card">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-mist text-ink transition group-hover:bg-ink group-hover:text-white"><Icon className="size-4" /></span>
          <span className="min-w-0">
            <span className="block truncate text-[13px] font-semibold">{label}</span>
            <span className="block truncate text-[12px] text-muted">{note}</span>
          </span>
        </Link>
      ))}
    </div>
  );
}
