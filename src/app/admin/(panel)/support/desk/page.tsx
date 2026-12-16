import Link from "next/link";
import { Headset, StickyNote } from "lucide-react";
import { Avatar, Badge } from "@/components/ui/Bits";
import { Panel, StatCard } from "@/features/admin/components/AdminUI";
import { can, requirePermission } from "@/features/admin/access";
import { miniProfile, searchUsers, type Candidate } from "@/features/users360/queries";
import { maskEmail, maskPhone, parseRole, ROLE_DEFS, userHref } from "@/features/users360/roles";
import { deskCard } from "@/features/users360/desk/queries";
import { CellView } from "@/features/users360/components/Cells";
import { RoleBadge, SearchBox } from "@/features/users360/components/Parts";
import { CannedReplies, DeskKeys, QuickRequest } from "@/features/users360/components/DeskTools";
import { RevealButton } from "@/features/users360/components/RevealButton";

export const metadata = { title: "Support desk" };

export default async function SupportDeskPage({ searchParams }: { searchParams: Promise<{ q?: string; pick?: string }> }) {
  await requirePermission("support", "view");
  await requirePermission("users360", "view");
  const { q = "", pick = "" } = await searchParams;
  const canEdit = await can("support", "edit");

  let found: Candidate[] = [];
  let picked: Candidate | null = null;
  if (pick) {
    const [r, i] = pick.split(":");
    const role = parseRole(r ?? "");
    const id = Number.parseInt(i ?? "", 10);
    if (role && Number.isFinite(id) && (await can(ROLE_DEFS[role].module, "view"))) picked = await miniProfile(role, id);
  }
  if (!picked && q.trim()) {
    const roles = (await Promise.all((Object.keys(ROLE_DEFS) as (keyof typeof ROLE_DEFS)[]).map(async (r) => ((await can(ROLE_DEFS[r].module, "view")) ? r : null)))).filter(Boolean) as (keyof typeof ROLE_DEFS)[];
    found = await searchUsers(q, { roles, limit: 6 });
    if (found.length === 1) picked = found[0]!;
  }
  const card = picked ? await deskCard(picked) : null;

  return (
    <div>
      <DeskKeys />
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow mb-1 text-brand">Support</p>
          <h1 className="font-display text-2xl font-bold tracking-[-0.02em] text-ink sm:text-[28px]">Support desk</h1>
          <p className="mt-0.5 text-sm text-muted">Type who is calling — ID, e-mail, mobile or order code. Press <kbd className="rounded bg-mist px-1.5 text-[11px] font-semibold">/</kbd> to jump here, <kbd className="rounded bg-mist px-1.5 text-[11px] font-semibold">Alt</kbd>+<kbd className="rounded bg-mist px-1.5 text-[11px] font-semibold">1–9</kbd> copies a reply.</p>
        </div>
        <div className="flex flex-wrap gap-2"><Link href="/admin/support/guide" className="inline-flex h-9 items-center gap-1.5 rounded-full bg-ink px-4 text-[13px] font-semibold text-white">Guided scripts</Link><Link href="/admin/support" className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-white px-4 text-[13px] font-semibold hover:border-ink"><Headset className="size-4" /> Live chats & call-backs</Link></div>
      </div>
      <div className="mb-4 max-w-3xl"><SearchBox q={q} action="/admin/support/desk" autoFocus placeholder="Who is calling? ID, e-mail, mobile, name or order code" /></div>

      {!picked && q.trim() && (found.length === 0 ? (
        <p className="rounded-2xl border border-line bg-white p-6 text-[13.5px] text-muted">Nobody found for “{q}”. Try the mobile number without +91, or the order code.</p>
      ) : (
        <div className="max-w-3xl">
          <p className="mb-2 text-[12.5px] text-muted">Several people match — pick one.</p>
          <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
            {found.map((c) => (
              <li key={`${c.role}${c.id}`}>
                <Link href={`/admin/support/desk?q=${encodeURIComponent(q)}&pick=${c.role}:${c.id}`} className="flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-mist/50">
                  <span className="min-w-0 flex-1 truncate text-[14px] font-semibold">{c.name}</span>
                  <RoleBadge role={c.role} />
                  <span className="text-[12px] text-muted">#{c.id} · {maskEmail(c.email)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {!q.trim() && !picked && <p className="max-w-3xl rounded-2xl border border-dashed border-line bg-white p-6 text-[13.5px] text-muted">No one selected yet. The customer card, their last orders, open tickets and canned replies appear here.</p>}

      {picked && card && (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="min-w-0 space-y-4">
            <Panel>
              <div className="flex flex-wrap items-center gap-4">
                <Avatar name={picked.name} size={56} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><RoleBadge role={picked.role} /><Badge tone={picked.active ? "ok" : "sale"}>{picked.active ? "Active" : "Not active"}</Badge></div>
                  <h2 className="mt-1 font-display text-xl font-bold tracking-tight">{picked.name}</h2>
                  <p className="text-[12.5px] text-muted">#{picked.id}{picked.code ? ` · ${picked.code}` : ""}{picked.business ? ` · ${picked.business}` : ""} · joined {picked.created?.slice(0, 10) ?? "—"}</p>
                  <div className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1.5 text-[13px]">
                    {picked.email && <RevealButton role={picked.role} id={picked.id} rkey="email" masked={maskEmail(picked.email)} label="Reveal e-mail" />}
                    {picked.mobile && picked.role !== "admin" && <RevealButton role={picked.role} id={picked.id} rkey="phone" masked={maskPhone(picked.mobile)} label="Reveal mobile" />}
                  </div>
                </div>
                <Link href={userHref(picked.role, picked.id)} className="inline-flex h-9 items-center rounded-full bg-ink px-4 text-[13px] font-semibold text-white hover:bg-night-3">Open full 360</Link>
              </div>
            </Panel>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {card.stats.slice(0, 4).map((s) => <StatCard key={s.label} label={s.label} value={s.value} hint={s.hint} tone={s.tone === "muted" ? "brand" : s.tone} />)}
            </div>
            <Panel title="Open tickets" bodyClass="p-0">
              {card.open.length === 0 ? <p className="p-4 text-[13px] text-muted">Nothing open for this person.</p> : (
                <ul className="divide-y divide-line">
                  {card.open.map((o) => (
                    <li key={`${o.kind}${o.id}`}><Link href={o.href} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[13px] hover:bg-mist/50"><span className="min-w-0 truncate"><b>{o.kind}</b> · {o.title}</span><span className="shrink-0 text-[12px] text-muted">{o.status} · {o.at.slice(5, 16)}</span></Link></li>
                  ))}
                </ul>
              )}
            </Panel>
            <Panel title="Last orders" bodyClass="p-0">
              {card.orders.length === 0 ? <p className="p-4 text-[13px] text-muted">No orders.</p> : (
                <ul className="divide-y divide-line">
                  {card.orders.map((o, i) => (
                    <li key={i} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2.5 text-[13px]">
                      <span className="font-semibold"><CellView cell={o.code} role={picked!.role} id={picked!.id} /></span>
                      <span className="text-muted">{String(o.at ?? "")}</span><span className="tabular-nums">{String(o.total ?? "")}</span><CellView cell={o.status} role={picked!.role} id={picked!.id} />
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
            {card.notes.length > 0 && (
              <Panel title="Staff notes">
                <ul className="space-y-2">{card.notes.map((n, i) => <li key={i} className="flex gap-2 text-[13px]"><StickyNote className="mt-0.5 size-4 shrink-0 text-gold" /><span><span className="whitespace-pre-wrap">{n.body}</span> <span className="text-[11.5px] text-muted">— {n.staff}</span></span></li>)}</ul>
              </Panel>
            )}
          </div>
          <aside className="min-w-0 space-y-4">
            {canEdit && <Panel title="File something for them"><QuickRequest role={picked.role} id={picked.id} /></Panel>}
            <Panel title="Canned replies"><CannedReplies replies={card.canned} name={picked.name} /></Panel>
          </aside>
        </div>
      )}
    </div>
  );
}
