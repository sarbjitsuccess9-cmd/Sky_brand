"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, BadgeCheck, CheckCircle2, Eye, FileDown, Loader2, Plus, Save, Search, Send, Trash2 } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import { Sheet } from "@/components/ui/Interactive";
import { LiquidToggle } from "@/components/ui/LiquidGlass";
import { cn } from "@/lib/utils";
import { autosaveDraftAction, saveInvoiceAction, searchCustomersAction, searchProductsAction, shareInvoiceAction } from "../actions";
import { InvoiceDoc } from "../doc/InvoiceDoc";
import { qrDataUrl, upiUri } from "../doc/qr";
import { isIntraState, stateFromGstinPrefix, validateGstin, validatePan, stateLabel } from "../gst";
import { addDaysISO, calcTotals, financialYear, formatMoney, paymentStatusFor, r2 } from "../money";
import { firstIssue, invoiceInputSchema } from "../schema";
import { resolveDesign, templatesFor } from "../templates";
import {
  DOC_TYPE_IDS, DOC_TYPES, GST_SLABS, PAYMENT_METHODS, UNITS, FY_LAUNCH_NOTE,
  type CustomerRow, type Design, type DocData, type DocType, type InvoiceInput, type LineInput, type OwnerProfile, type PaymentMethod, type PaymentStatus, type ProductSuggestion,
} from "../types";
import { AnimatedMoney, ErrorText, Seg, StateSelect, Step, inputCls, labelCls, useDebounced } from "./ui";
import { Fit } from "./Fit";
import { emptyLine, type EditorState } from "./editorState";

type Props = {
  base: string;
  profile: OwnerProfile;
  isAdmin: boolean;
  savedDesign: Partial<Design> | null;
  initial: EditorState;
  /** existing bill id (draft being resumed, or an issued bill being edited) */
  invoiceId?: number;
  mode: "new" | "draft" | "edit";
  nextNos: Record<DocType, string>;
  invoiceNo?: string | null;
  refInvoiceNo?: string | null;
  skyFonts: boolean;
  /** orders this bill is made from (Create from orders) */
  orders?: { id: number; code: string }[];
  orderWarnings?: string[];
};

export function InvoiceEditor({ base, profile, isAdmin, savedDesign, initial, invoiceId, mode, nextNos, invoiceNo, refInvoiceNo, skyFonts, orders: initialOrders = [], orderWarnings = [] }: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const lsKey = `sky-inv:${base}:${invoiceId ?? "new"}`;
  const [s, setS] = useState<EditorState>(initial);
  const [id, setId] = useState<number | undefined>(invoiceId);
  const [err, setErr] = useState<{ path: string; message: string } | null>(null);
  const [busy, setBusy] = useState<"" | "draft" | "issue" | "download">("");
  const [saved, setSaved] = useState<string>("");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [qr, setQr] = useState("");
  const [orders, setOrders] = useState(initialOrders);
  const orderIds = useMemo(() => orders.map((o) => o.id), [orders]);
  const posTouched = useRef(Boolean(initial.placeOfSupply));
  const dirty = useRef(false);
  const lock = useRef(false);
  const set = useCallback((patch: Partial<EditorState>) => { dirty.current = true; setS((p) => ({ ...p, ...patch })); }, []);
  const gstDoc = DOC_TYPES[s.docType].gst && profile.gstRegistered;
  const isEdit = mode === "edit";

  // ---- restore an unsaved bill from this browser
  useEffect(() => {
    try {
      const raw = localStorage.getItem(lsKey);
      if (!raw || mode === "draft" || initialOrders.length) return;
      const v = JSON.parse(raw) as { s: EditorState; at: number; id?: number };
      if (v?.s?.lines?.length && Date.now() - v.at < 3 * 86400_000 && JSON.stringify(v.s) !== JSON.stringify(initial)) {
        setS(v.s);
        if (v.id) setId(v.id);
        posTouched.current = true;
        toast({ kind: "info", title: "Restored your unsaved bill", body: "Picked up where you left off on this device.", actions: [{ label: "Start fresh", onClick: () => { localStorage.removeItem(lsKey); setS(initial); } }] });
      }
    } catch { /* storage blocked */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const debounced = useDebounced(s, 500);
  useEffect(() => {
    if (!dirty.current) return;
    try { localStorage.setItem(lsKey, JSON.stringify({ s: debounced, at: Date.now(), id })); } catch { /* ignore */ }
  }, [debounced, lsKey, id]);

  // ---- derived money
  const intra = gstDoc ? isIntraState(profile.stateCode, s.placeOfSupply) : true;
  const input = useMemo<InvoiceInput>(() => ({
    docType: s.docType, invoiceDate: s.invoiceDate, dueDate: s.dueDate || null,
    customer: { ...s.customer, shipping: s.sameShip ? s.customer.billing : s.customer.shipping },
    placeOfSupply: s.placeOfSupply, reverseCharge: s.reverseCharge,
    lines: s.lines.map(({ key: _k, ...l }) => (s.showCess ? l : { ...l, cessRate: 0 })), // eslint-disable-line @typescript-eslint/no-unused-vars
    paymentMethod: s.paymentMethod, paymentStatus: s.paymentStatus, paidAmount: s.paidAmount, paymentRef: s.paymentRef, notes: s.notes, terms: s.terms, template: s.template,
    refInvoiceId: s.refInvoiceId, refReason: s.refReason,
  }), [s]);
  const totals = useMemo(() => calcTotals(input.lines, { intra, gst: gstDoc, reverseCharge: s.reverseCharge && gstDoc, roundOff: profile.roundOff }), [input.lines, intra, gstDoc, s.reverseCharge, profile.roundOff]);
  const paid = s.paymentStatus === "paid" ? totals.grand : s.paymentStatus === "partial" ? Math.min(s.paidAmount, totals.grand) : 0;
  const balance = r2(Math.max(0, totals.grand - paid));

  // ---- design + preview
  const design = useMemo(() => resolveDesign({ saved: savedDesign, template: s.template || undefined, isAdmin }), [savedDesign, s.template, isAdmin]);
  const data = useMemo<DocData>(() => ({
    docType: s.docType, status: "issued", invoiceNo: invoiceNo || nextNos[s.docType], invoiceDate: s.invoiceDate, dueDate: s.dueDate || null,
    seller: { businessName: profile.businessName, gstin: profile.gstin, pan: profile.pan, gstRegistered: profile.gstRegistered, stateCode: profile.stateCode, address: profile.address, phone: profile.phone, email: profile.email, website: profile.website, bankHolder: profile.bankHolder, bankName: profile.bankName, bankBranch: profile.bankBranch, bankAccount: profile.bankAccount, bankIfsc: profile.bankIfsc, upiId: profile.upiId, logo: profile.logo, signature: profile.signature },
    customer: { name: s.customer.name, gstin: s.customer.gstin, pan: s.customer.pan, mobile: s.customer.mobile, email: s.customer.email, stateCode: s.customer.stateCode, billing: s.customer.billing, shipping: s.sameShip ? s.customer.billing : s.customer.shipping },
    placeOfSupply: s.placeOfSupply, isIntra: intra, reverseCharge: s.reverseCharge && gstDoc, totals, paymentMethod: s.paymentMethod, paymentStatus: s.paymentStatus, paidAmount: paid,
    notes: s.notes, terms: s.terms, refInvoiceNo, refReason: s.refReason,
  }), [s, profile, intra, gstDoc, totals, paid, invoiceNo, nextNos, refInvoiceNo]);
  const qrText = useDebounced(design.showQr && profile.upiId && balance > 0 ? upiUri(profile, balance, invoiceNo || nextNos[s.docType]) : "", 400);
  useEffect(() => {
    let off = false;
    if (!qrText) { setQr(""); return; }
    void qrDataUrl(qrText).then((u) => !off && setQr(u));
    return () => { off = true; };
  }, [qrText]);

  // ---- auto-save draft to the database (new bills & drafts only)
  const meaningful = Boolean(s.customer.name.trim() || s.lines.some((l) => l.name.trim() || l.rate > 0));
  useEffect(() => {
    if (isEdit || !dirty.current || !meaningful || lock.current) return;
    const t = setTimeout(async () => {
      if (lock.current) return;
      lock.current = true;
      const r = await autosaveDraftAction(input, id, orderIds);
      lock.current = false;
      if (r.ok && "id" in r) {
        setId(r.id);
        setSaved(`Draft saved ${new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}`);
        if (!id) window.history.replaceState(null, "", `${base}/new?draft=${r.id}`);
      }
    }, 6000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [input, isEdit, meaningful, orderIds]);

  // ---- customer
  const [noGst, setNoGst] = useState(!s.customer.gstin && Boolean(s.customer.pan));
  const [custQ, setCustQ] = useState("");
  const [custOpen, setCustOpen] = useState(false);
  const [custList, setCustList] = useState<CustomerRow[]>([]);
  const dq = useDebounced(custQ, 200);
  useEffect(() => {
    if (!custOpen) return;
    let off = false;
    void searchCustomersAction(dq).then((r) => !off && setCustList(r));
    return () => { off = true; };
  }, [dq, custOpen]);
  const setCust = (p: Partial<EditorState["customer"]>) => set({ customer: { ...s.customer, ...p } });
  const pickCustomer = (c: CustomerRow) => {
    set({ customer: { id: c.id, name: c.name, gstin: c.gstin, pan: c.pan, mobile: c.mobile, email: c.email, stateCode: c.stateCode, billing: c.billing, shipping: c.shipping }, sameShip: !c.shipping || c.shipping === c.billing, ...(c.stateCode && !posTouched.current ? { placeOfSupply: c.stateCode } : {}), ...(c.paymentTermsDays != null ? { dueDate: addDaysISO(s.invoiceDate, c.paymentTermsDays) } : {}), ...(c.preferredTemplate ? { template: c.preferredTemplate } : {}) });
    setNoGst(!c.gstin && Boolean(c.pan));
    setCustOpen(false);
  };
  const onGstin = (raw: string) => {
    const v = raw.toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0, 15);
    const patch: Partial<EditorState["customer"]> = { gstin: v };
    let extra: Partial<EditorState> = {};
    const code = v.length >= 2 ? stateFromGstinPrefix(v) : "";
    if (code && (v.length === 15 ? validateGstin(v).ok : true)) {
      patch.stateCode = code;
      if (!posTouched.current) extra = { placeOfSupply: code };
      if (v.length === 15 && validateGstin(v).ok) patch.pan = v.slice(2, 12);
    }
    set({ customer: { ...s.customer, ...patch }, ...extra });
  };
  const gstinCheck = s.customer.gstin.length === 15 ? validateGstin(s.customer.gstin) : null;

  // ---- lines
  const setLine = (key: string, p: Partial<LineInput>) => set({ lines: s.lines.map((l) => (l.key === key ? { ...l, ...p } : l)) });
  const addLine = (kind: "item" | "charge" = "item", name = "") => {
    const l = emptyLine(kind, name, gstDoc ? 18 : 0);
    set({ lines: [...s.lines, l] });
    setTimeout(() => (document.querySelector(`[data-r="${l.key}"][data-f="name"]`) as HTMLInputElement | null)?.focus(), 30);
  };
  const removeLine = (key: string) => set({ lines: s.lines.length > 1 ? s.lines.filter((l) => l.key !== key) : [emptyLine("item", "", gstDoc ? 18 : 0)] });
  const focusF = (key: string, f: string) => (document.querySelector(`[data-r="${key}"][data-f="${f}"]`) as HTMLInputElement | null)?.focus();
  const FIELDS = ["name", ...(gstDoc ? ["hsn"] : []), "qty", "unit", "rate", "disc", ...(gstDoc ? ["gst"] : [])];
  const onEnter = (e: React.KeyboardEvent, key: string, f: string) => {
    if (e.key !== "Enter" || e.shiftKey) return;
    e.preventDefault();
    const i = FIELDS.indexOf(f);
    if (i < FIELDS.length - 1) focusF(key, FIELDS[i + 1]!);
    else {
      const idx = s.lines.findIndex((l) => l.key === key);
      if (idx === s.lines.length - 1) addLine();
      else focusF(s.lines[idx + 1]!.key, "name");
    }
  };

  // ---- submit
  const gridCols = ["minmax(0,1fr)", gstDoc ? "84px" : "", "64px", "64px", "92px", "108px", gstDoc ? "72px" : "", s.showCess ? "60px" : "", "100px", "30px"].filter(Boolean).join(" ");
  const fail = (path: string, message: string) => {
    setErr({ path, message });
    toast({ kind: "error", title: "One thing to fix", body: message });
    const sel = path.startsWith("customer") ? "#step-customer" : path.startsWith("lines") ? "#step-items" : path === "placeOfSupply" ? "#step-customer" : path === "paidAmount" ? "#step-payment" : path === "reason" ? "#step-reason" : "#step-type";
    document.querySelector(sel)?.scrollIntoView({ behavior: "smooth", block: "center" });
  };
  const submit = async (kind: "draft" | "issue" | "download") => {
    if (busy) return;
    setErr(null);
    if (kind === "draft") {
      setBusy("draft");
      const r = await autosaveDraftAction(input, id, orderIds);
      setBusy("");
      if (!r.ok) return toast({ kind: "error", title: "Couldn't save the draft", body: "error" in r ? r.error : "" });
      try { localStorage.removeItem(lsKey); } catch { /* ignore */ }
      toast({ kind: "success", title: "Draft saved" });
      return router.push(base);
    }
    const parsed = invoiceInputSchema.safeParse(input);
    if (!parsed.success) {
      const i = firstIssue(parsed.error);
      return fail(i.path, i.message);
    }
    if (isEdit && reason.trim().length < 3) return fail("reason", "Tell us why you're changing this issued bill — it's kept in the audit log.");
    setBusy(kind === "download" ? "download" : "issue");
    let r = await saveInvoiceAction(input, { id, issue: !isEdit, reason: isEdit ? reason : undefined, orderIds: isEdit ? undefined : orderIds });
    if (!r.ok && r.path === "rebill" && confirm(r.error)) r = await saveInvoiceAction(input, { id, issue: !isEdit, orderIds, confirmRebill: true });
    if (!r.ok) {
      setBusy("");
      if (r.path === "settings") return toast({ kind: "error", title: "Finish your business details", body: r.error, actions: [{ label: "Open settings", onClick: () => router.push(`${base}/settings`) }], sticky: true });
      return fail(r.path ?? "", r.error);
    }
    try { localStorage.removeItem(lsKey); } catch { /* ignore */ }
    toast({ kind: "success", title: isEdit ? "Changes saved" : `Issued ${r.invoiceNo ?? "bill"}` });
    if (kind === "download") {
      const t = await shareInvoiceAction(r.id);
      if (t.ok && "token" in t) {
        const w = window.open(`/i/${t.token}?print=1`, "_blank");
        if (!w) window.location.href = `/i/${t.token}?print=1`;
      }
    }
    router.push(`${base}/${r.id}`);
  };

  const incomplete = !profile.businessName.trim() || (gstDoc && (!profile.gstin || !profile.stateCode));
  const errAt = (p: string) => (err && (err.path === p || err.path.startsWith(`${p}.`)) ? err.message : null);
  const dueChips = [0, 7, 15, 30];

  const previewBlock = (
    <div className="overflow-hidden rounded-xl border border-line bg-[#eef1f6] p-2">
      <Fit><InvoiceDoc data={data} design={design} qr={qr} skyFonts={skyFonts} /></Fit>
    </div>
  );

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(400px,500px)]">
      <div className="min-w-0 space-y-4">
        {incomplete ? (
          <div className="flex items-start gap-3 rounded-2xl border border-gold/40 bg-gold/10 p-4 text-[13.5px]">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-gold" />
            <p>Your business details are not complete{gstDoc && (!profile.gstin || !profile.stateCode) ? " (GSTIN and state decide the tax on GST bills)" : ""}. <a href={`${base}/settings`} className="font-semibold text-brand underline">Finish them in Settings</a> before you issue.</p>
          </div>
        ) : null}
        {orders.length ? (
          <div className="rounded-2xl border border-brand/25 bg-brand/5 p-4 text-[13.5px]">
            <p className="flex flex-wrap items-center gap-1.5"><b>Billing {orders.length > 1 ? "orders" : "order"}:</b>
              {orders.map((o) => (
                <span key={o.id} className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 font-mono text-[12px] font-semibold shadow-card">{o.code}
                  <button type="button" aria-label={`Unlink ${o.code}`} className="text-faint hover:text-sale" onClick={() => setOrders(orders.filter((x) => x.id !== o.id))}>×</button></span>
              ))}
            </p>
            <p className="mt-1 text-muted">Customer, items, prices and GST came from {orders.length > 1 ? "these orders" : "this order"} — edit anything before you issue.</p>
            {orderWarnings.map((w) => <p key={w} className="mt-1 flex items-start gap-1.5 text-gold"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" /> {w}</p>)}
          </div>
        ) : null}
        {isEdit ? (
          <Step id="step-reason" title={`Editing ${invoiceNo}`} hint="Issued bills can change only with a reason. Every change is written to the audit log — or issue a credit note instead.">
            <label className={labelCls} htmlFor="why">Why are you changing this bill?</label>
            <input id="why" className={cn(inputCls, errAt("reason") && "border-sale")} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Customer GSTIN was wrong" />
            <ErrorText>{errAt("reason")}</ErrorText>
          </Step>
        ) : null}

        <Step n={1} id="step-type" title="What are you billing?" hint={DOC_TYPES[s.docType].hint}>
          <Seg value={s.docType} onChange={(v) => !isEdit && set({ docType: v, ...(DOC_TYPES[v].gst ? {} : { reverseCharge: false }) })} items={DOC_TYPE_IDS.filter((t) => !isEdit || t === s.docType).map((t) => ({ id: t, label: DOC_TYPES[t].label }))} />
          {!isEdit && s.docType !== "tax_invoice" && !DOC_TYPES[s.docType].gst ? <p className="mt-2 text-[12.5px] text-muted">No GST is charged on this type — only the amounts you enter.</p> : null}
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div>
              <label className={labelCls} htmlFor="d1">Bill date</label>
              <input id="d1" type="date" className={inputCls} value={s.invoiceDate} onChange={(e) => set({ invoiceDate: e.target.value, ...(s.dueDate && e.target.value > s.dueDate ? { dueDate: e.target.value } : {}) })} />
              <p className="mt-1 text-[11.5px] text-faint">Financial year {financialYear(s.invoiceDate)}</p>
            </div>
            {!DOC_TYPES[s.docType].isNote ? (
              <div>
                <label className={labelCls} htmlFor="d2">Due date</label>
                <input id="d2" type="date" className={cn(inputCls, errAt("dueDate") && "border-sale")} value={s.dueDate} min={s.invoiceDate} onChange={(e) => set({ dueDate: e.target.value })} />
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {dueChips.map((d) => (
                    <button key={d} type="button" onClick={() => set({ dueDate: addDaysISO(s.invoiceDate, d) })} className="rounded-full bg-mist px-2 py-0.5 text-[11.5px] font-semibold text-muted hover:text-ink">{d === 0 ? "Today" : `+${d}d`}</button>
                  ))}
                </div>
                <ErrorText>{errAt("dueDate")}</ErrorText>
              </div>
            ) : (
              <div className="col-span-2 sm:col-span-2">
                <label className={labelCls} htmlFor="rr">Reason {refInvoiceNo ? `(against ${refInvoiceNo})` : ""}</label>
                <input id="rr" className={cn(inputCls, errAt("refReason") && "border-sale")} value={s.refReason} onChange={(e) => set({ refReason: e.target.value })} placeholder="e.g. Goods returned / rate difference" />
                <ErrorText>{errAt("refReason")}</ErrorText>
              </div>
            )}
          </div>
        </Step>

        <Step n={2} id="step-customer" title="Who is it for?" hint="Start typing a name, mobile or GSTIN — past customers appear.">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="relative sm:col-span-2">
              <label className={labelCls} htmlFor="cn">Customer name</label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
                <input
                  id="cn" className={cn(inputCls, "pl-9", errAt("customer.name") && "border-sale")} value={s.customer.name} autoComplete="off" placeholder={s.docType === "kacha" ? "Walk-in customer (optional)" : "e.g. Halo Decor Pvt Ltd"}
                  onChange={(e) => { setCust({ name: e.target.value, id: null }); setCustQ(e.target.value); setCustOpen(true); }} onFocus={() => setCustOpen(true)} onBlur={() => setTimeout(() => setCustOpen(false), 150)}
                />
              </div>
              <ErrorText>{errAt("customer.name")}</ErrorText>
              <AnimatePresence>
                {custOpen && custList.length > 0 ? (
                  <motion.ul initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="absolute z-30 mt-1 w-full overflow-hidden rounded-xl border border-line bg-white p-1 shadow-lift">
                    {custList.map((c) => (
                      <li key={c.id}>
                        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pickCustomer(c)} className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left hover:bg-mist">
                          <span className="min-w-0"><b className="block truncate text-[14px]">{c.name}</b><span className="block truncate text-[12px] text-muted">{[c.mobile, c.gstin, stateLabel(c.stateCode)].filter(Boolean).join(" · ") || "No details yet"}</span></span>
                          <span className="shrink-0 text-[11px] font-semibold text-brand">Use</span>
                        </button>
                      </li>
                    ))}
                  </motion.ul>
                ) : null}
              </AnimatePresence>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-[12.5px] font-medium text-ink/80" htmlFor="cg">{noGst ? "PAN" : "GSTIN"}</label>
                <button type="button" className="text-[12px] font-semibold text-brand" onClick={() => { setNoGst(!noGst); }}>{noGst ? "Has GSTIN" : "No GST? Use PAN"}</button>
              </div>
              {noGst ? (
                <input id="cg" className={cn(inputCls, "font-mono uppercase", errAt("customer.pan") && "border-sale")} maxLength={10} value={s.customer.pan} placeholder="ABCDE1234F" onChange={(e) => setCust({ pan: e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, ""), gstin: "" })} />
              ) : (
                <input id="cg" className={cn(inputCls, "font-mono uppercase", (errAt("customer.gstin") || (gstinCheck && !gstinCheck.ok)) && "border-sale", gstinCheck?.ok && "border-ok")} maxLength={15} value={s.customer.gstin} placeholder="07ABCDE1234F1Z5" onChange={(e) => onGstin(e.target.value)} />
              )}
              {!noGst && s.customer.gstin ? (
                gstinCheck ? (gstinCheck.ok ? <p className="mt-1 flex items-center gap-1 text-[12.5px] text-ok"><BadgeCheck className="size-3.5" /> Valid GSTIN · {stateLabel(gstinCheck.stateCode)}</p> : <ErrorText>{gstinCheck.error}</ErrorText>) : <p className="mt-1 text-[12px] text-faint">{s.customer.gstin.length}/15 characters</p>
              ) : null}
              {noGst && s.customer.pan.length === 10 ? (validatePan(s.customer.pan).ok ? <p className="mt-1 text-[12.5px] text-ok">PAN looks right</p> : <ErrorText>{validatePan(s.customer.pan).error}</ErrorText>) : null}
              <ErrorText>{errAt("customer.gstin") || errAt("customer.pan")}</ErrorText>
            </div>
            <div>
              <label className={labelCls} htmlFor="cm">Mobile</label>
              <input id="cm" inputMode="tel" className={cn(inputCls, errAt("customer.mobile") && "border-sale")} value={s.customer.mobile} placeholder="98765 43210" onChange={(e) => setCust({ mobile: e.target.value })} />
              <ErrorText>{errAt("customer.mobile")}</ErrorText>
            </div>
            <div>
              <label className={labelCls} htmlFor="ce">Email <span className="font-normal text-faint">(optional)</span></label>
              <input id="ce" type="email" className={cn(inputCls, errAt("customer.email") && "border-sale")} value={s.customer.email} onChange={(e) => setCust({ email: e.target.value })} />
              <ErrorText>{errAt("customer.email")}</ErrorText>
            </div>
            <div>
              <label className={labelCls} htmlFor="cs">State</label>
              <StateSelect id="cs" value={s.customer.stateCode} onChange={(c) => { setCust({ stateCode: c }); if (!posTouched.current) set({ customer: { ...s.customer, stateCode: c }, placeOfSupply: c }); }} />
            </div>
            <div className="sm:col-span-2">
              <label className={labelCls} htmlFor="cb">Billing address</label>
              <textarea id="cb" rows={2} className={cn(inputCls, "h-auto py-2.5")} value={s.customer.billing} onChange={(e) => setCust({ billing: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <div className="mb-1 flex items-center justify-between">
                <label className="text-[12.5px] font-medium text-ink/80" htmlFor="csh">Shipping address</label>
                <span className="flex items-center gap-2 text-[12.5px] text-muted">Same as billing <LiquidToggle checked={s.sameShip} onChange={(v) => set({ sameShip: v })} label="Shipping address same as billing" /></span>
              </div>
              {!s.sameShip ? <textarea id="csh" rows={2} className={cn(inputCls, "h-auto py-2.5")} value={s.customer.shipping} onChange={(e) => setCust({ shipping: e.target.value })} /> : null}
            </div>
            {gstDoc ? (
              <div className="sm:col-span-2">
                <label className={labelCls} htmlFor="pos">Place of supply</label>
                <div className="grid gap-2 sm:grid-cols-[1fr_auto] sm:items-center">
                  <StateSelect id="pos" value={s.placeOfSupply} invalid={Boolean(errAt("placeOfSupply"))} onChange={(c) => { posTouched.current = true; set({ placeOfSupply: c }); }} />
                  {s.placeOfSupply ? (
                    <motion.span key={String(intra)} initial={{ scale: 0.92, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className={cn("inline-flex h-8 items-center justify-center rounded-full px-3 text-[12.5px] font-semibold", intra ? "bg-ok/10 text-ok" : "bg-brand/10 text-brand")}>
                      {intra ? "Same state · CGST + SGST" : "Other state · IGST"}
                    </motion.span>
                  ) : null}
                </div>
                <ErrorText>{errAt("placeOfSupply")}</ErrorText>
                <div className="mt-3 flex items-center justify-between rounded-xl bg-mist px-3.5 py-2.5">
                  <span className="text-[13px]"><b>Reverse charge</b> <span className="text-muted">— tax is paid by the buyer</span></span>
                  <LiquidToggle checked={s.reverseCharge} onChange={(v) => set({ reverseCharge: v })} label="Reverse charge" />
                </div>
              </div>
            ) : null}
          </div>
        </Step>

        <Step n={3} id="step-items" className="@container" title="Items" hint="Type a name — your products and the default catalogue (with HSN/GST) autocomplete. Enter jumps to the next field.">
          <div className="mb-2 hidden gap-2 px-0.5 text-[11px] font-semibold uppercase tracking-wider text-faint @4xl:grid" style={{ gridTemplateColumns: gridCols }}>
            <span>Item</span>{gstDoc ? <span>HSN/SAC</span> : null}<span>Qty</span><span>Unit</span><span>Price ₹</span><span>Discount</span>{gstDoc ? <span>GST %</span> : null}{s.showCess ? <span>Cess %</span> : null}<span className="text-right">Amount</span><span />
          </div>
          <div className="space-y-2.5">
            <AnimatePresence initial={false}>
              {s.lines.map((l, i) => (
                <motion.div key={l.key} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.22 }}>
                  <LineRow
                    l={l} i={i} gstDoc={gstDoc} showCess={s.showCess} cols={gridCols} amount={totals.lines[i]?.total ?? 0} invalid={Boolean(errAt("lines") && err?.path.startsWith(`lines.${i}`))}
                    onChange={(p) => setLine(l.key, p)} onRemove={() => removeLine(l.key)} onEnter={(e, f) => onEnter(e, l.key, f)} onPicked={(f) => focusF(l.key, f)}
                  />
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
          {errAt("lines") ? <ErrorText>{errAt("lines")}</ErrorText> : null}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => addLine()} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-ink px-4 text-[13px] font-semibold text-white transition hover:bg-night-2 active:scale-95"><Plus className="size-4" /> Add item</button>
            {["Shipping", "Packing", "Other charge"].map((c) => (
              <button key={c} type="button" onClick={() => addLine("charge", c === "Other charge" ? "" : `${c} charges`)} className="inline-flex h-10 items-center gap-1 rounded-full border border-line px-3.5 text-[13px] font-semibold text-muted transition hover:border-ink/30 hover:text-ink">+ {c}</button>
            ))}
            {gstDoc ? <span className="ml-auto flex items-center gap-2 text-[12.5px] text-muted">Cess <LiquidToggle checked={s.showCess} onChange={(v) => set({ showCess: v })} label="Show cess column" /></span> : null}
          </div>
          {gstDoc ? <p className="mt-3 text-[12px] text-faint">{FY_LAUNCH_NOTE} Catalogue rates follow the Sept 2025 GST slabs; you can change any rate on the line.</p> : null}
        </Step>

        <Step n={4} id="step-payment" title="Payment" hint="Pick how it was (or will be) paid. Part payments and later receipts are recorded on the bill.">
          <div className="flex flex-wrap gap-1.5">
            {PAYMENT_METHODS.map((m) => (
              <button key={m.id} type="button" onClick={() => set({ paymentMethod: s.paymentMethod === m.id ? "" : m.id })} className={cn("rounded-full border px-3.5 py-1.5 text-[13px] font-semibold transition", s.paymentMethod === m.id ? "border-brand bg-brand text-white shadow-glow" : "border-line text-muted hover:text-ink")}>{m.label}</button>
            ))}
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-3">
              <Seg<PaymentStatus> value={s.paymentStatus} onChange={(v) => set({ paymentStatus: v, ...(v === "partial" && !s.paidAmount ? { paidAmount: Math.round(totals.grand / 2) } : {}) })} items={[{ id: "paid", label: "Paid" }, { id: "partial", label: "Part paid" }, { id: "pending", label: "Pending" }]} />
            </div>
            {s.paymentStatus === "partial" ? (
              <div>
                <label className={labelCls} htmlFor="pa">Amount received ₹</label>
                <input id="pa" inputMode="decimal" className={cn(inputCls, errAt("paidAmount") && "border-sale")} value={s.paidAmount || ""} onChange={(e) => set({ paidAmount: Math.max(0, parseFloat(e.target.value) || 0) })} />
                <ErrorText>{errAt("paidAmount")}</ErrorText>
              </div>
            ) : null}
            {s.paymentStatus !== "pending" ? (
              <div className={s.paymentStatus === "partial" ? "sm:col-span-2" : "sm:col-span-3"}>
                <label className={labelCls} htmlFor="pr">Reference <span className="font-normal text-faint">(UPI ref, cheque no. — optional)</span></label>
                <input id="pr" className={inputCls} value={s.paymentRef} onChange={(e) => set({ paymentRef: e.target.value })} />
              </div>
            ) : null}
          </div>
          {s.paymentStatus === "partial" && s.paidAmount > 0 ? <p className="mt-2 text-[13px] text-muted">Balance due <b className="text-ink">₹{formatMoney(balance)}</b></p> : null}
        </Step>

        <Step n={5} title="Notes, terms & design" hint="Terms and notes start from your Settings; change them for this bill if you like.">
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className={labelCls} htmlFor="nt">Notes</label><textarea id="nt" rows={3} className={cn(inputCls, "h-auto py-2.5")} value={s.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="Delivery details, thank-you note…" /></div>
            <div><label className={labelCls} htmlFor="tc">Terms &amp; conditions</label><textarea id="tc" rows={3} className={cn(inputCls, "h-auto py-2.5")} value={s.terms} onChange={(e) => set({ terms: e.target.value })} /></div>
            <div className="sm:col-span-2">
              <label className={labelCls} htmlFor="dz">Design for this bill</label>
              <select id="dz" className={inputCls} value={s.template} onChange={(e) => set({ template: e.target.value })}>
                <option value="">My default design</option>
                {templatesFor(isAdmin).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
              <p className="mt-1 text-[12px] text-muted">Customise colours, fonts and columns in <a className="font-semibold text-brand" href={`${base}/designs`}>Designs</a>.</p>
            </div>
          </div>
        </Step>
      </div>

      {/* live preview (desktop) */}
      <aside className="hidden lg:sticky lg:top-20 lg:block">
        <div className="mb-2 flex items-center justify-between px-1">
          <p className="eyebrow text-brand">Live preview</p>
          <p className="text-[12px] text-muted">{design.template === "sky-classic" ? "Sky Classic" : design.template}</p>
        </div>
        {previewBlock}
      </aside>

      {/* action bar */}
      <div className="sticky bottom-[76px] z-30 rounded-2xl border border-line bg-white/92 px-3 py-2.5 shadow-lift backdrop-blur-xl lg:bottom-3 lg:col-span-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="mr-auto min-w-0 leading-tight">
            <p className="text-[11px] uppercase tracking-wider text-faint">Total</p>
            <AnimatedMoney value={totals.grand} className="font-display text-[20px] font-bold" />
            {saved ? <span className="ml-2 hidden text-[11.5px] text-muted sm:inline">{saved}</span> : null}
          </div>
          <button type="button" onClick={() => setPreviewOpen(true)} aria-label="Preview the bill" className="inline-flex h-11 items-center gap-1.5 rounded-full border border-line px-3.5 text-[13px] font-semibold lg:hidden"><Eye className="size-4" /> <span className="hidden sm:inline">Preview</span></button>
          {!isEdit ? (
            <button type="button" onClick={() => submit("draft")} disabled={Boolean(busy)} aria-label="Save draft" className="inline-flex h-11 items-center gap-1.5 rounded-full border border-line px-3.5 text-[13px] font-semibold transition hover:bg-mist disabled:opacity-60">
              {busy === "draft" ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />} <span className="hidden sm:inline">Save draft</span>
            </button>
          ) : null}
          <button type="button" onClick={() => submit("issue")} disabled={Boolean(busy)} className="inline-flex h-11 items-center gap-1.5 rounded-full bg-brand px-5 text-[13.5px] font-semibold text-white shadow-glow transition hover:bg-brand-600 active:scale-95 disabled:opacity-60">
            {busy === "issue" ? <Loader2 className="size-4 animate-spin" /> : isEdit ? <CheckCircle2 className="size-4" /> : <Send className="size-4" />} {isEdit ? "Save changes" : "Issue bill"}
          </button>
          {!isEdit ? (
            <button type="button" onClick={() => submit("download")} disabled={Boolean(busy)} className="hidden h-11 items-center gap-1.5 rounded-full bg-ink px-4 text-[13px] font-semibold text-white transition hover:bg-night-2 active:scale-95 disabled:opacity-60 md:inline-flex">
              {busy === "download" ? <Loader2 className="size-4 animate-spin" /> : <FileDown className="size-4" />} Issue &amp; download
            </button>
          ) : null}
        </div>
      </div>

      <Sheet open={previewOpen} onClose={() => setPreviewOpen(false)} title="Preview" side="bottom">
        {previewOpen ? previewBlock : null}
      </Sheet>
    </div>
  );
}

// ---------------------------------------------------------------- one item row
function LineRow({ l, i, gstDoc, showCess, cols, amount, invalid, onChange, onRemove, onEnter, onPicked }: {
  l: LineInput & { key: string }; i: number; gstDoc: boolean; showCess: boolean; cols: string; amount: number; invalid: boolean;
  onChange: (p: Partial<LineInput>) => void; onRemove: () => void; onEnter: (e: React.KeyboardEvent, f: string) => void; onPicked: (f: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<ProductSuggestion[]>([]);
  const [hi, setHi] = useState(0);
  const q = useDebounced(l.name, 180);
  useEffect(() => {
    if (!open) return;
    let off = false;
    void searchProductsAction(q).then((r) => { if (!off) { setList(r); setHi(0); } });
    return () => { off = true; };
  }, [q, open]);
  const pick = (p: ProductSuggestion) => {
    onChange({ name: p.name, hsn: p.hsn, unit: p.unit, rate: p.rate > 0 ? p.rate : l.rate, gstRate: gstDoc ? p.gstRate : 0, cessRate: p.cessRate, productId: p.source === "mine" ? p.id : null, catalogId: p.source === "catalog" ? p.id : null, description: p.description ?? l.description });
    setOpen(false);
    setTimeout(() => onPicked(p.rate > 0 ? "qty" : "rate"), 20);
  };
  const cell = "h-10 w-full rounded-lg border border-line bg-white px-2.5 text-[14px] focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/10";
  const lab = "mb-0.5 block text-[10.5px] font-semibold uppercase tracking-wider text-faint @4xl:hidden";
  const num = (v: string) => Math.max(0, parseFloat(v) || 0);
  return (
    <div className={cn("relative grid grid-cols-6 gap-2 rounded-xl border border-line p-3 @4xl:items-start @4xl:rounded-none @4xl:border-0 @4xl:p-0 @4xl:[grid-template-columns:var(--cols)]", invalid && "border-sale")} style={{ ["--cols" as string]: cols }}>
      <div className="relative col-span-6 @4xl:col-span-1">
        <label className={lab}>{l.kind === "charge" ? "Charge" : `Item ${i + 1}`}</label>
        <input
          data-r={l.key} data-f="name" className={cn(cell, l.kind === "charge" && "border-dashed")} value={l.name} placeholder={l.kind === "charge" ? "Charge name" : "Item or service name"} autoComplete="off"
          onChange={(e) => { onChange({ name: e.target.value, productId: null, catalogId: null }); setOpen(true); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 160)}
          onKeyDown={(e) => {
            if (open && list.length) {
              if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => Math.min(list.length - 1, h + 1)); return; }
              if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(0, h - 1)); return; }
              if (e.key === "Enter" && list[hi]) { e.preventDefault(); pick(list[hi]!); return; }
              if (e.key === "Escape") { setOpen(false); return; }
            }
            onEnter(e, "name");
          }}
        />
        {open && list.length > 0 ? (
          <ul className="absolute left-0 z-30 mt-1 max-h-72 w-[min(30rem,86vw)] overflow-auto rounded-xl border border-line bg-white p-1 shadow-lift">
            {list.map((p, idx) => (
              <li key={`${p.source}${p.id}`}>
                <button type="button" onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setHi(idx)} onClick={() => pick(p)} className={cn("flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left", idx === hi ? "bg-brand/10" : "hover:bg-mist")}>
                  <span className="min-w-0"><b className="block truncate text-[13.5px]">{p.name}</b><span className="block truncate text-[11.5px] text-muted">{p.source === "mine" ? "My product" : p.category}{p.hsn ? ` · ${p.hsn}` : ""} · GST {p.gstRate}%{p.verify ? " · verify rate" : ""}</span></span>
                  <span className="shrink-0 text-right text-[12px] font-semibold">{p.rate > 0 ? `₹${formatMoney(p.rate)}` : <span className="text-faint">set price</span>}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {gstDoc ? <div className="col-span-3 @4xl:col-span-1"><label className={lab}>HSN/SAC</label><input data-r={l.key} data-f="hsn" inputMode="numeric" className={cn(cell, "font-mono")} value={l.hsn} maxLength={8} onChange={(e) => onChange({ hsn: e.target.value.replace(/\D/g, "") })} onKeyDown={(e) => onEnter(e, "hsn")} /></div> : null}
      <div className="col-span-3 @4xl:col-span-1"><label className={lab}>Qty</label><input data-r={l.key} data-f="qty" inputMode="decimal" className={cell} value={l.qty || ""} onChange={(e) => onChange({ qty: num(e.target.value) })} onKeyDown={(e) => onEnter(e, "qty")} onFocus={(e) => e.target.select()} /></div>
      <div className="col-span-2 @4xl:col-span-1">
        <label className={lab}>Unit</label>
        <input data-r={l.key} data-f="unit" list="inv-units" className={cell} value={l.unit} maxLength={12} onChange={(e) => onChange({ unit: e.target.value })} onKeyDown={(e) => onEnter(e, "unit")} />
      </div>
      <div className="col-span-2 @4xl:col-span-1"><label className={lab}>Price ₹</label><input data-r={l.key} data-f="rate" inputMode="decimal" className={cell} value={l.rate || ""} placeholder="0.00" onChange={(e) => onChange({ rate: num(e.target.value) })} onKeyDown={(e) => onEnter(e, "rate")} onFocus={(e) => e.target.select()} /></div>
      <div className="col-span-2 @4xl:col-span-1">
        <label className={lab}>Discount</label>
        <div className="flex">
          <input data-r={l.key} data-f="disc" inputMode="decimal" className={cn(cell, "min-w-0 rounded-r-none border-r-0")} value={l.discValue || ""} placeholder="0" onChange={(e) => onChange({ discValue: num(e.target.value) })} onKeyDown={(e) => onEnter(e, "disc")} />
          <button type="button" onClick={() => onChange({ discType: l.discType === "pct" ? "amt" : "pct" })} className="h-10 w-9 shrink-0 rounded-r-lg border border-line bg-mist text-[13px] font-bold text-brand" aria-label="Switch discount between percent and rupees">{l.discType === "pct" ? "%" : "₹"}</button>
        </div>
      </div>
      {gstDoc ? (
        <div className="col-span-3 @4xl:col-span-1">
          <label className={lab}>GST %</label>
          <input data-r={l.key} data-f="gst" list="inv-slabs" inputMode="decimal" className={cell} value={l.gstRate} onChange={(e) => onChange({ gstRate: Math.min(100, num(e.target.value)) })} onKeyDown={(e) => onEnter(e, "gst")} onFocus={(e) => e.target.select()} />
        </div>
      ) : null}
      {showCess ? <div className="col-span-3 @4xl:col-span-1"><label className={lab}>Cess %</label><input inputMode="decimal" className={cell} value={l.cessRate || ""} placeholder="0" onChange={(e) => onChange({ cessRate: num(e.target.value) })} /></div> : null}
      <div className="col-span-3 flex items-center justify-between @4xl:col-span-1 @4xl:block @4xl:pt-2.5 @4xl:text-right">
        <span className="text-[10.5px] font-semibold uppercase tracking-wider text-faint @4xl:hidden">Amount</span>
        <AnimatedMoney value={amount} prefix="₹" className="text-[14px] font-semibold" />
      </div>
      <button type="button" onClick={onRemove} className="absolute right-2 top-2 grid size-8 place-items-center rounded-full text-faint transition hover:bg-sale/10 hover:text-sale @4xl:static @4xl:mt-1" aria-label={`Remove row ${i + 1}`}><Trash2 className="size-4" /></button>
      {i === 0 ? (
        <>
          <datalist id="inv-units">{UNITS.map((u) => <option key={u} value={u} />)}</datalist>
          <datalist id="inv-slabs">{GST_SLABS.map((g) => <option key={g} value={g} />)}</datalist>
        </>
      ) : null}
    </div>
  );
}

