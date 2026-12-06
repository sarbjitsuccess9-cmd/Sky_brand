"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Boxes, Check, Clock, MapPin, MessageCircle, Search, Send, Star, UserPlus, X } from "lucide-react";
import { Sheet } from "@/components/ui/Interactive";
import { LiquidToggle } from "@/components/ui/LiquidGlass";
import { cn } from "@/lib/utils";
import { timeAgo } from "@/lib/format";
import { connectAction, loadThreadAction, rateAction, respondConnectionAction, sendMessageAction } from "../actions";
import { ROLE_LABEL, type ConnRow, type DirRow, type Message } from "../types";
import { pretty, type Theme } from "./theme";
import { RateSheet, Spin, Stars, useRun } from "./hooks";

export type DirFilterState = { q: string; city: string; category: string; role: string; moq: boolean };

function Avatar({ name, image, t }: { name: string; image: string | null; t: Theme }) {
  // eslint-disable-next-line @next/next/no-img-element
  if (image) return <img src={image} alt="" className="size-12 shrink-0 rounded-xl object-cover" />;
  return <span className={cn("grid size-12 shrink-0 place-items-center rounded-xl text-lg font-bold", t.accentBg)}>{name.slice(0, 1).toUpperCase()}</span>;
}

/* ── Directory ───────────────────────────────────────────────────────────────────────────── */
export function Directory({ rows, facets, filters, t, onTab }: { rows: DirRow[]; facets: { cities: string[]; categories: string[] }; filters: DirFilterState; t: Theme; onTab: (tab: string) => void }) {
  const router = useRouter();
  const [f, setF] = useState(filters);
  const [target, setTarget] = useState<DirRow | null>(null);
  const [relation, setRelation] = useState<"supplier" | "buyer" | "service" | "partner">("supplier");
  const [note, setNote] = useState("");
  const { run, pending } = useRun();

  const apply = (next: DirFilterState) => {
    const sp = new URLSearchParams({ tab: "network" });
    if (next.q) sp.set("q", next.q);
    if (next.city) sp.set("city", next.city);
    if (next.category) sp.set("category", next.category);
    if (next.role) sp.set("role", next.role);
    if (next.moq) sp.set("moq", "1");
    router.replace(`?${sp.toString()}`, { scroll: false });
  };
  const set = (patch: Partial<DirFilterState>, go = true) => {
    const next = { ...f, ...patch };
    setF(next);
    if (go) apply(next);
  };

  return (
    <div className="space-y-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          apply(f);
        }}
        className={cn(t.card, "grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1fr_auto]")}
      >
        <label className="relative sm:col-span-2 lg:col-span-1">
          <Search className={cn("pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2", t.faint)} />
          <input value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} placeholder="Search a supplier, product type or city…" className={cn(t.input, "pl-9")} aria-label="Search" />
        </label>
        <select value={f.category} onChange={(e) => set({ category: e.target.value })} className={t.input} aria-label="Business type">
          <option value="">Any business type</option>
          {facets.categories.map((c) => (
            <option key={c} value={c}>{pretty(c)}</option>
          ))}
        </select>
        <select value={f.city} onChange={(e) => set({ city: e.target.value })} className={t.input} aria-label="City">
          <option value="">Any city</option>
          {facets.cities.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select value={f.role} onChange={(e) => set({ role: e.target.value })} className={t.input} aria-label="Seller type">
          <option value="">Everyone</option>
          <option value="vendor">B2B sellers</option>
          <option value="entrepreneur">Businesses</option>
          <option value="retailer">Retail sellers</option>
        </select>
        <label className="flex items-center gap-2 text-[13px] font-semibold">
          <LiquidToggle checked={f.moq} onChange={(v) => set({ moq: v })} label="Only suppliers with bulk (MOQ) products" />
          <span className={t.strong}>Bulk (MOQ)</span>
        </label>
      </form>

      {rows.length === 0 ? (
        <div className={cn(t.card, "p-10 text-center")}>
          <p className={cn("font-display text-lg font-bold", t.strong)}>No one matches yet</p>
          <p className={cn("mt-1 text-[14px]", t.muted)}>Try another city or business type — new businesses join Sky every day.</p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((r) => (
            <article key={`${r.role}-${r.id}`} className={cn(t.card, "flex flex-col gap-3 p-4")}>
              <div className="flex gap-3">
                <Avatar name={r.name} image={r.image} t={t} />
                <div className="min-w-0 flex-1">
                  <p className={cn("truncate font-display text-[16px] font-bold", t.strong)}>{r.name}</p>
                  <p className={cn("truncate text-[12.5px]", t.muted)}>
                    {ROLE_LABEL[r.role]}
                    {r.category ? ` · ${pretty(r.category)}` : ""}
                  </p>
                  {(r.city || r.state) && (
                    <p className={cn("mt-0.5 flex items-center gap-1 text-[12.5px]", t.muted)}>
                      <MapPin className="size-3" /> {[r.city, r.state].filter(Boolean).join(", ")}
                    </p>
                  )}
                </div>
              </div>
              {r.about && <p className={cn("line-clamp-2 text-[13px]", t.muted)}>{r.about}</p>}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <Stars avg={r.rating_avg} n={r.rating_n} className={t.strong} />
                <span className={cn("inline-flex items-center gap-1 text-[12.5px]", t.muted)}>
                  <Boxes className="size-3.5" /> {r.products} product{r.products === 1 ? "" : "s"}
                </span>
                {r.moq_products > 0 && <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-bold", t.ok)}>{r.moq_products} bulk · MOQ</span>}
              </div>
              <div className="mt-auto">
                {r.conn_status === "accepted" ? (
                  <button className={cn(t.btnSmOut, "w-full")} onClick={() => onTab("connections")}>
                    <Check className="size-4" /> Connected — message them
                  </button>
                ) : r.conn_status === "pending" && r.conn_incoming ? (
                  <button className={cn(t.btnSm, "w-full")} onClick={() => onTab("connections")}>
                    They asked to connect — reply
                  </button>
                ) : r.conn_status === "pending" ? (
                  <button className={cn(t.btnSmOut, "w-full")} disabled>
                    <Clock className="size-4" /> Request sent
                  </button>
                ) : r.conn_status === "declined" ? (
                  <button className={cn(t.btnSmOut, "w-full")} disabled>Not available</button>
                ) : (
                  <button className={cn(t.btnSm, "w-full")} onClick={() => (setTarget(r), setRelation("supplier"), setNote(""))}>
                    <UserPlus className="size-4" /> Connect
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      <Sheet open={!!target} onClose={() => setTarget(null)} title={target ? `Connect with ${target.name}` : ""}>
        <div className={cn("space-y-4 p-5", t.strong)}>
          <p className={cn("text-[14px]", t.muted)}>They'll see your request and can reply in a private thread. Once accepted you can plan orders and add them to your pipeline.</p>
          <label className="block text-[13px] font-semibold">
            What do you need from them?
            <select value={relation} onChange={(e) => setRelation(e.target.value as typeof relation)} className={cn(t.input, "mt-1")}>
              <option value="supplier">Goods / raw material (supplier)</option>
              <option value="buyer">I want to sell to them (buyer)</option>
              <option value="service">A service (logistics, packing, design…)</option>
              <option value="partner">Partnership</option>
            </select>
          </label>
          <label className="block text-[13px] font-semibold">
            A line about your business (optional)
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={4} maxLength={500} placeholder="e.g. We sell handmade candles in Pune and need 200 jars a month." className={cn(t.textarea, "mt-1")} />
          </label>
          <button
            className={cn(t.btn, "w-full")}
            disabled={pending}
            onClick={() => target && run(() => connectAction({ role: target.role, id: target.id, relation, note }), () => setTarget(null))}
          >
            <Spin on={pending} /> Send request
          </button>
        </div>
      </Sheet>
    </div>
  );
}

/* ── Connections ─────────────────────────────────────────────────────────────────────────── */
export function Connections({ rows, t, onTab }: { rows: ConnRow[]; t: Theme; onTab: (tab: string) => void }) {
  const { run, pending } = useRun();
  const [thread, setThread] = useState<ConnRow | null>(null);
  const [rate, setRate] = useState<ConnRow | null>(null);
  const groups = [
    { title: "Waiting for your answer", items: rows.filter((r) => r.status === "pending" && r.incoming) },
    { title: "Connected", items: rows.filter((r) => r.status === "accepted") },
    { title: "Requests you sent", items: rows.filter((r) => r.status === "pending" && !r.incoming) },
    { title: "Declined", items: rows.filter((r) => r.status === "declined") },
  ];

  if (!rows.length)
    return (
      <div className={cn(t.card, "p-10 text-center")}>
        <p className={cn("font-display text-lg font-bold", t.strong)}>No connections yet</p>
        <p className={cn("mt-1 text-[14px]", t.muted)}>Find suppliers, buyers and service providers in the network and send your first request.</p>
        <button className={cn(t.btn, "mt-4")} onClick={() => onTab("network")}>Browse the network</button>
      </div>
    );

  return (
    <div className="space-y-6">
      {groups.map(
        (g) =>
          g.items.length > 0 && (
            <section key={g.title}>
              <h3 className={cn("mb-2 text-[12px] font-bold uppercase tracking-wider", t.faint)}>{g.title} · {g.items.length}</h3>
              <div className="grid gap-3 md:grid-cols-2">
                {g.items.map((c) => (
                  <article key={c.id} className={cn(t.card, "flex gap-3 p-4")}>
                    <Avatar name={c.name} image={c.image} t={t} />
                    <div className="min-w-0 flex-1">
                      <p className={cn("truncate font-display text-[15px] font-bold", t.strong)}>{c.name}</p>
                      <p className={cn("truncate text-[12.5px]", t.muted)}>
                        {ROLE_LABEL[c.role]} · {c.relation}
                        {c.city ? ` · ${c.city}` : ""}
                      </p>
                      {c.note && <p className={cn("mt-1 line-clamp-2 text-[13px] italic", t.muted)}>“{c.note}”</p>}
                      <div className="mt-3 flex flex-wrap gap-2">
                        {c.status === "pending" && c.incoming && (
                          <>
                            <button className={t.btnSm} disabled={pending} onClick={() => run(() => respondConnectionAction(c.id, "accepted"))}>
                              <Check className="size-4" /> Accept
                            </button>
                            <button className={t.btnSmOut} disabled={pending} onClick={() => run(() => respondConnectionAction(c.id, "declined"))}>
                              <X className="size-4" /> Decline
                            </button>
                          </>
                        )}
                        {c.status === "accepted" && (
                          <>
                            <button className={cn(t.btnSm, "relative")} onClick={() => setThread(c)}>
                              <MessageCircle className="size-4" /> Message
                              {c.unread > 0 && <span className="ml-1 rounded-full bg-white/25 px-1.5 text-[11px]">{c.unread}</span>}
                            </button>
                            <button className={t.btnSmOut} onClick={() => setRate(c)}>
                              <Star className="size-4" /> {c.my_stars ? `Your rating: ${c.my_stars}★` : "Rate"}
                            </button>
                          </>
                        )}
                        {c.status === "pending" && !c.incoming && <span className={cn("text-[12.5px]", t.muted)}>Waiting for them to accept…</span>}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ),
      )}
      <Thread conn={thread} onClose={() => setThread(null)} t={t} />
      <RateSheet
        key={rate?.id ?? 0}
        open={!!rate}
        onClose={() => setRate(null)}
        title={rate ? `Rate ${rate.name}` : ""}
        initial={rate?.my_stars}
        t={t}
        busy={pending}
        onSubmit={(stars, comment) => rate && run(() => rateAction({ type: "supplier", role: rate.role, id: rate.other_id, stars, comment }), () => setRate(null))}
      />
    </div>
  );
}

function Thread({ conn, onClose, t }: { conn: ConnRow | null; onClose: () => void; t: Theme }) {
  const [msgs, setMsgs] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const id = conn?.id;

  useEffect(() => {
    if (!id) return;
    let live = true;
    const load = () => loadThreadAction(id).then((m) => live && setMsgs(m));
    void load();
    const timer = setInterval(load, 8000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [id]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [msgs.length]);

  const send = async () => {
    if (!id || !text.trim()) return;
    setSending(true);
    const r = await sendMessageAction(id, text);
    setSending(false);
    if (r.ok) {
      setText("");
      setNotice(r.message && r.message !== "Sent" ? r.message : null); // contact details are hidden in chat; this is the gentle reminder
      setMsgs(await loadThreadAction(id));
    } else setNotice(r.error ?? null);
  };

  return (
    <Sheet open={!!conn} onClose={onClose} title={conn ? conn.name : ""}>
      <div className={cn("flex h-[70vh] flex-col sm:h-[calc(100vh-4.5rem)]", t.strong)}>
        <div className="flex-1 space-y-2 overflow-y-auto p-4">
          {msgs.length === 0 && <p className={cn("py-10 text-center text-[13.5px]", t.muted)}>Say hello — ask about prices, MOQ, lead time or samples.</p>}
          {msgs.map((m) => (
            <div key={m.id} className={cn("flex", m.mine ? "justify-end" : "justify-start")}>
              <div className={cn("max-w-[82%] rounded-2xl px-3.5 py-2 text-[14px]", m.mine ? "bg-brand text-white" : cn(t.soft))}>
                <p className="whitespace-pre-wrap break-words">{m.body}</p>
                <p className={cn("mt-0.5 text-[10.5px]", m.mine ? "text-white/70" : t.faint)}>{timeAgo(m.created_at)}</p>
              </div>
            </div>
          ))}
          <div ref={end} />
        </div>
        {notice && <p className="mx-3 mb-1 rounded-xl bg-gold/15 px-3 py-2 text-[12.5px] text-ink">{notice}</p>}
        <form
          className={cn("flex gap-2 border-t p-3", t.line)}
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a message…" maxLength={2000} className={t.input} aria-label="Message" />
          <button type="submit" disabled={sending || !text.trim()} className={cn(t.btn, "px-4")} aria-label="Send">
            <Spin on={sending} /> {!sending && <Send className="size-4" />}
          </button>
        </form>
      </div>
    </Sheet>
  );
}
