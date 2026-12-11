import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { Avatar, Badge } from "@/components/ui/Bits";
import { LinkTabs, Panel } from "@/features/admin/components/AdminUI";
import { can, requirePermission } from "@/features/admin/access";
import { csAudit, logChatView } from "@/features/users360/audit";
import { getProfile } from "@/features/users360/queries";
import { maskEmail as maskE, maskPhone as maskP, OWNER_COLUMN, parseRole, ROLE_DEFS, userHref } from "@/features/users360/roles";
import {
  auditPane, bizThreadMessages, chatsPane, documentsPane, enquiriesPane, findRelated, fundingPane, inventoryPane, learningPane, listNotes, notificationsPane, ordersPane,
  overviewStats, paymentsPane, planPane, sessionsPane, supportPane, walletPane,
} from "@/features/users360/tabs";
import { loadTimeline, TIMELINE_KINDS } from "@/features/users360/timeline";
import { TAB_KEYS, type Pane, type TabKey } from "@/features/users360/types";
import { SectionTable, StatStrip } from "@/features/users360/components/Cells";
import { FactsGrid, NotesPanel, RoleBadge, SearchBox, ThreadView } from "@/features/users360/components/Parts";
import { RevealButton } from "@/features/users360/components/RevealButton";
import { Timeline } from "@/features/users360/components/Timeline";
import { UserActions } from "@/features/users360/components/UserActions";
import { query } from "@/lib/db";
import { cn } from "@/lib/utils";

export const metadata = { title: "User 360" };

const LABEL: Record<TabKey, string> = {
  overview: "Overview", profile: "Profile & KYC", plan: "Plan & billing", orders: "Orders & returns", payments: "Payments", inventory: "Inventory & products", enquiries: "Enquiries & leads",
  chats: "Chats & messages", support: "Support", sessions: "Sessions & views", documents: "Documents", wallet: "Wallet & network", funding: "Funding & loans", learning: "Webinars & courses",
  notifications: "Notifications", audit: "Admin trail", timeline: "Timeline",
};

export default async function User360Page({ params, searchParams }: { params: Promise<{ role: string; id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const [{ role: roleParam, id: idParam }, sp] = await Promise.all([params, searchParams]);
  const role = parseRole(roleParam);
  const id = Number.parseInt(idParam, 10);
  if (!role || !Number.isFinite(id) || id < 1) notFound();
  await requirePermission("users360", "view");
  const def = ROLE_DEFS[role];
  if (!(await can(def.module, "view"))) notFound();
  const p = await getProfile(role, id);
  if (!p) notFound();

  // Tabs that make sense for this kind of account.
  const sells = Boolean(OWNER_COLUMN[role]);
  const tabs: TabKey[] = TAB_KEYS.filter((t) => {
    if (t === "inventory") return sells;
    if (t === "plan") return role === "entrepreneur" || role === "franchise" || role === "retailer" || role === "vendor";
    if (t === "wallet") return role === "network" || role === "vendor";
    if (t === "orders") return role !== "admin" && role !== "franchise";
    if (t === "enquiries") return role !== "admin" && role !== "franchise";
    if (t === "funding") return role !== "admin";
    if (t === "learning") return role !== "admin";
    if (t === "documents") return role !== "admin" && role !== "customer";
    return true;
  });
  const tab: TabKey = (TAB_KEYS as readonly string[]).includes(sp.tab ?? "") && tabs.includes(sp.tab as TabKey) ? (sp.tab as TabKey) : "overview";

  const [pEdit, pPlans, pFin, pMsg, pProd, pDel, pExp] = await Promise.all([
    can("users360", "edit").then(async (a) => a && (await can(def.module, "edit"))),
    can("plans", "edit"), can("finance", "edit"), can("messages", "edit"), can("products", "edit"),
    can("users360", "delete").then(async (a) => a && (await can(def.module, "delete"))),
    can("users360", "export").then(async (a) => a && (await can(def.module, "export"))),
  ]);

  let pane: Pane | null = null;
  let body: React.ReactNode = null;
  const base = userHref(role, id);
  const sep = (t: string) => `${base}${base.includes("?") ? "&" : "?"}${t}`;
  switch (tab) {
    case "overview": {
      const [stats, notes, tl] = await Promise.all([overviewStats(role, id), listNotes(role, id), loadTimeline(role, id, { limit: 14 })]);
      const attention: string[] = [];
      if (!p.active) attention.push(p.userState?.suspended_at ? `Suspended: ${p.userState.suspend_reason ?? "no reason recorded"}` : "Account is not active");
      if (p.userState?.merged_into_role) attention.push(`Recorded as a duplicate of ${p.userState.merged_into_role} #${p.userState.merged_into_id}`);
      if (p.planEnds && new Date(p.planEnds).getTime() < Date.now()) attention.push(`Plan ended on ${p.planEnds}`);
      body = (
        <>
          <StatStrip stats={stats} />
          {attention.length > 0 && (
            <div className="mb-4 rounded-2xl border border-warn/30 bg-warn/5 p-3.5 text-[13px] text-warn">
              <p className="mb-1 font-semibold">Needs a look</p>
              <ul className="list-inside list-disc">{attention.map((a) => <li key={a}>{a}</li>)}</ul>
            </div>
          )}
          <NotesPanel role={role} id={id} notes={notes} canEdit={pEdit} />
          <Panel title="Latest activity" action={<Link href={sep("tab=timeline")} className="text-[12px] font-semibold text-brand hover:underline">Full timeline</Link>}>
            <Timeline items={tl} empty="No activity recorded yet." />
          </Panel>
        </>
      );
      break;
    }
    case "profile":
      body = <FactsGrid role={role} id={id} groups={p.groups} />;
      break;
    case "plan": pane = await planPane(role, id, { plan: p.plan, planEnds: p.planEnds, planSub: p.planSub }); break;
    case "orders": pane = await ordersPane(role, id); break;
    case "payments": pane = await paymentsPane(role, id); break;
    case "inventory": pane = await inventoryPane(role, id); break;
    case "enquiries": pane = await enquiriesPane(role, id, p.email); break;
    case "chats": {
      pane = await chatsPane(role, id);
      const tid = Number.parseInt(sp.thread ?? "", 10);
      if (Number.isFinite(tid)) {
        const t = await bizThreadMessages(role, id, tid);
        if (t.thread) {
          await logChatView(role, id, tid);
          body = <ThreadView role={role} id={id} thread={t.thread} messages={t.messages} />;
        }
      } else if (pane.sections[0]?.rows.length) {
        await csAudit({ action: "view_chat", role, id, field: "list", reason: "Opened the conversations list" }).catch(() => undefined);
      }
      break;
    }
    case "support": pane = await supportPane(role, id); break;
    case "sessions": pane = await sessionsPane(role, id, Number.parseInt(sp.session ?? "", 10) || undefined); break;
    case "documents": pane = await documentsPane(role, id); break;
    case "wallet": pane = await walletPane(role, id); break;
    case "funding": pane = await fundingPane(role, id); break;
    case "learning": pane = await learningPane(role, id); break;
    case "notifications": pane = await notificationsPane(role, id); break;
    case "audit": pane = await auditPane(role, id); break;
    case "timeline": {
      const kinds = (sp.kinds ?? "").split(",").filter((k) => TIMELINE_KINDS.some((x) => x.key === k));
      const days = [7, 30, 90, 365].includes(Number(sp.days)) ? Number(sp.days) : 0;
      const items = await loadTimeline(role, id, { kinds, days: days || undefined, limit: 200 });
      const link = (k: string[], d: number) => `${base}${base.includes("?") ? "&" : "?"}tab=timeline${k.length ? `&kinds=${k.join(",")}` : ""}${d ? `&days=${d}` : ""}`;
      body = (
        <Panel title="Everything, newest first">
          <div className="mb-4 flex flex-wrap items-center gap-1.5">
            <Link href={link([], days)} className={cn("rounded-full px-3 py-1 text-[12px] font-semibold", kinds.length === 0 ? "bg-ink text-white" : "bg-white text-muted ring-1 ring-line hover:text-ink")}>All</Link>
            {TIMELINE_KINDS.map((k) => {
              const on = kinds.includes(k.key);
              const next = on ? kinds.filter((x) => x !== k.key) : [...kinds, k.key];
              return <Link key={k.key} href={link(next, days)} className={cn("rounded-full px-3 py-1 text-[12px] font-semibold", on ? "bg-brand text-white" : "bg-white text-muted ring-1 ring-line hover:text-ink")}>{k.label}</Link>;
            })}
          </div>
          <div className="mb-4 flex flex-wrap items-center gap-1.5 text-[12px] text-muted">
            Range:
            {[[0, "All time"], [7, "7 days"], [30, "30 days"], [90, "90 days"], [365, "1 year"]].map(([d, l]) => (
              <Link key={String(d)} href={link(kinds, Number(d))} className={cn("rounded-full px-2.5 py-0.5 font-semibold", days === d ? "bg-ink text-white" : "bg-mist hover:text-ink")}>{l}</Link>
            ))}
          </div>
          <Timeline items={items} empty="Nothing matches these filters." />
        </Panel>
      );
      break;
    }
  }

  const related = pEdit ? await findRelated(role, id, p.email, p.mobile).catch(() => []) : [];
  const prods = pEdit && pProd && sells ? await query<{ id: number; name: string; stock: string | null }>(`SELECT id, name, stock FROM product_list WHERE ${OWNER_COLUMN[role]} = ? AND delete_flag = 0 AND stock REGEXP '^[0-9]+$' ORDER BY id DESC LIMIT 100`, [id]).catch(() => []) : [];
  const anonymised = Boolean(p.userState?.anonymised_at);
  const suspended = !p.active && !anonymised && role !== "admin";
  const status = anonymised ? { l: "Anonymised", t: "muted" as const } : p.active ? { l: "Active", t: "ok" as const } : { l: suspended ? "Suspended / inactive" : "Inactive", t: "sale" as const };
  const trial = /^TRIAL/.test(p.planSub ?? "");

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <Link href="/admin/users" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-ink"><ArrowLeft className="size-4" /> Find another person</Link>
        <div className="w-full sm:w-[420px]"><SearchBox compact placeholder="Jump to another user…" /></div>
      </div>

      <div className="relative mb-4 overflow-hidden rounded-3xl bg-night p-5 text-white sm:p-6">
        <div className="absolute inset-0 bg-gradient-to-r from-night via-night/90 to-brand/20" />
        <div className="relative flex flex-wrap items-center gap-4">
          <Avatar name={anonymised ? "Deleted user" : p.name} src={anonymised ? null : p.avatar} size={64} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <RoleBadge role={role} />
              <Badge tone={status.t === "muted" ? "glass" : status.t}>{status.l}</Badge>
              {p.plan && <Badge tone="glass" className="capitalize">{p.plan}{trial ? " · trial" : ""}</Badge>}
              {p.verified && <Badge tone="glass">Verified</Badge>}
            </div>
            <h1 className="mt-1.5 font-display text-2xl font-bold tracking-tight sm:text-3xl">{p.name}</h1>
            <p className="mt-0.5 text-[13px] text-white/70">
              {p.business ? `${p.business} · ` : ""}#{p.id}{p.code ? ` · ${p.code}` : ""}{p.city ? ` · ${[p.city, p.state].filter(Boolean).join(", ")}` : ""}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[13px] text-white/80 [&_button]:border-white/25 [&_button]:bg-white/10 [&_button]:text-white [&_code]:bg-white/15 [&_code]:text-white [&_.font-mono]:text-white/90">
              {p.email && <RevealButton role={role} id={id} rkey="email" masked={maskE(p.email)} label="Reveal e-mail" />}
              {p.mobile && role !== "admin" && <RevealButton role={role} id={id} rkey="phone" masked={maskP(p.mobile)} label="Reveal mobile" />}
            </div>
            <p className="mt-2 text-[12px] text-white/60">
              Joined {p.created?.slice(0, 10) ?? "—"}{p.lastLogin ? ` · last sign-in ${p.lastLogin.slice(0, 16)}` : ""}{p.googleLinked ? " · Google linked" : ""}
              {p.planEnds ? ` · plan ends ${p.planEnds}` : ""}
            </p>
          </div>
          {role === "entrepreneur" && <Link href={`/admin/entrepreneurs/${id}`} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white/10 px-3.5 text-[12px] font-semibold text-white ring-1 ring-white/20 hover:bg-white/20">Classic page <ExternalLink className="size-3.5" /></Link>}
        </div>
      </div>

      <LinkTabs active={tab} items={tabs.map((t) => ({ key: t, label: LABEL[t], href: userHref(role, id, t) }))} />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
          {pane && (
            <>
              {pane.notice && <p className="mb-3 rounded-xl bg-mist px-3 py-2 text-[13px] text-muted">{pane.notice}</p>}
              <StatStrip stats={pane.stats} />
              {body}
              {pane.sections.map((s) => <SectionTable key={s.title} section={s} role={role} id={id} />)}
            </>
          )}
          {!pane && body}
        </div>
        <aside className="min-w-0 xl:sticky xl:top-20 xl:self-start">
          <UserActions
            role={role} id={id} suspended={suspended} anonymised={anonymised} plan={p.plan} planEnd={p.planEnds} canSuspend={Boolean(def.suspend)}
            perms={{ edit: pEdit, plans: pPlans, finance: pFin, messages: pMsg, products: pProd, del: pDel, exportData: pExp }}
            products={prods} related={related}
          />
        </aside>
      </div>
    </div>
  );
}

