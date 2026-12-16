import Link from "next/link";
import { Download, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/Bits";
import { ActionForm, SubmitButton } from "@/features/admin/components/ActionForm";
import { Pager, Panel, StatCard, Table, filterInput, td, th } from "@/features/admin/components/AdminUI";
import { channelStatus } from "../channels";
import { parseSegment, type Broadcast } from "../broadcast";
import { getNotificationSettings, type TopicRow } from "../prefs";
import { CHANNEL_LABEL, CHANNELS, TOPICS, type Channel } from "../types";
import { TOPIC_META } from "../components/topicMeta";
import { cancelBroadcastAction, continueBroadcastAction, resetTemplateAction, retryDeliveryAction, runSweepAction, saveSettingsAction, saveTemplateAction } from "./actions";
import { LOG_PAGE, listLog, logStats, templatesForAdmin, type LogFilter } from "./queries";
import { env } from "@/lib/env";

const when = (s: string | null) => (s ? s.slice(0, 16).replace("T", " ") : "—");
const BC_TONE = { draft: "muted", scheduled: "brand", sending: "warn", sent: "ok", cancelled: "muted", failed: "sale" } as const;
const LOG_TONE = { sent: "ok", queued: "warn", failed: "sale", skipped: "muted", suppressed: "muted" } as const;

/* ── Broadcast history ────────────────────────────────────────────────────────────────── */
export function BroadcastHistory({ rows }: { rows: Broadcast[] }) {
  return (
    <Panel title="Recent broadcasts" className="mt-6" bodyClass="p-0">
      {rows.length === 0 ? (
        <p className="px-4 py-10 text-center text-[13px] text-muted">Nothing sent yet. Write your first announcement above.</p>
      ) : (
        <Table head={<>{["Message", "Who", "Status", "Reached", "When", ""].map((h) => <th key={h} className={th}>{h}</th>)}</>} className="rounded-none border-0">
          {rows.map((b) => {
            const seg = parseSegment(b);
            return (
              <tr key={b.id}>
                <td className={td}><span className="block max-w-[260px] truncate font-semibold">{b.title}</span><span className="block max-w-[260px] truncate text-[12px] text-muted">{b.body || "—"}</span></td>
                <td className={`${td} text-[12.5px]`}>{seg.roles.join(", ")}{seg.plans?.length ? ` · ${seg.plans.join("/")}` : ""}{seg.states?.length ? ` · ${seg.states.length} state${seg.states.length > 1 ? "s" : ""}` : ""}</td>
                <td className={td}><Badge tone={BC_TONE[b.status]}>{b.status}</Badge></td>
                <td className={`${td} whitespace-nowrap text-[12.5px] tabular-nums`}>{b.sent_count}/{b.audience_count}<span className="block text-muted">{b.push_count} push · {b.email_count} e-mail{b.failed_count ? ` · ${b.failed_count} failed` : ""}</span></td>
                <td className={`${td} whitespace-nowrap text-[12.5px]`}>{b.status === "scheduled" ? `at ${when(b.scheduled_at)}` : when(b.finished_at ?? b.started_at ?? b.created_at)}</td>
                <td className={`${td} whitespace-nowrap text-right`}>
                  <div className="flex items-center justify-end gap-1">
                    {b.status === "sending" && (
                      <ActionForm action={continueBroadcastAction}><input type="hidden" name="id" value={b.id} /><SubmitButton size="sm" variant="dark">Send next batch</SubmitButton></ActionForm>
                    )}
                    {["draft", "scheduled", "sending"].includes(b.status) && (
                      <ActionForm action={cancelBroadcastAction}><input type="hidden" name="id" value={b.id} /><SubmitButton size="sm" variant="ghost">Cancel</SubmitButton></ActionForm>
                    )}
                    <Link href={`/admin/notifications?view=broadcast&from=${b.id}`} className="inline-flex h-8 items-center rounded-full px-3 text-[12px] font-semibold text-brand hover:bg-brand-50">{b.status === "draft" ? "Edit" : "Reuse"}</Link>
                    <Link href={`/admin/notifications?view=log&broadcast=${b.id}`} className="inline-flex h-8 items-center rounded-full px-3 text-[12px] font-semibold text-muted hover:bg-mist">Log</Link>
                  </div>
                </td>
              </tr>
            );
          })}
        </Table>
      )}
    </Panel>
  );
}

/* ── Templates ────────────────────────────────────────────────────────────────────────── */
export async function TemplatesTab() {
  const tpls = await templatesForAdmin();
  const byTopic = new Map<string, typeof tpls>();
  for (const t of tpls) (byTopic.get(t.topic) ?? byTopic.set(t.topic, []).get(t.topic)!).push(t);
  const area = "w-full rounded-xl border border-line bg-white px-3 py-2 text-[13px] outline-none focus:border-brand focus:ring-4 focus:ring-brand/10";
  return (
    <div className="space-y-6" data-testid="templates-tab">
      <p className="max-w-3xl text-[13px] text-muted">Every automatic message the platform sends starts from the wording below. Edit it, add another language (the member&apos;s language is used when they chose one), or switch a message off completely. Use <code className="rounded bg-mist px-1">{"{{variables}}"}</code> where shown.</p>
      {[...byTopic].map(([topic, list]) => (
        <Panel key={topic} title={TOPIC_META[topic]?.label ?? topic} bodyClass="p-0">
          <ul className="divide-y divide-line">
            {list.map((t) => (
              <li key={t.key}>
                <details className="group">
                  <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 hover:bg-mist/50">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] font-semibold">{t.rows.find((r) => r.lang === "en")?.title ?? t.title}</span>
                      <span className="block truncate text-[12px] text-muted"><code>{t.key}</code> · {t.description}</span>
                    </span>
                    {t.rows.length ? <Badge tone={t.rows.some((r) => !r.is_enabled) ? "warn" : "brand"}>{t.rows.some((r) => !r.is_enabled) ? "partly off" : `customised · ${t.rows.map((r) => r.lang).join(", ")}`}</Badge> : <Badge tone="muted">built-in</Badge>}
                  </summary>
                  <div className="space-y-4 border-t border-line bg-mist/40 p-4">
                    <p className="text-[12px] text-muted">Variables: {t.vars.map((v) => <code key={v} className="mr-1 rounded bg-white px-1">{`{{${v}}}`}</code>)}</p>
                    {[...(t.rows.length ? t.rows : [{ lang: "en", title: t.title, body: t.body, link: t.link, email_subject: null, is_enabled: 1 }]), { lang: "", title: t.rows.find((r) => r.lang === "en")?.title ?? t.title, body: t.rows.find((r) => r.lang === "en")?.body ?? t.body, link: t.link, email_subject: null, is_enabled: 1 }].map((r, i) => (
                      <ActionForm key={`${r.lang}-${i}`} action={saveTemplateAction} className="grid gap-2 rounded-xl border border-line bg-white p-3 sm:grid-cols-2">
                        <input type="hidden" name="tpl_key" value={t.key} />
                        <div className="flex items-center gap-2 sm:col-span-2">
                          <label className="text-[12px] font-semibold">Language
                            <input name="lang" defaultValue={r.lang} placeholder="hi" required className={`${filterInput} ml-2 w-20`} aria-label="Language code" />
                          </label>
                          {r.lang === "" && <span className="text-[12px] text-muted">← add a translation (e.g. hi, ta, mr)</span>}
                          <label className="ml-auto flex items-center gap-1.5 text-[12.5px] font-medium"><input type="checkbox" name="is_enabled" defaultChecked={!!r.is_enabled} /> Send this message</label>
                        </div>
                        <label className="text-[12px] font-semibold">Title<input name="title" defaultValue={r.title} required maxLength={160} className={`${area} mt-1 h-10`} /></label>
                        <label className="text-[12px] font-semibold">Opens (in-app link)<input name="link" defaultValue={r.link} className={`${area} mt-1 h-10`} /></label>
                        <label className="text-[12px] font-semibold sm:col-span-2">Message<textarea name="body" defaultValue={r.body} rows={2} maxLength={500} className={`${area} mt-1`} /></label>
                        <label className="text-[12px] font-semibold sm:col-span-2">E-mail subject <span className="font-normal text-faint">(optional — defaults to the title)</span><input name="email_subject" defaultValue={r.email_subject ?? ""} maxLength={200} className={`${area} mt-1 h-10`} /></label>
                        <div className="flex items-center gap-2 sm:col-span-2">
                          <SubmitButton size="sm">Save {r.lang || "translation"}</SubmitButton>
                        </div>
                      </ActionForm>
                    ))}
                    {t.rows.map((r) => (
                      <ActionForm key={`reset-${r.lang}`} action={resetTemplateAction} className="inline-block">
                        <input type="hidden" name="tpl_key" value={t.key} />
                        <input type="hidden" name="lang" value={r.lang} />
                        <SubmitButton size="xs" variant="ghost">Reset {r.lang} to built-in</SubmitButton>
                      </ActionForm>
                    ))}
                  </div>
                </details>
              </li>
            ))}
          </ul>
        </Panel>
      ))}
    </div>
  );
}

/* ── Delivery log ─────────────────────────────────────────────────────────────────────── */
export async function LogTab({ f }: { f: LogFilter }) {
  const [{ rows, total }, stats] = await Promise.all([listLog(f), logStats()]);
  const params = { view: "log", status: f.status, channel: f.channel, topic: f.topic, q: f.q, broadcast: f.broadcast ? String(f.broadcast) : undefined };
  const exportQs = new URLSearchParams(Object.entries(params).filter(([k, v]) => v && k !== "view") as [string, string][]).toString();
  return (
    <div data-testid="log-tab">
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard label="Notifications (24 h)" value={stats.stored24h} hint={`${stats.unreadTotal.toLocaleString("en-IN")} unread overall`} />
        <StatCard label="Pushes sent (24 h)" value={stats.pushSent} tone="ok" hint={`${stats.pushSkipped} skipped · ${stats.pushFailed} failed`} />
        <StatCard label="E-mails sent (24 h)" value={stats.emailSent} tone="ok" hint={`${stats.emailSkipped} skipped · ${stats.emailFailed} failed`} />
        <StatCard label="Failures (24 h)" value={stats.failed} tone={stats.failed ? "sale" : "ok"} />
        <StatCard label="Waiting (quiet hours / digest)" value={stats.queued} tone="warn" />
      </div>
      <form className="mb-3 flex flex-wrap items-center gap-2">
        <input type="hidden" name="view" value="log" />
        <select name="status" defaultValue={f.status ?? ""} className={filterInput} aria-label="Status"><option value="">Any status</option>{["failed", "sent", "queued", "skipped", "suppressed"].map((s) => <option key={s} value={s}>{s}</option>)}</select>
        <select name="channel" defaultValue={f.channel ?? ""} className={filterInput} aria-label="Channel"><option value="">Any channel</option>{["inbox", "push", "email", "whatsapp", "sms"].map((s) => <option key={s} value={s}>{s}</option>)}</select>
        <select name="topic" defaultValue={f.topic ?? ""} className={filterInput} aria-label="Topic"><option value="">Any topic</option>{TOPICS.map((s) => <option key={s} value={s}>{s}</option>)}</select>
        <input name="q" defaultValue={f.q ?? ""} placeholder="Search title, reason, or customer#12…" className={`${filterInput} w-full max-w-xs`} />
        {f.broadcast ? <input type="hidden" name="broadcast" value={f.broadcast} /> : null}
        <button className="h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-white">Filter</button>
        <a href={`/admin/notifications/export?${exportQs}`} className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-white px-3.5 text-[13px] font-semibold hover:border-ink"><Download className="size-4" /> Export CSV</a>
      </form>
      <Table head={<>{["When", "Who", "Channel", "Topic", "Message", "Status", ""].map((h) => <th key={h} className={th}>{h}</th>)}</>}>
        {rows.map((r) => (
          <tr key={r.id}>
            <td className={`${td} whitespace-nowrap text-[12.5px]`}>{when(r.created_at)}</td>
            <td className={`${td} whitespace-nowrap text-[12.5px]`}>{r.name ?? "—"}<span className="block text-faint">{r.user_role}#{r.user_id}</span></td>
            <td className={`${td} text-[12.5px]`}>{r.channel}</td>
            <td className={`${td} text-[12.5px]`}>{r.topic}</td>
            <td className={td}><span className="block max-w-[260px] truncate text-[13px]">{r.title ?? "—"}</span>{r.reason && <span className="block max-w-[260px] truncate text-[12px] text-muted">{r.reason}</span>}</td>
            <td className={td}><Badge tone={LOG_TONE[r.status as keyof typeof LOG_TONE] ?? "muted"}>{r.status}</Badge></td>
            <td className={`${td} text-right`}>
              {r.status === "failed" && r.notification_id ? (
                <ActionForm action={retryDeliveryAction}><input type="hidden" name="id" value={r.id} /><SubmitButton size="xs" variant="outline"><RefreshCw className="size-3" /> Retry</SubmitButton></ActionForm>
              ) : null}
            </td>
          </tr>
        ))}
        {rows.length === 0 && <tr><td colSpan={7} className="px-4 py-12 text-center text-[13px] text-muted">No delivery attempts match. Inbox rows are not logged — only push, e-mail, WhatsApp, SMS and anything held back or switched off.</td></tr>}
      </Table>
      <Pager page={f.page ?? 1} total={total} pageSize={LOG_PAGE} basePath="/admin/notifications" params={params} />
    </div>
  );
}

/* ── Defaults & kill switches ─────────────────────────────────────────────────────────── */
export async function SettingsTab({ topics }: { topics: TopicRow[] }) {
  const s = await getNotificationSettings(true);
  const status = Object.fromEntries(channelStatus().map((c) => [c.channel, c.configured])) as Record<Channel, boolean>;
  const flag = (v: string | undefined, d = "1") => (v ?? d) !== "0";
  const providerNote: Record<Channel, string> = {
    push: status.push ? "Firebase connected" : "Firebase not configured — pushes are logged to the server console",
    email: status.email ? "E-mail (SMTP) connected" : "SMTP settings not set — e-mails are skipped",
    whatsapp: "No provider connected (adapter ready)",
    sms: "No provider connected (adapter ready)",
  };
  const box = "size-4 rounded border-line accent-[var(--color-brand)]";
  return (
    <ActionForm action={saveSettingsAction} className="space-y-6">
      <Panel title="Channel switches">
        <label className="mb-4 flex items-center gap-3 rounded-xl bg-sale/5 p-3 text-[13.5px] font-semibold">
          <input type="checkbox" name="master_enabled" defaultChecked={flag(s.master_enabled)} className={box} /> Notifications are on (turn this off to stop <u>everything</u> platform-wide)
        </label>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {CHANNELS.map((c) => (
            <label key={c} className="flex items-start gap-3 rounded-xl border border-line p-3 text-[13px]">
              <input type="checkbox" name={`channel_${c}`} defaultChecked={flag(s[`channel_${c}`], c === "whatsapp" || c === "sms" ? "0" : "1")} className={`${box} mt-0.5`} />
              <span><span className="block font-semibold">{CHANNEL_LABEL[c]}</span><span className={`block text-[12px] ${status[c] ? "text-ok" : "text-muted"}`}>{providerNote[c]}</span></span>
            </label>
          ))}
        </div>
        <p className="mt-3 text-[12px] text-muted">The in-app inbox is always on. Nothing is sent from the app until a provider is connected — e-mail needs <code>EMAILJS_*</code>, push needs <code>FCM_SERVICE_ACCOUNT_*</code> (see docs/modules/notifications.md). Cron endpoint: <code>POST {env.appUrl}/api/notifications/sweep</code>.</p>
      </Panel>

      <Panel title="Topics — defaults and kill switches" bodyClass="p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-[13px]">
            <thead className="border-b border-line bg-mist/60"><tr>
              <th className={th}>Topic</th><th className={`${th} text-center`}>Sending</th>
              {CHANNELS.map((c) => <th key={c} className={`${th} text-center`}>{c === "push" ? "Push" : c === "email" ? "E-mail" : c === "whatsapp" ? "WhatsApp" : "SMS"} default</th>)}
            </tr></thead>
            <tbody className="divide-y divide-line">
              {topics.map((t) => (
                <tr key={t.topic}>
                  <td className={td}><span className="block font-semibold">{t.label}</span><span className="block text-[12px] text-muted">{t.description}</span></td>
                  <td className={`${td} text-center`}>{t.locked ? <Badge tone="muted">always on</Badge> : <input type="checkbox" name={`on_${t.topic}`} defaultChecked={!!t.is_enabled} className={box} aria-label={`${t.label} sending`} />}</td>
                  <td className={`${td} text-center`}><input type="checkbox" name={`push_${t.topic}`} defaultChecked={!!t.def_push} className={box} aria-label={`${t.label} push default`} /></td>
                  <td className={`${td} text-center`}><input type="checkbox" name={`email_${t.topic}`} defaultChecked={!!t.def_email} className={box} aria-label={`${t.label} e-mail default`} /></td>
                  <td className={`${td} text-center`}><input type="checkbox" name={`whatsapp_${t.topic}`} defaultChecked={!!t.def_whatsapp} className={box} aria-label={`${t.label} WhatsApp default`} /></td>
                  <td className={`${td} text-center`}><input type="checkbox" name={`sms_${t.topic}`} defaultChecked={!!t.def_sms} className={box} aria-label={`${t.label} SMS default`} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-line px-4 py-3 text-[12px] text-muted">A switched-off topic sends nothing at all (not even to the inbox). Defaults apply to members who never changed their own settings.</p>
      </Panel>

      <Panel title="Timing & housekeeping">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-[13px] font-medium">Default quiet hours start<input type="time" name="quiet_default_start" defaultValue={s.quiet_default_start ?? ""} className={`${filterInput} mt-1 w-full`} /></label>
          <label className="text-[13px] font-medium">…until (India time)<input type="time" name="quiet_default_end" defaultValue={s.quiet_default_end ?? ""} className={`${filterInput} mt-1 w-full`} /></label>
          <label className="text-[13px] font-medium">Digest e-mails go out after (hour, IST)<input type="number" min={0} max={23} name="digest_hour_ist" defaultValue={s.digest_hour_ist ?? "8"} className={`${filterInput} mt-1 w-full`} /></label>
          <label className="text-[13px] font-medium">Keep read items for (days)<input type="number" min={30} name="retention_days" defaultValue={s.retention_days ?? "180"} className={`${filterInput} mt-1 w-full`} /></label>
        </div>
      </Panel>
      <div><SubmitButton>Save settings</SubmitButton></div>
    </ActionForm>
  );
}

export function SweepNow() {
  return (
    <ActionForm action={runSweepAction} className="inline-block">
      <SubmitButton variant="outline" size="sm"><RefreshCw className="size-3.5" /> Run reminders &amp; scheduled sends now</SubmitButton>
    </ActionForm>
  );
}
