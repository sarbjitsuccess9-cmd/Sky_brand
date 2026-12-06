"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { motion } from "motion/react";
import { Ban, Copy, FilePlus2, FileText, Link2, Loader2, Mail, MessageCircle, Pencil, Printer, RotateCcw, Trash2, Undo2, Wallet, X } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { Sheet } from "@/components/ui/Interactive";
import { cn } from "@/lib/utils";
import {
  addPaymentAction, cancelInvoiceAction, creditNoteAction, duplicateInvoiceAction, emailInvoiceAction, removePaymentAction, restoreInvoiceAction, returnedInvoiceAction,
  revokeShareAction, shareInvoiceAction, trashInvoiceAction,
} from "../actions";
import { fmtDate, formatMoney, todayISO } from "../money";
import { PAYMENT_METHODS, paymentMethodLabel, type PaymentMethod, type PaymentRow } from "../types";
import { inputCls, labelCls } from "./ui";

type Props = {
  base: string; id: number; status: "draft" | "issued" | "cancelled"; invoiceNo: string | null; docLabel: string; canCredit: boolean; isDeleted: boolean; isReturned: boolean;
  customer: { name: string; mobile: string; email: string }; sellerName: string; grand: number; balance: number; payments: PaymentRow[]; hasShare: boolean; views: number;
};

const btn = "inline-flex h-10 items-center gap-1.5 rounded-full border border-line bg-white px-3.5 text-[13px] font-semibold transition hover:bg-mist active:scale-95 disabled:opacity-50";

export function InvoiceActions(p: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState("");
  const [emailOpen, setEmailOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const issued = p.status === "issued";
  const refresh = () => router.refresh();

  const run = async (key: string, fn: () => Promise<{ ok: boolean; error?: string } | unknown>, okMsg: string, after?: () => void) => {
    setBusy(key);
    const r = (await fn()) as { ok: boolean; error?: string };
    setBusy("");
    if (!r.ok) return toast({ kind: "error", title: "Couldn't do that", body: r.error });
    toast({ kind: "success", title: okMsg });
    (after ?? refresh)();
  };
  const token = async () => {
    const t = await shareInvoiceAction(p.id);
    if (!t.ok || !("token" in t)) {
      toast({ kind: "error", title: "Couldn't create the link", body: "error" in t ? t.error : "" });
      return null;
    }
    return t.token;
  };
  const download = async () => {
    setBusy("pdf");
    const t = await token();
    setBusy("");
    if (t) {
      const w = window.open(`/i/${t}?print=1`, "_blank");
      if (!w) window.location.href = `/i/${t}?print=1`;
    }
  };
  const link = async () => {
    const t = await token();
    return t ? `${window.location.origin}/i/${t}` : null;
  };
  const copy = async () => {
    setBusy("copy");
    const l = await link();
    setBusy("");
    if (!l) return;
    try { await navigator.clipboard.writeText(l); toast({ kind: "success", title: "Link copied", body: "Anyone with it can view this bill — no login." }); } catch { toast({ kind: "info", title: "Your link", body: l }); }
    refresh();
  };
  const whatsapp = async () => {
    setBusy("wa");
    const l = await link();
    setBusy("");
    if (!l) return;
    const digits = p.customer.mobile.replace(/\D/g, "");
    const num = digits.length === 10 ? `91${digits}` : digits;
    const text = `Hi ${p.customer.name || ""}, here is your ${p.docLabel.toLowerCase()} ${p.invoiceNo ?? ""} from ${p.sellerName} for ₹${formatMoney(p.grand)}.\n${l}`;
    window.open(`https://wa.me/${num}?text=${encodeURIComponent(text)}`, "_blank");
    refresh();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {p.status === "draft" ? <Link href={`${p.base}/new?draft=${p.id}`} className={cn(btn, "border-brand bg-brand text-white hover:bg-brand-600")}><Pencil className="size-4" /> Continue editing</Link> : null}
        {issued ? <Link href={`${p.base}/${p.id}/edit`} className={btn}><Pencil className="size-4" /> Edit</Link> : null}
        <button className={btn} onClick={download} disabled={busy === "pdf"}>{busy === "pdf" ? <Loader2 className="size-4 animate-spin" /> : <Printer className="size-4" />} Download PDF</button>
        <button className={btn} onClick={whatsapp} disabled={busy === "wa"}><MessageCircle className="size-4 text-ok" /> WhatsApp</button>
        <button className={btn} onClick={() => setEmailOpen(true)}><Mail className="size-4" /> Email</button>
        <button className={btn} onClick={copy} disabled={busy === "copy"}><Link2 className="size-4" /> Copy link</button>
        <button className={btn} disabled={Boolean(busy) || pending} onClick={() => run("dup", () => duplicateInvoiceAction(p.id).then((r) => { if (r.ok && "id" in r) start(() => router.push(`${p.base}/new?draft=${r.id}`)); return r; }), "Copied into a new draft", () => {})}><Copy className="size-4" /> Duplicate</button>
        {issued && p.canCredit ? <button className={btn} disabled={Boolean(busy) || pending} onClick={() => run("cn", () => creditNoteAction(p.id).then((r) => { if (r.ok && "id" in r) start(() => router.push(`${p.base}/new?draft=${r.id}`)); return r; }), "Credit note drafted — adjust it and issue", () => {})}><FilePlus2 className="size-4" /> Credit note</button> : null}
        {issued ? <button className={btn} onClick={() => run("ret", () => returnedInvoiceAction(p.id, !p.isReturned), p.isReturned ? "Return flag removed" : "Marked as returned")}><Undo2 className="size-4" /> {p.isReturned ? "Not returned" : "Mark returned"}</button> : null}
        {issued ? <button className={cn(btn, "text-sale")} onClick={() => setCancelOpen(true)}><Ban className="size-4" /> Cancel bill</button> : null}
        {p.isDeleted ? (
          <button className={btn} onClick={() => run("res", () => restoreInvoiceAction(p.id), "Restored from trash")}><RotateCcw className="size-4" /> Restore</button>
        ) : (
          <button className={cn(btn, "text-sale")} onClick={() => run("trash", () => trashInvoiceAction(p.id), "Moved to trash", () => router.push(p.base))}><Trash2 className="size-4" /> Trash</button>
        )}
        {p.hasShare ? <button className={cn(btn, "text-muted")} onClick={() => run("rev", () => revokeShareAction(p.id), "Share link turned off")}><X className="size-4" /> Stop sharing{p.views ? ` · ${p.views} views` : ""}</button> : null}
      </div>

      {issued ? <Payments {...p} onChanged={refresh} /> : null}

      <EmailSheet open={emailOpen} onClose={() => setEmailOpen(false)} id={p.id} to={p.customer.email} />
      <CancelSheet open={cancelOpen} onClose={() => setCancelOpen(false)} onConfirm={(reason) => run("cancel", () => cancelInvoiceAction(p.id, reason), "Bill cancelled", () => { setCancelOpen(false); refresh(); })} />
    </div>
  );
}

function Payments({ id, grand, balance, payments, onChanged }: Props & { onChanged: () => void }) {
  const { toast } = useToast();
  const [amount, setAmount] = useState(balance > 0 ? String(balance) : "");
  const [method, setMethod] = useState<PaymentMethod>("upi");
  const [date, setDate] = useState(todayISO());
  const [ref, setRef] = useState("");
  const [busy, setBusy] = useState(false);
  const paid = Math.round((grand - balance) * 100) / 100;
  const pct = grand > 0 ? Math.min(100, (paid / grand) * 100) : 100;
  const add = async () => {
    setBusy(true);
    const r = await addPaymentAction({ invoiceId: id, amount: parseFloat(amount) || 0, method, paidOn: date, reference: ref, note: "" });
    setBusy(false);
    if (!r.ok) return toast({ kind: "error", title: "Couldn't record that", body: r.error });
    toast({ kind: "success", title: "Payment recorded" });
    setRef("");
    setAmount("");
    onChanged();
  };
  return (
    <section className="rounded-2xl border border-line bg-white p-4 sm:p-5">
      <header className="mb-3 flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 font-display text-[16px] font-bold"><Wallet className="size-4 text-brand" /> Payments</h3>
        <p className="text-[13px] text-muted">{balance > 0 ? <>Due <b className="text-ink">₹{formatMoney(balance)}</b></> : <b className="text-ok">Fully paid</b>}</p>
      </header>
      <div className="h-2 overflow-hidden rounded-full bg-mist"><motion.div className="h-full rounded-full bg-ok" initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.7, ease: "easeOut" }} /></div>
      <p className="mt-1.5 text-[12px] text-muted">₹{formatMoney(paid)} received of ₹{formatMoney(grand)}</p>
      {payments.length ? (
        <ul className="mt-3 divide-y divide-line rounded-xl border border-line">
          {payments.map((m) => (
            <li key={m.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-[13.5px]">
              <span className="min-w-0"><b>₹{formatMoney(m.amount)}</b> <span className="text-muted">· {paymentMethodLabel(m.method) || m.method} · {fmtDate(m.paidOn)}{m.reference ? ` · ${m.reference}` : ""}</span></span>
              <button className="shrink-0 text-faint hover:text-sale" aria-label="Remove payment" onClick={async () => { const r = await removePaymentAction(m.id); if (r.ok) onChanged(); else toast({ kind: "error", title: "Couldn't remove it", body: r.error }); }}><Trash2 className="size-4" /></button>
            </li>
          ))}
        </ul>
      ) : null}
      {balance > 0 ? (
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div><label className={labelCls}>Amount ₹</label><input className={inputCls} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
          <div><label className={labelCls}>Method</label><select className={inputCls} value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>{PAYMENT_METHODS.filter((m) => m.id !== "later" && m.id !== "credit").map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select></div>
          <div><label className={labelCls}>Date</label><input type="date" className={inputCls} value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} /></div>
          <div><label className={labelCls}>Reference</label><input className={inputCls} value={ref} onChange={(e) => setRef(e.target.value)} placeholder="UPI ref / cheque no." /></div>
          <div className="col-span-2 sm:col-span-4"><button onClick={add} disabled={busy} className="inline-flex h-11 items-center gap-2 rounded-full bg-brand px-5 text-[13.5px] font-semibold text-white shadow-glow transition hover:bg-brand-600 active:scale-95 disabled:opacity-60">{busy ? <Loader2 className="size-4 animate-spin" /> : <FileText className="size-4" />} Record payment</button></div>
        </div>
      ) : null}
    </section>
  );
}

function EmailSheet({ open, onClose, id, to }: { open: boolean; onClose: () => void; id: number; to: string }) {
  const { toast } = useToast();
  const [email, setEmail] = useState(to);
  const [msg, setMsg] = useState("Thank you for your business. Please find your bill below.");
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    const r = await emailInvoiceAction(id, email, msg);
    setBusy(false);
    if (!r.ok) return toast({ kind: "error", title: "Couldn't send", body: r.error });
    toast({ kind: r.sent ? "success" : "info", title: r.sent ? "Email sent" : "Email prepared", body: r.sent ? undefined : (r.devNote ?? "Email isn't configured yet.") });
    onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} title="Email this bill" side="bottom">
      <div className="space-y-3">
        <div><label className={labelCls}>To</label><input className={inputCls} type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="customer@example.com" /></div>
        <div><label className={labelCls}>Message</label><textarea rows={4} className={cn(inputCls, "h-auto py-2.5")} value={msg} onChange={(e) => setMsg(e.target.value)} /></div>
        <p className="text-[12.5px] text-muted">They get a secure link to view and download the PDF — no login needed.</p>
        <button onClick={send} disabled={busy || !email} className="inline-flex h-11 items-center gap-2 rounded-full bg-brand px-5 text-[13.5px] font-semibold text-white shadow-glow disabled:opacity-60">{busy ? <Loader2 className="size-4 animate-spin" /> : <Mail className="size-4" />} Send email</button>
      </div>
    </Sheet>
  );
}

function CancelSheet({ open, onClose, onConfirm }: { open: boolean; onClose: () => void; onConfirm: (reason: string) => void }) {
  const [reason, setReason] = useState("");
  return (
    <Sheet open={open} onClose={onClose} title="Cancel this bill?" side="bottom">
      <div className="space-y-3">
        <p className="text-[13.5px] text-muted">The number stays in your sequence (GST rules) and the bill is stamped CANCELLED. If goods came back, a credit note is usually better.</p>
        <div><label className={labelCls}>Reason (kept in the audit log)</label><input className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Issued to the wrong customer" /></div>
        <button onClick={() => onConfirm(reason)} disabled={reason.trim().length < 3} className="inline-flex h-11 items-center gap-2 rounded-full bg-sale px-5 text-[13.5px] font-semibold text-white disabled:opacity-50"><Ban className="size-4" /> Cancel bill</button>
      </div>
    </Sheet>
  );
}
