/**
 * Purchases Page - Purchase orders, company management
 */
import { useState, useEffect, useRef } from "react";
import { 
  Modal, Input, Btn, Badge, useToast,
  CompanyCombobox, PurchaseItemCombobox, RecordPaymentModal
} from "../components/UIComponents";
import { CategoryField, ManageCategoriesModal, InclusivePriceField } from "../components/FormComponents";
import { fmtCurrency, fmtDate, fmtDateTime, today, nowTimestamp, newId, exportCSV, num, round2, lineReceived, receiptStatus, amountInWords, lineBaseR, lineCgst, lineSgst, lineTotalR, documentTotals, documentFigures, gstRate, splitInclusive, exclusiveFromInclusive } from "../utils/helpers";
import { createBatch } from "../services/batchTracking";
import { buildPurchaseMessage, shareViaWhatsApp, exportPdf, pdfFileName, pasteShortcut } from "../utils/share";
import riceIcon from "../assets/sheaf-of-rice.png";
import DocWatermark from "../components/DocWatermark";
import TransactionSuccess from "../components/TransactionSuccess";
import PageStats from "../components/PageStats";
import { monthOverMonth, formatDelta } from "../utils/periodStats";
import ThankYouNote from "../components/ThankYouNote";
import PaidStamp from "../components/PaidStamp";
import { Icon } from "../components/Icon";

// Printed-document palette. Mirrors DOC in InvoicesPage so an invoice and a
// purchase bill from the same store look like one set of paperwork. Not the
// app theme: a supplier's copy shouldn't change colour with a UI preference.
const PDOC = {
  ink: "#0f172a", muted: "#64748b", line: "#cbd5e1",
  brand: "#047857", brandDeep: "#065f46",
  tintA: "#ecfdf5", tintB: "#f8fafc", accentInk: "#065f46",
};
const PSTATUS = {
  paid:    { bg: "#dcfce7", fg: "#166534", label: "PAID" },
  partial: { bg: "#fef3c7", fg: "#92400e", label: "PARTIALLY PAID" },
  pending: { bg: "#fee2e2", fg: "#991b1b", label: "UNPAID" },
};

// Blank item template
const BLANK_ITEM = () => ({ name: "", category: "", price: "", discount: "0", stock: "", minStock: "", cgst: "0", sgst: "0" });

// Generate purchase ID
const newPurId = (arr) => {
  const max = arr.reduce((m, p) => {
    const n = parseInt((p.id || "").replace("PUR-", ""), 10);
    return isNaN(n) ? m : Math.max(m, n);
  }, 0);
  return `PUR-${String(max + 1).padStart(3, "0")}`;
};

export default function PurchasesPage({ 
  purchases, setPurchases, companies, setCompanies, 
  purchaseItems, setPurchaseItems, user, addActivity, storeInfo, 
  purchaseState, setPurchaseState, purchaseCategories, setPurchaseCategories,
  categoryGst, setCategoryGst,
  debitNotes, setShowDebitNoteModal
}) {
  const { view, compId, purItems, selected } = purchaseState;
  const setView = (v) => setPurchaseState((s) => ({ ...s, view: v }));
  const setCompId = (v) => setPurchaseState((s) => ({ ...s, compId: v }));
  const setPurItems = (fn) => setPurchaseState((s) => ({ ...s, purItems: typeof fn === "function" ? fn(s.purItems) : fn }));
  const setSelected = (v) => setPurchaseState((s) => ({ ...s, selected: v }));
  const showToast = useToast();

  // Same contract as the invoices page: one wrapper that every view branch
  // returns through, so the confirmation cannot be mounted in only one of
  // them. This page has four return points — the bug that caused on
  // InvoicesPage (the overlay waiting until you pressed Back) would have been
  // even easier to hit here.
  const [justCreated, setJustCreated] = useState(null);
  // Purchases have no delivery/receipt concept — saving one creates its stock
  // batches immediately, so every line is "received" by definition. The thing
  // that CAN sit outstanding here is money owed to the supplier, so that is
  // what this filter and the tiles below surface.
  const [purPayFilter, setPurPayFilter] = useState("all");
  const withOverlay = (content) => (
    <>
      {justCreated && <TransactionSuccess {...justCreated} onDone={() => setJustCreated(null)} />}
      {content}
    </>
  );

  const [addItemId, setAddItemId] = useState("");
  const [addQty, setAddQty] = useState(1);
  const [addPurPrice, setAddPurPrice] = useState("");
  // Supplier bills are usually quoted all-in; when ticked, addPurPrice is read
  // as GST-inclusive and back-solved into the tax-exclusive line price.
  const [addPurPriceIncl, setAddPurPriceIncl] = useState(false);
  const [addPurName, setAddPurName] = useState("");
  const [addBatchNumber, setAddBatchNumber] = useState("");
  const [addExpiryDate, setAddExpiryDate] = useState("");
  const [lineError, setLineError] = useState("");
  const [paidAmountInput, setPaidAmountInput] = useState("");
  const [payModal, setPayModal] = useState(null);
  const [editInv, setEditInv] = useState(null);
  const [editDate, setEditDate] = useState("");
  const [editPaid, setEditPaid] = useState("");
  const [purSearch, setPurSearch] = useState("");
  const [showAddItem, setShowAddItem] = useState(false);
  const [newItemForm, setNewItemForm] = useState(BLANK_ITEM());
  const [editPurItem, setEditPurItem] = useState(null);
  const [editPurItemForm, setEditPurItemForm] = useState({ name: "", category: "", price: "", discount: "0", cgst: "0", sgst: "0" });

  /**
   * Picking a category fills in the rate that category already carries.
   *
   * The Items page has always done this; Purchases passed `categoryGst` in
   * and then ignored it, so the SAME category gave 18% on one screen and 0%
   * on the other. A purchase saved at 0% records no input tax against a
   * supplier bill that charged it — the total is short and the GST return is
   * wrong.
   *
   * Shared by both copies of the add-item form. They are byte-identical, and
   * fixing one and not the other is exactly how this half-works.
   */
  const pickPurchaseCategory = (v) => {
    const gst = Number(categoryGst?.[v]);
    setNewItemForm((p) => {
      const next = { ...p, category: v };
      // Only override when the category actually has a rate on record —
      // otherwise a category with no rate would silently wipe one the user
      // had already typed.
      if (Number.isFinite(gst) && gst >= 0) {
        const half = gst / 2;
        next.cgst = String(half);
        next.sgst = String(half);
      }
      return next;
    });
  };
  const canEdit = true;

  const safePurchaseCategories = Array.isArray(purchaseCategories) ? purchaseCategories : [];
  const onAddPurchaseCategory = (cat) => { if (cat && !safePurchaseCategories.includes(cat)) setPurchaseCategories([...safePurchaseCategories, cat]); };
  const onRemovePurchaseCategory = (cat) => { setPurchaseCategories(safePurchaseCategories.filter((c) => c !== cat)); setPurchaseItems((p) => (p || []).map((i) => i.category === cat ? { ...i, category: "Other" } : i)); };
  const [showPurCatManager, setShowPurCatManager] = useState(false);

  const saveNewItem = () => {
    if (!newItemForm.name.trim()) return;
    const item = { ...newItemForm, id: newId(purchaseItems || []), price: Number(newItemForm.price) || 0, discount: Number(newItemForm.discount) || 0, stock: 0, minStock: 0, cgst: Number(newItemForm.cgst) || 0, sgst: Number(newItemForm.sgst) || 0 };
    setPurchaseItems((p) => [...(p || []), item]);
    addActivity(`New purchase item added: ${item.name}`, "purchase");
    showToast(`Purchase item "${item.name}" added`, "success");
    setNewItemForm(BLANK_ITEM());
    setShowAddItem(false);
  };

  const openEditInv = (inv) => { setEditInv(inv); setEditDate(inv.date); setEditPaid(String(inv.paidAmount || 0)); };
  const saveEditPurchase = () => {
    if (!editInv) return;
    // ✅ FP-safe rounding + tolerance
    const total = Math.round((editInv.total || 0) * 100) / 100;
    const paidRaw = Math.min(Number(editPaid) || 0, total);
    const paid = Math.round(paidRaw * 100) / 100;
    const status = paid + 0.005 >= total ? "paid" : paid > 0 ? "partial" : "pending";
    setPurchases((prev) => prev.map((inv) => {
      if (inv.id !== editInv.id) return inv;
      const updated = { ...inv, date: editDate, paidAmount: paid, status };
      setPurchaseState((s) => s.selected?.id === editInv.id ? { ...s, selected: updated } : s);
      return updated;
    }));
    addActivity(`Purchase ${editInv.id} edited`, "purchase");
    showToast(`Purchase ${editInv.id} updated`, "success");
    setEditInv(null);
  };

  const handleAddCompany = (form) => {
    const newComp = { ...form, id: newId(companies) };
    setCompanies((p) => [...p, newComp]);
    addActivity(`New company added: ${newComp.name}`, "purchase");
    showToast(`Company "${newComp.name}" added`, "success");
    return newComp;
  };

  const addLine = () => {
    const item = (purchaseItems || []).find((i) => String(i.id) === String(addItemId));
    if (!item) return;
    const qty = Number(addQty);
    if (qty <= 0) { setLineError("Quantity must be at least 1."); return; }
    const typedPrice = addPurPrice !== "" ? Number(addPurPrice) : item.price;
    // Lines always store the tax-exclusive price — lineBase()/lineTax() add the
    // GST back on, so an all-in figure has to be unwound here or it would be
    // taxed a second time.
    const purPrice = addPurPriceIncl
      ? round2(exclusiveFromInclusive(typedPrice, item.cgst, item.sgst))
      : typedPrice;
    if (purPrice < 0) { setLineError("Price cannot be negative."); return; }
    const purName = addPurName.trim() || item.name;
    setLineError("");
    // Dedup check inside functional updater — prevents rapid double-click from adding the same item twice
    setPurItems((p) => {
      const existing = p.findIndex((l) => String(l.itemId) === String(item.id));
      if (existing >= 0) {
        const newQty = p[existing].qty + qty;
        return p.map((l, i) => i === existing ? { ...l, qty: newQty, price: purPrice, name: purName } : l);
      }
      // `received: false` is explicit. Legacy lines have no flag at all and
      // are treated as received — see lineReceived() for why.
      return [...p, { itemId: item.id, name: purName, qty, price: purPrice, discount: item.discount, cgst: item.cgst ?? 0, sgst: item.sgst ?? 0, batchNumber: addBatchNumber.trim(), expiryDate: addExpiryDate, received: false }];
    });
    setAddItemId(""); setAddQty(1); setAddPurPrice(""); setAddPurPriceIncl(false); setAddPurName(""); setAddBatchNumber(""); setAddExpiryDate("");
  };

  const removeLine = (idx) => setPurItems((p) => p.filter((_, i) => i !== idx));
  // Rounded per line so the preview, the stored purchase and the printed
  // document all agree to the paise.
  const { subtotal, totalTax, payable: grandTotal, roundOff } = documentTotals(purItems);

  const savePurchase = () => {
    if (!compId || purItems.length === 0) return;
    // FP-safe rounding + tolerance. Derive total from rounded base + tax so
    // subtotal + totalTax = total exactly.
    const sub = subtotal;
    const tax = totalTax;
    const gt = grandTotal;   // rounded payable — see documentTotals
    const paidRaw = Math.min(Number(paidAmountInput) || 0, gt);
    const paid = round2(paidRaw);
    const status = paid + 0.005 >= gt ? "paid" : paid > 0 ? "partial" : "pending";
    const initPayments = paid > 0 ? [{ date: nowTimestamp(), amount: paid, note: "Initial payment", recordedBy: user.name }] : [];
    const pur = { id: newPurId(purchases), companyId: Number(compId), date: today(), status, paidAmount: paid, payments: initPayments, items: purItems, subtotal: sub, totalTax: tax, roundOff, total: gt, createdBy: user.name };
    setPurchases((p) => [...p, pur]);
    const compName = companies.find((c) => String(c.id) === String(compId))?.name;
    // Stock is NOT credited here any more. A purchase is the bill; the goods
    // arrive separately, and the batch is created when the line is marked
    // received (see receiveLine). Crediting on save is what made "pending
    // receipt" impossible to represent: a line could be marked not-arrived
    // while its quantity was already on the shelf and sellable.
    addActivity(`Purchase ${pur.id} created for ${compName}`, "purchase");
    showToast(`Purchase ${pur.id} created for ${compName}`, "success");
    setJustCreated({ title: "Purchase recorded", headline: pur.id, sub: compName, amount: fmtCurrency(pur.total) });
    setPaidAmountInput("");
    setPurchaseState({ view: "detail", compId: "", purItems: [], selected: pur });
  };

  /**
   * Mark purchase lines as physically arrived, and credit the stock.
   *
   * This is the ONLY place a purchase turns into stock. It is deliberately
   * one-way: receiving is an event, and un-receiving would mean removing
   * quantity that may already have been sold. Corrections go through the
   * stock adjustment on the Items page, which is the auditable path that
   * already exists.
   *
   * @param {string} purchaseId
   * @param {number|null} lineIndex  a single line, or null for every pending one
   */
  const receiveLines = (purchaseId, lineIndex = null) => {
    const pur = purchases.find((p) => p.id === purchaseId);
    if (!pur) return;
    const compName = companies.find((c) => String(c.id) === String(pur.companyId))?.name;
    const stamp = nowTimestamp();

    const toReceive = (pur.items || [])
      .map((l, i) => ({ l, i }))
      .filter(({ l, i }) => !lineReceived(l) && (lineIndex === null || i === lineIndex));
    if (toReceive.length === 0) return;

    setPurchases((prev) => prev.map((p) => p.id !== purchaseId ? p : {
      ...p,
      items: p.items.map((l, i) =>
        toReceive.some((t) => t.i === i) ? { ...l, received: true, receivedAt: stamp } : l),
    }));

    // Exactly the side effect that used to run on save, moved to here and
    // nothing more. Purchase lines reference PURCHASE items, which are a
    // separate list from the sales items — crediting `items[].stock` from
    // here would add quantity to whichever sales item happened to share the
    // id. The batch is, and always was, the record of goods arriving.
    toReceive.forEach(({ l }) => {
      createBatch(l.itemId, {
        batchNumber: l.batchNumber || undefined,
        quantity: l.qty,
        purchasePrice: l.price,
        expiryDate: l.expiryDate || null,
        supplier: compName || "",
        purchaseDate: pur.date || today(),
        notes: `Received against purchase ${pur.id}`,
      }).catch((err) => console.error("Batch create failed:", err));
    });

    const n = toReceive.length;
    addActivity(`${n} line${n === 1 ? "" : "s"} received against ${pur.id}`, "purchase");
    showToast(`${n} line${n === 1 ? "" : "s"} received — stock updated`, "success");
  };

  const recordPayment = (purchaseId, amount, method = "cash", note = "") => {
    const amt = Number(amount);
    if (!isFinite(amt) || amt <= 0) {
      showToast("Invalid payment amount", "error");
      return;
    }
    const target = purchases.find((p) => p.id === purchaseId);
    if (!target) {
      showToast("Purchase not found", "error");
      return;
    }
    const balance = Math.max(0, target.total - (target.paidAmount || 0));
    if (balance <= 0) {
      showToast("Already fully paid", "info");
      return;
    }
    // Cap at remaining balance so an over-entered amount can't create a negative balance
    const safeAmt = Math.min(amt, balance);

    setPurchases((prev) => prev.map((inv) => {
      if (inv.id !== purchaseId) return inv;
      // Round to 2 decimals to avoid float-precision "99.99 ≠ 100" misclassifying as partial
      const newPaid = Math.round(((inv.paidAmount || 0) + safeAmt) * 100) / 100;
      const newStatus = newPaid + 0.005 >= inv.total ? "paid" : newPaid > 0 ? "partial" : "pending";
      const newPayment = {
        date: nowTimestamp(),
        amount: safeAmt,
        method,
        note: (note || "").trim() || "Payment made",
        recordedBy: user.name,
      };
      const updated = { ...inv, paidAmount: newPaid, status: newStatus, payments: [...(inv.payments || []), newPayment] };
      setPurchaseState((s) => s.selected?.id === purchaseId ? { ...s, selected: updated } : s);
      addActivity(`Payment ₹${safeAmt.toLocaleString("en-IN")} (${method.toUpperCase()}) made for ${purchaseId}`, "purchase");
      return updated;
    }));
    showToast(`Payment ₹${safeAmt.toLocaleString("en-IN")} recorded`, "success");
    const pur = purchases.find((x) => x.id === purchaseId);
    const left = pur ? Math.max(0, Number(pur.total || 0) - (Number(pur.paidAmount || 0) + safeAmt)) : null;
    setJustCreated({
      title: "Payment made",
      headline: fmtCurrency(safeAmt),
      sub: purchaseId,
      amount: left !== null ? (left > 0 ? `${fmtCurrency(left)} still owed` : "Fully settled") : undefined,
    });
  };

  // Purchases had no format choice at all. A GST layout matters here for a
  // different reason than on an invoice: this is the document that evidences
  // input tax credit, so the per-line CGST/SGST split and the supplier's
  // GSTIN need to be on the face of it.
  const [purchaseFormat, setPurchaseFormat] = useState("simple"); // "simple" | "gst"

  const printPurchase = () => window.print();

  // ── Export / share ──────────────────────────────────────────────────────────
  // The purchase share is addressed to the supplier and framed around what is
  // still owed to them, which is what a store actually sends.
  const [sharing, setSharing] = useState(false);

  const downloadPurchasePdf = async (pur) => {
    if (sharing) return;
    setSharing(true);
    try {
      const res = await exportPdf(pdfFileName("Purchase", pur.id));
      if (res?.viaPrintDialog) showToast("Choose 'Save as PDF' in the print dialog", "info");
      else if (res?.success) showToast(`Saved ${res.filePath.split(/[\\/]/).pop()}`, "success");
      else if (!res?.canceled) showToast(res?.error || "Could not save the PDF", "error");
    } finally { setSharing(false); }
  };

  // Row-level share / download, same constraint as invoices: the PDF is a
  // render of the window through the print stylesheet, so the document has to
  // be on screen first.
  const [pendingDocAction, setPendingDocAction] = useState(null);
  // Held in a ref, not cleaned up by the effect that sets it: clearing
  // pendingDocAction re-runs that effect, and an effect-scoped cleanup would
  // cancel the timer it had only just scheduled.
  const docActionTimer = useRef(null);
  useEffect(() => () => clearTimeout(docActionTimer.current), []);

  const rowDocAction = (pur, kind) => {
    setPendingDocAction({ id: pur.id, kind });
    setPurchaseState((st) => ({ ...st, view: "detail", selected: pur }));
  };

  const sharePurchaseWhatsApp = async (pur) => {
    if (sharing) return;
    const comp = companies.find((c) => String(c.id) === String(pur.companyId));
    if (!comp?.phone) showToast("No supplier phone on file — pick the contact in WhatsApp", "warning");
    setSharing(true);
    try {
      const pdf = await shareViaWhatsApp({
        phone: comp?.phone,
        message: buildPurchaseMessage(pur, { storeName: storeInfo?.name, company: comp }),
        suggestedName: pdfFileName("Purchase", pur.id),
      });
      // Three different outcomes, and saying the wrong one wastes the moment
      // the chat is open: the file is on the clipboard, or it is saved and
      // showing in a folder, or there is no PDF and only the summary went.
      showToast(
        pdf?.clipboard
          ? `Purchase PDF copied — press ${pasteShortcut()} in the chat to attach it`
          : pdf?.success
            ? "PDF saved and WhatsApp opened — drag the file into the chat"
            : "WhatsApp opened with the purchase summary",
        "success"
      );
    } finally { setSharing(false); }
  };

  useEffect(() => {
    if (!pendingDocAction || view !== "detail" || String(selected?.id) !== String(pendingDocAction.id)) return;
    const { kind } = pendingDocAction;
    setPendingDocAction(null);
    // useEffect already runs after the DOM is committed, so the document node
    // exists by now. A timeout (not requestAnimationFrame) because Electron
    // throttles rAF in an unfocused or occluded window — the callback simply
    // never fires and the export silently does nothing.
    clearTimeout(docActionTimer.current);
    docActionTimer.current = setTimeout(() => {
      if (kind === "pdf") downloadPurchasePdf(selected);
      else sharePurchaseWhatsApp(selected);
    }, 60);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingDocAction, view, selected]);

  const [deleteConfirm, setDeleteConfirm] = useState(null);
  const deletePurchase = (inv) => {
    setPurchases((prev) => prev.filter((i) => i.id !== inv.id));
    addActivity(`Purchase ${inv.id} deleted by ${user.name}`, "purchase");
    showToast(`Purchase ${inv.id} deleted`, "warning");
    if (selected?.id === inv.id) setPurchaseState((s) => ({ ...s, view: "list", selected: null }));
    setDeleteConfirm(null);
  };

  // ── Create Purchase View ──
  if (view === "create") {
    return withOverlay(
      <div className="space-y-5">
        <div className="flex items-center gap-3">
          <button onClick={() => setView("list")} className="text-emerald-500/50 hover:text-emerald-300 font-semibold text-sm px-3 py-1.5 rounded-lg hover:bg-emerald-900/40">← Back</button>
          <h1 className="text-2xl font-bold page-title flex items-center gap-2">
            <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-emerald-400">
              <circle cx="9" cy="21" r="1"></circle>
              <circle cx="20" cy="21" r="1"></circle>
              <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path>
            </svg>
            Create Purchase
          </h1>
        </div>
        <div className="card p-6 space-y-5">
          <CompanyCombobox companies={companies} value={compId} onChange={setCompId} onAddCompany={handleAddCompany} />
          {compId && (() => { const c = companies.find((x) => x.id === compId); return c ? <div className="text-xs text-emerald-400 bg-emerald-900/20 p-3 rounded-xl border border-emerald-700/20">📍 {c.address}{c.gstin ? ` · GSTIN: ${c.gstin}` : ""}</div> : null; })()}
          <div className="border-t border-emerald-800/30 pt-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-emerald-200">
                Add Items
                {purItems.length > 0 && (
                  <span className="ml-2 text-xs font-semibold text-emerald-500/60 tabular-nums">
                    {purItems.length} {purItems.length === 1 ? "line" : "lines"}
                  </span>
                )}
              </h3>
              <Btn variant="outline" size="sm" onClick={() => { setNewItemForm({ ...BLANK_ITEM(), category: safePurchaseCategories[0] || "" }); setShowAddItem(true); }}>+ New Item</Btn>
            </div>
            {(purchaseItems || []).length === 0 && <div className="text-xs text-amber-400 bg-amber-900/20 px-3 py-2 rounded-xl border border-amber-700/20 mb-3">No purchase items yet. Click "+ New Item" to add your first purchase item.</div>}
            <div className="flex flex-wrap gap-2 mb-2">
              <PurchaseItemCombobox items={purchaseItems || []} value={addItemId} onChange={(v) => { setAddItemId(v); setLineError(""); const it = (purchaseItems || []).find((i) => String(i.id) === String(v)); if (it) { setAddPurPrice(String(it.price)); setAddPurName(it.name); } else { setAddPurPrice(""); setAddPurName(""); } }} />
              <input type="text" value={addPurName} onChange={(e) => { setAddPurName(e.target.value); setLineError(""); }} className="flex-1 min-w-[140px] border border-emerald-700/30 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 bg-emerald-900/20" placeholder="Purchase Item Name" />
              <div className="w-28 flex flex-col">
                <input type="number" min={0} step="0.01" value={addPurPrice} onChange={(e) => { setAddPurPrice(e.target.value); setLineError(""); }} className="w-full flex-1 min-h-0 border border-emerald-700/30 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 bg-emerald-900/20" placeholder="Purchase ₹" />
                {(() => {
                  const it = (purchaseItems || []).find((i) => String(i.id) === String(addItemId));
                  if (!it || gstRate(it.cgst, it.sgst) <= 0) return null;
                  const split = splitInclusive(addPurPrice, it.cgst, it.sgst);
                  return (
                    <>
                      <label className="flex items-center gap-1 mt-1 cursor-pointer select-none">
                        <input type="checkbox" checked={addPurPriceIncl} onChange={(e) => setAddPurPriceIncl(e.target.checked)} className="accent-emerald-500 w-3 h-3" />
                        <span className="text-[10px] text-emerald-500/60">incl. GST</span>
                      </label>
                      {addPurPriceIncl && (
                        <div className="text-[10px] text-emerald-500/60 mt-0.5 leading-tight">
                          base {fmtCurrency(split.base)}<br />
                          C {fmtCurrency(split.cgst)} · S {fmtCurrency(split.sgst)}
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
              <input type="number" min={1} value={addQty} onChange={(e) => { setAddQty(e.target.value); setLineError(""); }} className="w-24 border border-emerald-700/30 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 bg-emerald-900/20" placeholder="Qty" />
              <input type="text" value={addBatchNumber} onChange={(e) => setAddBatchNumber(e.target.value)} className="w-36 border border-emerald-700/30 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 bg-emerald-900/20" placeholder="Batch # (optional)" />
              <input type="date" value={addExpiryDate} onChange={(e) => setAddExpiryDate(e.target.value)} className="w-40 border border-emerald-700/30 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 bg-emerald-900/20" placeholder="Expiry" />
              <Btn onClick={addLine} disabled={!addItemId}>Add</Btn>
            </div>
            {addItemId && (() => { const it = (purchaseItems || []).find((i) => String(i.id) === String(addItemId)); return it ? <div className="text-xs text-emerald-500/60 mb-2 bg-emerald-900/20 px-3 py-1.5 rounded-lg border border-emerald-700/20">Default Price: <strong>{fmtCurrency(it.price)}</strong>{addPurName !== it.name ? <span className="ml-2 text-amber-400">Name changed from "{it.name}"</span> : ""}{addPurPrice !== "" && Number(addPurPrice) !== it.price ? <span className="ml-2 text-amber-400">Price differs from default</span> : ""}</div> : null; })()}
            {lineError && <div className="flex items-center gap-2 bg-red-900/20 border border-red-800/30 text-red-400 text-xs font-semibold px-3 py-2 rounded-xl mb-3">⚠️ {lineError}</div>}
            {purItems.length > 0 && (
              // Bounded and numbered, the same as the invoice item table —
              // a long purchase otherwise pushes the totals and Create Purchase
              // below the fold. The sticky header anchors to this scroller.
              <div className="card overflow-hidden mb-4">
                <div className="max-h-[26rem] overflow-y-auto">
                <table className="w-full text-sm">
                  <thead className="thead-sticky"><tr>{["#", "Item", "Qty", "Price", "Disc%", "Base", "Tax", "Total", ""].map((h) => <th key={h} className={`px-3 py-2 text-xs font-bold text-emerald-500/50 ${h === "#" ? "w-10 text-center" : "text-left"}`}>{h}</th>)}</tr></thead>
                  <tbody className="divide-y divide-emerald-800/30">
                    {purItems.map((l, i) => (
                      <tr key={i}>
                        <td className="px-3 py-2.5 text-center text-xs font-semibold text-emerald-500/50 tabular-nums">{i + 1}</td>
                        <td className="px-3 py-2.5">{l.name}</td>
                        <td className="px-3 py-2.5">{l.qty}</td>
                        <td className="px-3 py-2.5">{fmtCurrency(l.price)}</td>
                        <td className="px-3 py-2.5">{l.discount}%</td>
                        <td className="px-3 py-2.5">{fmtCurrency(lineBaseR(l))}</td>
                        <td className="px-3 py-2.5 text-xs text-emerald-500/50">C:{l.cgst}%+S:{l.sgst}%</td>
                        <td className="px-3 py-2.5 font-bold text-emerald-400">{fmtCurrency(lineTotalR(l))}</td>
                        <td className="px-3 py-2.5"><button onClick={() => removeLine(i)} className="text-red-400 hover:text-red-400">✕</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              </div>
            )}
            <div className="flex items-start justify-between gap-6 flex-wrap">
              <div className="flex-1 min-w-56 space-y-2">
                <label className="block text-xs font-semibold text-emerald-400/70 uppercase tracking-wide">Amount Paid (₹)</label>
                <input type="number" min={0} max={grandTotal} value={paidAmountInput} onChange={(e) => setPaidAmountInput(e.target.value)}
                  className="w-full border border-emerald-700/30 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 bg-emerald-900/30"
                  placeholder="0 — leave blank for unpaid" />
                {(() => {
                  const paid = Number(paidAmountInput) || 0;
                  if (!paidAmountInput) return <p className="text-xs text-emerald-500/50">No payment entered → status: <strong>Pending</strong></p>;
                  if (paid >= grandTotal) return <p className="text-xs text-emerald-600 font-semibold">✓ Fully paid → status: <strong>Paid</strong></p>;
                  return <p className="text-xs text-amber-400 font-semibold">Partial — Balance due: <strong>{fmtCurrency(grandTotal - paid)}</strong> → status: <strong>Partial</strong></p>;
                })()}
              </div>
              <div className="px-5 py-4 rounded-xl border border-emerald-700/30 space-y-1 text-sm min-w-52" style={{ background: "linear-gradient(135deg,rgba(16,185,129,.08),rgba(99,102,241,.06))" }}>
                <div className="flex justify-between text-emerald-400/70"><span>Subtotal</span><span>{fmtCurrency(subtotal)}</span></div>
                <div className="flex justify-between text-emerald-400/70"><span>Tax (CGST+SGST)</span><span>{fmtCurrency(totalTax)}</span></div>
                {roundOff !== 0 && (
                  <div className="flex justify-between text-emerald-500/60"><span>Round Off</span><span>{roundOff > 0 ? "+" : "−"}{fmtCurrency(Math.abs(roundOff))}</span></div>
                )}
                <div className="flex justify-between font-bold text-base border-t border-emerald-700/30 pt-2 page-title"><span>Grand Total</span><span>{fmtCurrency(grandTotal)}</span></div>
              </div>
            </div>
          </div>
          <div className="flex justify-center gap-2 pt-2"><Btn onClick={savePurchase} disabled={!compId || purItems.length === 0}>Create Purchase</Btn><Btn variant="secondary" onClick={() => setView("list")}>Cancel</Btn></div>
        </div>
        {/* Add New Purchase Item Modal */}
        {showAddItem && (
          <Modal title="+ Add New Purchase Item" onClose={() => setShowAddItem(false)}>
            <div className="space-y-3">
              <div className="text-xs text-cyan-400 bg-cyan-900/20 px-3 py-2 rounded-xl border border-cyan-700/20 mb-1">This item will be saved to Purchase Items only. It will NOT appear in Sales/Invoice items.</div>
              <Input label="Item Name *" value={newItemForm.name} onChange={(e) => setNewItemForm((p) => ({ ...p, name: e.target.value }))} placeholder="Purchase item name" />
              <CategoryField value={newItemForm.category} onChange={pickPurchaseCategory} categories={safePurchaseCategories} onAddCategory={onAddPurchaseCategory} categoryGst={categoryGst} setCategoryGst={setCategoryGst} label="Category" />
              <div className="grid grid-cols-2 gap-3 items-start">
                <InclusivePriceField label="Purchase Price (₹)" value={newItemForm.price} onChange={(v) => setNewItemForm((p) => ({ ...p, price: v }))} cgst={newItemForm.cgst} sgst={newItemForm.sgst} alwaysInclusive />
                <Input label="Discount %" type="number" value={newItemForm.discount} onChange={(e) => setNewItemForm((p) => ({ ...p, discount: e.target.value }))} placeholder="0" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Input label="CGST %" type="number" value={newItemForm.cgst} onChange={(e) => setNewItemForm((p) => ({ ...p, cgst: e.target.value }))} placeholder="0" />
                <Input label="SGST %" type="number" value={newItemForm.sgst} onChange={(e) => setNewItemForm((p) => ({ ...p, sgst: e.target.value }))} placeholder="0" />
              </div>
              <div className="modal-footer flex gap-2"><Btn onClick={saveNewItem} disabled={!newItemForm.name.trim()}>Save Item</Btn><Btn variant="secondary" onClick={() => setShowAddItem(false)}>Cancel</Btn></div>
            </div>
          </Modal>
        )}
      </div>
    );
  }

  // ── Purchase Detail View ──
  if (view === "detail" && selected) {
    const liveInv = purchases.find((inv) => inv.id === selected.id) || selected;
    const sel = liveInv;
    const comp = sel.companyId != null ? companies.find((c) => String(c.id) === String(sel.companyId)) : null;
    const { subtotal: dSubtotal, cgst: dCgst, sgst: dSgst, totalTax: dTax, payable: dTotal, roundOff: dRoundOff } = documentFigures(sel);
    return withOverlay(
      <div className="space-y-5">
        {/* Same as the invoice detail toolbar: wraps as a row rather than
            crushing its own controls at a narrow window. */}
        <div className="doc-toolbar flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button onClick={() => setView("list")} className="shrink-0 whitespace-nowrap text-emerald-500/50 hover:text-emerald-300 font-semibold text-sm px-3 py-1.5 rounded-lg hover:bg-emerald-900/40">← Back</button>
            <h1 className="text-xl font-bold text-emerald-100 whitespace-nowrap truncate">Purchase {sel.id}</h1>
            <Badge color={sel.status === "paid" ? "green" : sel.status === "partial" ? "yellow" : "red"}>{sel.status}</Badge>
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            <div className="flex rounded-lg border border-emerald-700/30 overflow-hidden no-print">
              <button onClick={() => setPurchaseFormat("simple")}
                className={`px-3 py-1.5 text-xs font-semibold ${purchaseFormat === "simple" ? "bg-emerald-600 text-white" : "bg-emerald-900/30 text-emerald-400"}`}>
                Simple
              </button>
              <button onClick={() => setPurchaseFormat("gst")}
                className={`px-3 py-1.5 text-xs font-semibold ${purchaseFormat === "gst" ? "bg-emerald-600 text-white" : "bg-emerald-900/30 text-emerald-400"}`}>
                GST Purchase Bill
              </button>
            </div>
            {canEdit && <Btn variant="outline" size="sm" onClick={() => openEditInv(sel)}>✏️ Edit</Btn>}
            {canEdit && <button onClick={() => setDeleteConfirm(sel)} className="px-3 py-1.5 text-xs font-semibold rounded-xl text-red-400 border border-red-800/30 hover:bg-red-900/30 transition-colors">🗑 Delete</button>}
            <Btn variant="outline" size="sm" onClick={printPurchase}>🖨 Print</Btn>
            <Btn variant="outline" size="sm" disabled={sharing} onClick={() => downloadPurchasePdf(sel)}>⬇ Download PDF</Btn>
            <Btn size="sm" disabled={sharing} onClick={() => sharePurchaseWhatsApp(sel)}><Icon name="whatsapp" size={15} /> WhatsApp</Btn>
          </div>
        </div>
        {purchaseFormat === "simple" && (
        <div id="purchase-print" className="card p-8 max-w-3xl relative">
          <DocWatermark src={riceIcon} />
          <div className="doc-band flex items-start justify-between mb-6 pb-6 border-b border-emerald-800/30">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <div className="w-9 h-9 rounded-xl flex items-center justify-center text-white shadow-md icon-tile-sm" style={{ background: "linear-gradient(135deg,#059669,#4f46e5)" }}>🌾</div>
                <span className="doc-accent font-bold text-xl text-emerald-100">{storeInfo.name || "Agri Store"}</span>
              </div>
              {storeInfo.address && <p className="text-sm text-emerald-500/50">📍 {storeInfo.address}</p>}
              {storeInfo.phone && <p className="text-sm text-emerald-500/50">📞 {storeInfo.phone}</p>}
            </div>
            <div className="text-right">
              <p className="doc-accent text-2xl font-bold text-emerald-100">PURCHASE</p>
              <p className="text-sm text-emerald-500/50 font-mono mt-1">#{sel.id}</p>
              <p className="text-sm text-emerald-500/50">Date: {sel.date}</p>
              <div className="mt-2"><Badge color={sel.status === "paid" ? "green" : sel.status === "partial" ? "yellow" : "red"}>{sel.status}</Badge></div>
            </div>
          </div>
          <div className="mb-6 p-4 rounded-xl border border-emerald-700/20" style={{ background: "linear-gradient(135deg,rgba(16,185,129,.05),rgba(99,102,241,.03))" }}>
            <p className="text-xs font-bold text-emerald-500/50 uppercase tracking-wide mb-2">Purchased From</p>
            <p className="font-bold text-emerald-100">{comp?.name || sel.companyName || "Unknown"}</p>
            {comp?.address && <p className="text-sm text-emerald-400/70">{comp.address}</p>}
            {comp?.phone && <p className="text-sm text-emerald-400/70">📞 {comp.phone}</p>}
            {comp?.gstin && <p className="text-sm text-emerald-400/70">GSTIN: {comp.gstin}</p>}
          </div>
          <table className="w-full text-sm mb-6">
            <thead className="thead-sticky">
              <tr>{["Item", "Qty", "Price", "Disc", "CGST", "SGST", "Amount"].map((h) => <th key={h} className="text-left px-3 py-2.5 text-xs font-bold text-emerald-400/70 uppercase">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-emerald-800/30">
              {sel.items.map((l, i) => {
                const base = lineBaseR(l);
                const cgstAmt = lineCgst(l); const sgstAmt = lineSgst(l);
                return (
                  <tr key={i}>
                    <td className="px-3 py-3">{l.name}</td><td className="px-3 py-3">{l.qty}</td>
                    <td className="px-3 py-3">{fmtCurrency(l.price)}</td><td className="px-3 py-3">{l.discount}%</td>
                    <td className="px-3 py-3 text-xs">{l.cgst}%<br /><span className="text-emerald-500/50">{fmtCurrency(cgstAmt)}</span></td>
                    <td className="px-3 py-3 text-xs">{l.sgst}%<br /><span className="text-emerald-500/50">{fmtCurrency(sgstAmt)}</span></td>
                    <td className="px-3 py-3 font-bold">{fmtCurrency(base + cgstAmt + sgstAmt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="flex items-start justify-between gap-6 flex-wrap">
            {(() => {
              const paid = sel.paidAmount || 0;
              const balance = dTotal - paid;
              return (
                <div className="flex-1 min-w-48 p-4 rounded-xl border space-y-2 text-sm" style={{ background: "linear-gradient(135deg,rgba(251,191,36,.08),rgba(245,158,11,.05))", borderColor: "rgba(245,158,11,.25)" }}>
                  <p className="text-xs font-bold text-emerald-500/50 uppercase tracking-wide mb-1">Payment Summary</p>
                  <div className="flex justify-between text-emerald-300"><span>Total Amount</span><span className="font-bold">{fmtCurrency(dTotal)}</span></div>
                  <div className="flex justify-between text-emerald-400"><span>Amount Paid</span><span className="font-bold">{fmtCurrency(paid)}</span></div>
                  <div className={`flex justify-between font-bold text-base border-t pt-2 ${balance > 0 ? "text-red-400" : "text-emerald-400"}`} style={{ borderColor: "rgba(245,158,11,.2)" }}>
                    <span>Balance Due</span><span>{fmtCurrency(balance)}</span>
                  </div>
                  {balance > 0 && (
                    <button onClick={() => setPayModal(sel)} className="no-print mt-1 w-full py-2 rounded-xl text-xs font-bold text-white shadow-sm" style={{ background: "linear-gradient(135deg,#f59e0b,#d97706)" }}>
                      💵 Record Payment
                    </button>
                  )}
                </div>
              );
            })()}
            <div className="w-64 p-4 rounded-xl border border-emerald-700/30 space-y-2 text-sm" style={{ background: "linear-gradient(135deg,rgba(16,185,129,.07),rgba(99,102,241,.05))" }}>
              <div className="flex justify-between text-emerald-400/70"><span>Subtotal</span><span>{fmtCurrency(dSubtotal)}</span></div>
              <div className="flex justify-between text-emerald-400/70"><span>Tax (CGST+SGST)</span><span>{fmtCurrency(dTax)}</span></div>
              {dRoundOff !== 0 && (
                <div className="flex justify-between text-emerald-500/60"><span>Round Off</span><span>{dRoundOff > 0 ? "+" : "−"}{fmtCurrency(Math.abs(dRoundOff))}</span></div>
              )}
              <div className="flex justify-between font-bold text-base border-t border-emerald-700/30 pt-2 page-title"><span>Total</span><span>{fmtCurrency(dTotal)}</span></div>
            </div>
          </div>
          <PaidStamp storeName={storeInfo?.name} total={dTotal} paid={sel.paidAmount || 0} date={sel.date} label="SETTLED" />
          <ThankYouNote storeName={storeInfo?.name} />

          {/* ── Goods receipt (no-print) ──
              Kept off the printed bill: the bill is what the supplier issued,
              and what has physically turned up is our own record against it.
              This is the only place a purchase becomes stock. */}
          {(() => {
            const r = receiptStatus(sel);
            if (r.total === 0) return null;
            return (
              <div className="mt-6 no-print">
                <div className="flex items-center justify-between gap-3 flex-wrap mb-2">
                  <p className="text-xs font-bold text-emerald-500/50 uppercase tracking-wide">
                    📦 Goods receipt
                    <span className="ml-2 normal-case font-semibold">
                      {r.complete ? "all received" : `${r.pending} of ${r.total} still to arrive`}
                    </span>
                  </p>
                  {canEdit && r.pending > 0 && (
                    <Btn size="sm" onClick={() => receiveLines(sel.id)}>
                      Receive all {r.pending} line{r.pending === 1 ? "" : "s"}
                    </Btn>
                  )}
                </div>
                <div className="rounded-xl border border-emerald-700/30 overflow-hidden">
                  <table className="w-full text-xs">
                    <thead style={{ background: "rgba(16,185,129,.08)" }}>
                      <tr>{["Item", "Qty", "Status", ""].map((h) => (
                        <th key={h} className="px-3 py-2 text-left text-emerald-500/60 uppercase font-bold">{h}</th>
                      ))}</tr>
                    </thead>
                    <tbody className="divide-y divide-emerald-800/30">
                      {(sel.items || []).map((l, i) => {
                        const got = lineReceived(l);
                        return (
                          <tr key={i}>
                            <td className="px-3 py-2 text-emerald-200">{l.name}</td>
                            <td className="px-3 py-2 text-emerald-300 tabular">{l.qty}</td>
                            <td className="px-3 py-2">
                              {got
                                ? <Badge color="green">✓ received{l.receivedAt ? ` · ${fmtDate(l.receivedAt)}` : ""}</Badge>
                                : <Badge color="yellow">🚚 awaiting delivery</Badge>}
                            </td>
                            <td className="px-3 py-2 text-right">
                              {canEdit && !got && (
                                <Btn size="sm" variant="outline" onClick={() => receiveLines(sel.id, i)}>Mark received</Btn>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <p className="text-[11px] t-muted mt-2">
                  Receiving a line adds its quantity to stock. It is one-way on purpose —
                  to correct a mistake, adjust the stock on the Items page, which keeps the
                  change in the activity log.
                </p>
              </div>
            );
          })()}

          {(sel.payments || []).length > 0 && (
            <div className="mt-6 no-print">
              <p className="text-xs font-bold text-emerald-500/50 uppercase tracking-wide mb-3">💳 Payment History</p>
              <div className="rounded-xl border border-emerald-700/30 overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="thead-sticky">
                    <tr>{["#", "Date", "Method", "Amount", "Note", "Recorded By"].map((h) => <th key={h} className="text-left px-4 py-2.5 text-xs font-bold text-emerald-400/70 uppercase">{h}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-emerald-800/30">
                    {(sel.payments || []).map((p, i) => (
                      <tr key={i} className="hover:bg-emerald-800/20">
                        <td className="px-4 py-2.5 text-emerald-500/50 text-xs">{i + 1}</td>
                        <td className="px-4 py-2.5 text-emerald-300">{fmtDateTime(p.date)}</td>
                        <td className="px-4 py-2.5">
                          <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${p.method === "upi" ? "bg-purple-900/30 text-purple-400" : "bg-emerald-900/30 text-emerald-400"}`}>
                            {p.method === "upi" ? "📱 UPI" : "💵 Cash"}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 font-bold text-emerald-400">{fmtCurrency(p.amount)}</td>
                        <td className="px-4 py-2.5 text-emerald-500/50 text-xs">{p.note || "—"}</td>
                        <td className="px-4 py-2.5 text-emerald-400/70 text-xs">{p.recordedBy || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          <div className="mt-8 pt-4 border-t border-emerald-800/30 text-xs text-emerald-500/50">Created by {sel.createdBy} · {sel.date}</div>
        </div>
        )}

        {/* ── GST PURCHASE BILL ──────────────────────────────────────────────
            The input-tax-credit record. Same printed palette as the GST tax
            invoice (DOC_* below) so a store's paperwork looks like one set,
            but headed PURCHASE BILL and addressed from the supplier. */}
        {purchaseFormat === "gst" && (
          <div id="purchase-print" className="relative bg-white max-w-4xl mx-auto shadow-lg" style={{ fontFamily: "Inter, Arial, sans-serif", color: PDOC.ink }}>
            <DocWatermark src={riceIcon} />
            <div className="doc-band px-6 py-5 flex items-start justify-between" style={{ background: `linear-gradient(135deg, ${PDOC.brand}, ${PDOC.brandDeep})`, color: "#fff" }}>
              <div className="min-w-0">
                <div className="text-xl font-bold leading-tight truncate">{storeInfo.name || "Agri Store"}</div>
                {storeInfo.address && <div className="text-xs opacity-80 mt-0.5">{storeInfo.address}</div>}
                <div className="text-xs opacity-80">{[storeInfo.phone, storeInfo.gstNo && `GSTIN: ${storeInfo.gstNo}`].filter(Boolean).join("  ·  ")}</div>
              </div>
              <div className="text-right flex-shrink-0 ml-6">
                <div className="text-lg font-bold tracking-wide">PURCHASE BILL</div>
                <div className="text-[10px] opacity-75">(Input Tax Credit record)</div>
                <div className="mt-2 text-2xl font-bold tabular">{fmtCurrency(dTotal)}</div>
                {(() => {
                  const st = PSTATUS[sel.status] || PSTATUS.pending;
                  return <span className="doc-status inline-block mt-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wide"
                    style={{ background: st.bg, color: st.fg }}>{st.label}</span>;
                })()}
              </div>
            </div>

            <div className="p-6">
              <div className="grid grid-cols-2 gap-4 mb-4 text-xs">
                <div className="p-3 rounded-lg" style={{ background: PDOC.tintA, border: `1px solid ${PDOC.line}` }}>
                  <p className="doc-accent font-bold text-sm mb-1">SUPPLIER</p>
                  <p className="font-bold">{comp?.name || "—"}</p>
                  {comp?.address && <p>{comp.address}</p>}
                  {comp?.phone && <p>Phone: {comp.phone}</p>}
                  {comp?.gstin && <p><strong>GSTIN:</strong> {comp.gstin}</p>}
                </div>
                <div className="p-3 rounded-lg" style={{ background: PDOC.tintB, border: `1px solid ${PDOC.line}` }}>
                  <p className="doc-accent font-bold text-sm mb-1">BILL TO</p>
                  <p className="font-bold">{storeInfo.name || "Agri Store"}</p>
                  {storeInfo.address && <p>{storeInfo.address}</p>}
                  {storeInfo.gstNo && <p><strong>GSTIN:</strong> {storeInfo.gstNo}</p>}
                </div>
              </div>

              <div className="grid grid-cols-3 mb-4 text-xs rounded-lg overflow-hidden" style={{ border: `1px solid ${PDOC.line}` }}>
                {[["Purchase No.", sel.id], ["Date", fmtDate(sel.date)], ["Payment Status", sel.status]].map(([k, v], i) => (
                  <div key={k} className="p-2" style={{ borderRight: i < 2 ? `1px solid ${PDOC.line}` : "none", background: i % 2 ? "#fff" : PDOC.tintB }}>
                    <p className="doc-muted">{k}</p>
                    <p className="font-bold">{v}</p>
                  </div>
                ))}
              </div>

              <table className="w-full text-xs mb-4 border-collapse rounded-lg overflow-hidden" style={{ border: `1px solid ${PDOC.line}` }}>
                <thead>
                  <tr style={{ background: PDOC.brand, color: "#fff" }}>
                    {["S.No", "Description", "Qty", "Rate", "Disc%", "Taxable", "CGST%", "CGST", "SGST%", "SGST", "Total"].map((h, i, arr) => (
                      <th key={h} className={`p-2 font-semibold ${["Rate","Taxable","CGST","SGST","Total"].includes(h) ? "text-right" : h === "Description" ? "text-left" : "text-center"}`}
                        style={{ borderRight: i < arr.length - 1 ? "1px solid rgba(255,255,255,.22)" : "none" }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sel.items.map((l, i) => {
                    const cell = { borderTop: `1px solid ${PDOC.line}` };
                    return (
                      <tr key={i} style={{ background: i % 2 ? PDOC.tintB : "#fff" }}>
                        <td className="p-2 text-center" style={cell}>{i + 1}</td>
                        <td className="p-2 font-medium" style={cell}>{l.name}</td>
                        <td className="p-2 text-center" style={cell}>{l.qty}</td>
                        <td className="p-2 text-right tabular" style={cell}>₹{Number(l.price || 0).toFixed(2)}</td>
                        <td className="doc-muted p-2 text-center" style={cell}>{l.discount}%</td>
                        <td className="p-2 text-right tabular" style={cell}>₹{lineBaseR(l).toFixed(2)}</td>
                        <td className="doc-muted p-2 text-center" style={cell}>{l.cgst}%</td>
                        <td className="p-2 text-right tabular" style={cell}>₹{lineCgst(l).toFixed(2)}</td>
                        <td className="doc-muted p-2 text-center" style={cell}>{l.sgst}%</td>
                        <td className="p-2 text-right tabular" style={cell}>₹{lineSgst(l).toFixed(2)}</td>
                        <td className="p-2 text-right font-bold tabular" style={cell}>₹{lineTotalR(l).toFixed(2)}</td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr style={{ background: PDOC.tintA, color: PDOC.accentInk }}>
                    <td colSpan="5" className="p-2 text-right font-bold" style={{ borderTop: `2px solid ${PDOC.brand}` }}>Total</td>
                    <td className="p-2 text-right font-bold tabular" style={{ borderTop: `2px solid ${PDOC.brand}` }}>₹{dSubtotal.toFixed(2)}</td>
                    <td className="p-2" style={{ borderTop: `2px solid ${PDOC.brand}` }}></td>
                    <td className="p-2 text-right font-bold tabular" style={{ borderTop: `2px solid ${PDOC.brand}` }}>₹{dCgst.toFixed(2)}</td>
                    <td className="p-2" style={{ borderTop: `2px solid ${PDOC.brand}` }}></td>
                    <td className="p-2 text-right font-bold tabular" style={{ borderTop: `2px solid ${PDOC.brand}` }}>₹{dSgst.toFixed(2)}</td>
                    <td className="p-2 text-right font-bold tabular" style={{ borderTop: `2px solid ${PDOC.brand}` }}>₹{dTotal.toFixed(2)}</td>
                  </tr>
                </tfoot>
              </table>

              {dRoundOff !== 0 && (
                <div className="flex justify-end mb-3">
                  <div className="flex gap-8 text-xs px-3 py-2 rounded-lg" style={{ background: PDOC.tintB, border: `1px solid ${PDOC.line}` }}>
                    <span className="doc-muted">Round Off</span>
                    <span className="font-semibold tabular">{dRoundOff > 0 ? "+" : "−"}₹{Math.abs(dRoundOff).toFixed(2)}</span>
                  </div>
                </div>
              )}

              <div className="p-3 mb-4 rounded-lg" style={{ background: PDOC.tintA, borderLeft: `4px solid ${PDOC.brand}` }}>
                <p className="text-xs"><strong className="doc-accent">Amount in Words:</strong> {amountInWords(dTotal)}</p>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs">
                <div className="p-3 rounded-lg" style={{ background: PDOC.tintB, border: `1px solid ${PDOC.line}` }}>
                  <p className="doc-accent font-bold mb-1">PAYMENT</p>
                  <p>Total: ₹{dTotal.toFixed(2)}</p>
                  <p>Paid: ₹{Number(sel.paidAmount || 0).toFixed(2)}</p>
                  <p className="font-bold">Balance: ₹{(dTotal - Number(sel.paidAmount || 0)).toFixed(2)}</p>
                </div>
                <div className="p-3 rounded-lg" style={{ background: PDOC.tintB, border: `1px solid ${PDOC.line}` }}>
                  <p className="doc-accent font-bold mb-1">INPUT TAX CREDIT</p>
                  <p>CGST: ₹{dCgst.toFixed(2)}</p>
                  <p>SGST: ₹{dSgst.toFixed(2)}</p>
                  <p className="font-bold">Total ITC: ₹{dTax.toFixed(2)}</p>
                </div>
              </div>

              <div className="mt-6 pt-3 text-xs doc-muted" style={{ borderTop: `1px solid ${PDOC.line}` }}>
                Recorded by {sel.createdBy} · {sel.date}
              </div>

              <PaidStamp storeName={storeInfo?.name} total={dTotal} paid={sel.paidAmount || 0} date={sel.date} label="SETTLED" />
              <ThankYouNote storeName={storeInfo?.name} />
            </div>
          </div>
        )}

        {payModal && <RecordPaymentModal invoice={payModal} onRecord={recordPayment} onClose={() => setPayModal(null)} />}
        {deleteConfirm && (
          <Modal title="🗑 Delete Purchase" onClose={() => setDeleteConfirm(null)}>
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-red-900/20 border border-red-800/30">
                <p className="text-sm text-red-300 font-semibold mb-2">Are you sure you want to delete Purchase #{deleteConfirm.id}?</p>
                <p className="text-xs text-red-400/70">This will permanently remove this purchase record.</p>
              </div>
              <div className="flex gap-2 justify-end">
                <Btn variant="secondary" size="sm" onClick={() => setDeleteConfirm(null)}>Cancel</Btn>
                <button onClick={() => deletePurchase(deleteConfirm)} className="px-4 py-2 text-sm font-bold rounded-xl text-white bg-red-600 hover:bg-red-700 transition-colors shadow-md">Yes, Delete Purchase</button>
              </div>
            </div>
          </Modal>
        )}
      </div>
    );
  }

  // ── Purchase Items Management View ──
  if (view === "manage-items") {
    const [itemSearch, setItemSearchState] = [purSearch, setPurSearch];
    const allPurItems = purchaseItems || [];
    const qItems = itemSearch.toLowerCase().trim();
    const filteredItems = qItems ? allPurItems.filter((i) => (i.name || "").toLowerCase().includes(qItems) || (i.category || "").toLowerCase().includes(qItems)) : allPurItems;
    return withOverlay(
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button onClick={() => setView("list")} className="text-emerald-500/50 hover:text-emerald-300 font-semibold text-sm px-3 py-1.5 rounded-lg hover:bg-emerald-900/40">← Back</button>
            <h1 className="text-2xl font-bold page-title flex items-center gap-2">
              <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-emerald-400">
                <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"></path>
                <line x1="3" y1="6" x2="21" y2="6"></line>
                <path d="M16 10a4 4 0 0 1-8 0"></path>
              </svg>
              Purchase Items
            </h1>
          </div>
          <div className="flex gap-2">
            <Btn variant="outline" size="sm" onClick={() => setShowPurCatManager(true)}>🏷 Manage Categories</Btn>
            <Btn size="sm" onClick={() => { setNewItemForm({ ...BLANK_ITEM(), category: safePurchaseCategories[0] || "" }); setShowAddItem(true); }}>+ New Purchase Item</Btn>
          </div>
        </div>
        <div className="text-xs text-cyan-400 bg-cyan-900/20 px-3 py-2 rounded-xl border border-cyan-700/20">These items are independent from Sales items. Changes here do NOT affect your Sales/Invoice item list.</div>
        <input className="w-full border border-emerald-700/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40 bg-emerald-900/30 shadow-sm" placeholder="Search purchase items…" value={itemSearch} onChange={(e) => setItemSearchState(e.target.value)} />
        <div className="card overflow-hidden">
          <div className="section-header"><h3 className="text-sm font-semibold text-emerald-300">{filteredItems.length} purchase item{filteredItems.length !== 1 ? "s" : ""}</h3></div>
          <table className="w-full text-sm">
            <thead className="thead-sticky"><tr>{["Name", "Category", "Price", "Disc%", "CGST%", "SGST%", "Actions"].map((h) => <th key={h} className="text-left px-4 py-3 text-xs font-bold text-emerald-500/50 uppercase">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-emerald-800/30">
              {filteredItems.map((item) => (
                <tr key={item.id} className="hover:bg-emerald-800/20">
                  <td className="px-4 py-3 font-semibold text-emerald-100">{item.name}</td>
                  <td className="px-4 py-3 text-emerald-400/70">{item.category || "—"}</td>
                  <td className="px-4 py-3 font-bold text-emerald-400">{fmtCurrency(item.price)}</td>
                  <td className="px-4 py-3">{item.discount || 0}%</td>
                  <td className="px-4 py-3">{item.cgst || 0}%</td>
                  <td className="px-4 py-3">{item.sgst || 0}%</td>
                  <td className="px-4 py-3">
                    <div className="flex gap-1.5">
                      <Btn size="sm" variant="outline" onClick={() => { setEditPurItem(item); setEditPurItemForm({ name: item.name, category: item.category || "", price: String(item.price), discount: String(item.discount || 0), cgst: String(item.cgst || 0), sgst: String(item.sgst || 0) }); }}>✏️ Edit</Btn>
                      {canEdit && <button onClick={() => { if (confirm(`Delete purchase item "${item.name}"?`)) { setPurchaseItems((p) => (p || []).filter((i) => i.id !== item.id)); addActivity(`Purchase item deleted: ${item.name}`, "purchase"); } }} className="px-2.5 py-1.5 text-xs font-semibold rounded-xl text-red-400 border border-red-800/30 hover:bg-red-900/30">🗑</button>}
                    </div>
                  </td>
                </tr>
              ))}
              {filteredItems.length === 0 && <tr><td colSpan={7} className="px-4 py-10 text-center text-emerald-500/50">{qItems ? "No items found" : "No purchase items yet. Click '+ New Purchase Item' to add one."}</td></tr>}
            </tbody>
          </table>
        </div>
        {showAddItem && (
          <Modal title="+ Add New Purchase Item" onClose={() => setShowAddItem(false)}>
            <div className="space-y-3">
              <div className="text-xs text-cyan-400 bg-cyan-900/20 px-3 py-2 rounded-xl border border-cyan-700/20 mb-1">This item will be saved to Purchase Items only. It will NOT appear in Sales/Invoice items.</div>
              <Input label="Item Name *" value={newItemForm.name} onChange={(e) => setNewItemForm((p) => ({ ...p, name: e.target.value }))} placeholder="Purchase item name" />
              <CategoryField value={newItemForm.category} onChange={pickPurchaseCategory} categories={safePurchaseCategories} onAddCategory={onAddPurchaseCategory} categoryGst={categoryGst} setCategoryGst={setCategoryGst} label="Category" />
              <div className="grid grid-cols-2 gap-3 items-start">
                <InclusivePriceField label="Purchase Price (₹)" value={newItemForm.price} onChange={(v) => setNewItemForm((p) => ({ ...p, price: v }))} cgst={newItemForm.cgst} sgst={newItemForm.sgst} alwaysInclusive />
                <Input label="Discount %" type="number" value={newItemForm.discount} onChange={(e) => setNewItemForm((p) => ({ ...p, discount: e.target.value }))} placeholder="0" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Input label="CGST %" type="number" value={newItemForm.cgst} onChange={(e) => setNewItemForm((p) => ({ ...p, cgst: e.target.value }))} placeholder="0" />
                <Input label="SGST %" type="number" value={newItemForm.sgst} onChange={(e) => setNewItemForm((p) => ({ ...p, sgst: e.target.value }))} placeholder="0" />
              </div>
              <div className="modal-footer flex gap-2"><Btn onClick={saveNewItem} disabled={!newItemForm.name.trim()}>Save Item</Btn><Btn variant="secondary" onClick={() => setShowAddItem(false)}>Cancel</Btn></div>
            </div>
          </Modal>
        )}
        {editPurItem && (
          <Modal title={`✏️ Edit Purchase Item — ${editPurItem.name}`} onClose={() => setEditPurItem(null)}>
            <div className="space-y-3">
              <Input label="Item Name *" value={editPurItemForm.name} onChange={(e) => setEditPurItemForm((p) => ({ ...p, name: e.target.value }))} />
              <CategoryField value={editPurItemForm.category} onChange={(v) => setEditPurItemForm((p) => ({ ...p, category: v }))} categories={safePurchaseCategories} onAddCategory={onAddPurchaseCategory} categoryGst={categoryGst} setCategoryGst={setCategoryGst} label="Category" />
              <div className="grid grid-cols-2 gap-3 items-start">
                <InclusivePriceField label="Purchase Price (₹)" value={editPurItemForm.price} onChange={(v) => setEditPurItemForm((p) => ({ ...p, price: v }))} cgst={editPurItemForm.cgst} sgst={editPurItemForm.sgst} alwaysInclusive />
                <Input label="Discount %" type="number" value={editPurItemForm.discount} onChange={(e) => setEditPurItemForm((p) => ({ ...p, discount: e.target.value }))} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Input label="CGST %" type="number" value={editPurItemForm.cgst} onChange={(e) => setEditPurItemForm((p) => ({ ...p, cgst: e.target.value }))} />
                <Input label="SGST %" type="number" value={editPurItemForm.sgst} onChange={(e) => setEditPurItemForm((p) => ({ ...p, sgst: e.target.value }))} />
              </div>
              <div className="flex gap-2 pt-2">
                <Btn onClick={() => { if (!editPurItemForm.name.trim()) return; setPurchaseItems((p) => (p || []).map((i) => i.id === editPurItem.id ? { ...i, name: editPurItemForm.name.trim(), category: editPurItemForm.category, price: Number(editPurItemForm.price) || 0, discount: Number(editPurItemForm.discount) || 0, cgst: Number(editPurItemForm.cgst) || 0, sgst: Number(editPurItemForm.sgst) || 0 } : i)); addActivity(`Purchase item updated: ${editPurItemForm.name}`, "purchase"); setEditPurItem(null); }} disabled={!editPurItemForm.name.trim()}>Save Changes</Btn>
                <Btn variant="secondary" onClick={() => setEditPurItem(null)}>Cancel</Btn>
              </div>
            </div>
          </Modal>
        )}
        {showPurCatManager && <ManageCategoriesModal categories={safePurchaseCategories} onAddCategory={onAddPurchaseCategory} onRemoveCategory={onRemovePurchaseCategory} onClose={() => setShowPurCatManager(false)} />}
      </div>
    );
  }

  // ── Purchase List View ──
  return withOverlay(
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <h1 className="text-2xl font-bold page-title flex items-center gap-2">
          <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-emerald-400">
            <polyline points="1 4 1 10 7 10"></polyline>
            <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"></path>
            <polyline points="12 7 12 12 15 14"></polyline>
          </svg>
          Purchase History
        </h1>
        <div className="flex gap-2 flex-wrap">
          <Btn variant="outline" size="sm" onClick={() => { setPurSearch(""); setView("manage-items"); }}>📦 Purchase Items</Btn>
          <Btn variant="outline" size="sm" onClick={() => exportCSV("purchases.csv", ["Purchase#","Company","Date","Status","Subtotal","Tax","Total","Paid","Balance","CreatedBy"], purchases.map((inv) => { const c = inv.companyId != null ? companies.find((x) => String(x.id) === String(inv.companyId)) : null; return [inv.id, c?.name || inv.companyName || "", inv.date, inv.status, inv.subtotal, inv.totalTax, inv.total, inv.paidAmount || 0, inv.total - (inv.paidAmount || 0), inv.createdBy || ""]; }))}>⬇ Export CSV</Btn>
          <Btn size="sm" onClick={() => setPurchaseState({ view: "create", compId: "", purItems: [], selected: null })}>+ Create Purchase</Btn>
        </div>
      </div>
      <input className="w-full border border-emerald-700/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40 bg-emerald-900/30 shadow-sm mt-4 mb-3" placeholder="Search by purchase #, company name or status…" value={purSearch} onChange={(e) => setPurSearch(e.target.value)} />
      {(() => {
        const q = purSearch.toLowerCase().trim();
        const searched = q ? purchases.filter((inv) => {
          const c = inv.companyId != null ? companies.find((x) => String(x.id) === String(inv.companyId)) : null;
          const compName = (c?.name || inv.companyName || "").toLowerCase();
          return inv.id.toLowerCase().includes(q) || compName.includes(q) || (inv.status || "").toLowerCase().includes(q) || (inv.date || "").includes(q);
        }) : purchases;
        const owing = (inv) => num(inv.total) - num(inv.paidAmount);
        const filteredPurchases = purPayFilter === "all"
          ? searched
          : searched.filter((inv) => (purPayFilter === "unpaid" ? owing(inv) > 0 : owing(inv) <= 0));

        const unpaidList = purchases.filter((inv) => owing(inv) > 0);
        const totalOwed = unpaidList.reduce((t, inv) => t + owing(inv), 0);
        const suppliersOwed = new Set(unpaidList.map((inv) => String(inv.companyId))).size;
        const purchased = purchases.reduce((t, inv) => t + num(inv.total), 0);
        const avgOrder = purchases.length ? purchased / purchases.length : 0;

        // Goods billed but not yet received. Payment state and receipt state
        // are independent — a settled order can still be undelivered.
        const pendingReceipt = purchases.filter(
          (inv) => Array.isArray(inv.items) && inv.items.some((l) => !l.received));
        // DISTINCT suppliers. Mapping each pending purchase to its supplier
        // name and slicing the first two repeated whoever had more than one
        // order waiting — three orders from one supplier read as "a, a +1",
        // which looks like a rendering fault rather than a count.
        const pendingSuppliers = [...new Set(pendingReceipt.map((inv) => {
          const c = inv.companyId != null ? companies.find((x) => String(x.id) === String(inv.companyId)) : null;
          return c?.name || inv.companyName || inv.id;
        }))];
        const pendingNames = pendingSuppliers.slice(0, 2).join(", ")
          + (pendingSuppliers.length > 2 ? ` +${pendingSuppliers.length - 2} more` : "");

        const purMom = monthOverMonth(purchases, (pu) => pu.date, (pu) => num(pu.total));
        const cntMom = monthOverMonth(purchases, (pu) => pu.date);
        const avgNow  = cntMom.current  > 0 ? purMom.current  / cntMom.current  : 0;
        const avgPrev = cntMom.previous > 0 ? purMom.previous / cntMom.previous : 0;
        const avgPct  = avgPrev > 0 ? ((avgNow - avgPrev) / avgPrev) * 100 : null;

        const statTiles = [
          // All-time headline, so no month-over-month arrow — see the note in
          // InvoicesPage. The month's spend goes in the subtitle.
          { label: "Purchased", value: purchased, format: fmtCurrency,
            sub: `${purchases.length} order${purchases.length === 1 ? "" : "s"} · ${fmtCurrency(purMom.current)} this month` },
          { label: "Owed to suppliers", value: totalOwed, format: fmtCurrency,
            sub: unpaidList.length
              ? `${unpaidList.length} order${unpaidList.length === 1 ? "" : "s"} across ${suppliersOwed} supplier${suppliersOwed === 1 ? "" : "s"}`
              : "all settled",
            alert: totalOwed > 0 },
          { label: "Pending receipt", value: pendingReceipt.length,
            sub: pendingReceipt.length
              ? `${pendingNames}${pendingSuppliers.length < pendingReceipt.length
                  ? ` · ${pendingSuppliers.length} supplier${pendingSuppliers.length === 1 ? "" : "s"}` : ""}`
              : "all received",
            alert: pendingReceipt.length > 0 },
          // All-time average, so the month-over-month arrow is left off for
          // the same reason as "Purchased": it compares a different window
          // from the figure above it. With no orders this month it read
          // "▼ 100%", which says the average collapsed when in fact nothing
          // was bought. The month's own average is named instead.
          { label: "Avg order", value: avgOrder, format: fmtCurrency,
            sub: cntMom.current > 0
              ? `per purchase · ${fmtCurrency(avgNow)} this month`
              : "per purchase · none this month" },
        ];
        return (
      <>
        {/* Counts PURCHASES, not suppliers — one supplier holding six unpaid
            bills is six payments to make. The supplier count is the subtitle
            that explains the headline rather than being mistaken for it. */}
        <PageStats tiles={statTiles} label="Purchase summary" />

        <div className="flex gap-1.5 flex-wrap mb-3" role="group" aria-label="Payment filter">
          {[["all", "All"], ["unpaid", "Unpaid"], ["paid", "Settled"]].map(([id, lb]) => (
            <button
              key={id}
              onClick={() => setPurPayFilter(id)}
              aria-pressed={purPayFilter === id}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                purPayFilter === id ? "bg-emerald-600 text-white shadow-md"
                                    : "bg-emerald-900/30 text-emerald-400 border border-emerald-700/30 hover:bg-emerald-900/50"}`}
            >{lb}{id === "unpaid" && unpaidList.length > 0 ? ` (${unpaidList.length})` : ""}</button>
          ))}
        </div>

      <div className="card overflow-hidden overflow-x-auto">
        <div className="section-header"><h3 className="text-sm font-semibold text-emerald-300">{filteredPurchases.length} purchase{filteredPurchases.length !== 1 ? "s" : ""}{(q || purPayFilter !== "all") && ` (of ${purchases.length})`}</h3></div>
        <div className="overflow-y-auto max-h-[calc(100vh-300px)]">
        <table className="w-full text-sm">
          <thead className="thead-sticky">
            <tr>{["Purchase #", "Company", "Date", "Total", "Paid", "Balance", "Status", "Actions"].map((h) => <th key={h} className="text-left px-4 py-3 text-xs font-bold text-emerald-500/50 uppercase tracking-wide">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-emerald-800/30">
            {filteredPurchases.map((inv) => {
              const c = inv.companyId != null ? companies.find((x) => String(x.id) === String(inv.companyId)) : null;
              const paid = inv.paidAmount || 0;
              const balance = inv.total - paid;
              const statusColor = inv.status === "paid" ? "green" : inv.status === "partial" ? "yellow" : "red";
              return (
                <tr key={inv.id} role="button" tabIndex={0}
                  onClick={() => setPurchaseState((st) => ({ ...st, view: "detail", selected: inv }))}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setPurchaseState((st) => ({ ...st, view: "detail", selected: inv })); } }}
                  aria-label={`Open purchase ${inv.id}`}
                  className="transition-colors cursor-pointer hover:bg-emerald-800/20">
                  <td className="px-4 py-3"><span className="font-mono font-bold text-emerald-400">{inv.id}</span></td>
                  <td className="px-4 py-3 font-medium text-emerald-200">{c?.name || inv.companyName || "—"}</td>
                  <td className="px-4 py-3 text-emerald-400/70">{fmtDate(inv.date)}</td>
                  <td className="px-4 py-3 font-bold text-emerald-100">{fmtCurrency(inv.total)}</td>
                  <td className="px-4 py-3 text-emerald-400 font-semibold">{fmtCurrency(paid)}</td>
                  <td className="px-4 py-3"><span className={`font-bold ${balance > 0 ? "text-red-400" : "text-emerald-600"}`}>{fmtCurrency(balance)}</span></td>
                  <td className="px-4 py-3"><Badge color={statusColor}>{inv.status}</Badge></td>
                  <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                    <div className="row-actions flex gap-1.5 flex-nowrap">
                      <Btn size="sm" variant="secondary" onClick={() => setPurchaseState((s) => ({ ...s, view: "detail", selected: inv }))}>View</Btn>
                      <Btn size="sm" variant="outline" disabled={sharing} title="Download PDF" aria-label={`Download PDF for purchase ${inv.id}`} onClick={() => rowDocAction(inv, "pdf")}>⬇</Btn>
                      <Btn size="sm" variant="outline" disabled={sharing} title="Share on WhatsApp" aria-label={`Share purchase ${inv.id} on WhatsApp`} onClick={() => rowDocAction(inv, "whatsapp")}><Icon name="whatsapp" size={14} /></Btn>
                      {balance > 0 && <Btn size="sm" variant="outline" onClick={() => setPayModal(inv)}>💵 Pay</Btn>}
                      {canEdit && <Btn size="sm" variant="outline" onClick={() => openEditInv(inv)}>✏️ Edit</Btn>}
                      {canEdit && <button onClick={() => setDeleteConfirm(inv)} className="px-2.5 py-1.5 text-xs font-semibold rounded-xl text-red-400 border border-red-800/30 hover:bg-red-900/30 transition-colors">🗑</button>}
                    </div>
                  </td>
                </tr>
              );
            })}
            {filteredPurchases.length === 0 && (
              <tr><td colSpan={8} className="px-4 py-10 text-center text-emerald-500/50">
                {purPayFilter === "unpaid" ? "Nothing outstanding to suppliers"
                  : purPayFilter === "paid" ? "No settled purchases"
                  : q ? "No purchases found" : "No purchases yet"}
              </td></tr>
            )}
          </tbody>
        </table>
        </div>
      </div>
      </>
        );
      })()}
      {payModal && <RecordPaymentModal invoice={payModal} onRecord={recordPayment} onClose={() => setPayModal(null)} />}
      {deleteConfirm && (
        <Modal title="🗑 Delete Purchase" onClose={() => setDeleteConfirm(null)}>
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-red-900/20 border border-red-800/30">
              <p className="text-sm text-red-300 font-semibold mb-2">Are you sure you want to delete Purchase #{deleteConfirm.id}?</p>
              <p className="text-xs text-red-400/70">This will permanently remove this purchase record.</p>
            </div>
            <div className="flex gap-2 justify-end">
              <Btn variant="secondary" size="sm" onClick={() => setDeleteConfirm(null)}>Cancel</Btn>
              <button onClick={() => deletePurchase(deleteConfirm)} className="px-4 py-2 text-sm font-bold rounded-xl text-white bg-red-600 hover:bg-red-700 transition-colors shadow-md">Yes, Delete Purchase</button>
            </div>
          </div>
        </Modal>
      )}
      {editInv && (
        <Modal title={`✏️ Edit Purchase — ${editInv.id}`} onClose={() => setEditInv(null)}>
          <div className="space-y-4">
            <Input label="Purchase Date" type="date" value={editDate} onChange={(e) => setEditDate(e.target.value)} />
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-emerald-400/70 uppercase tracking-wide">Total Amount Paid (₹)</label>
              <input type="number" min={0} max={editInv.total} value={editPaid} onChange={(e) => setEditPaid(e.target.value)}
                className="w-full border border-emerald-700/30 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 bg-emerald-900/30" />
              <div className="flex justify-between text-xs text-emerald-400/70 pt-1">
                <span>Purchase Total: <strong>₹{editInv.total.toLocaleString("en-IN")}</strong></span>
                <span className={`font-bold ${(editInv.total - (Number(editPaid) || 0)) > 0 ? "text-red-400" : "text-emerald-600"}`}>
                  Balance: ₹{Math.max(0, editInv.total - (Number(editPaid) || 0)).toLocaleString("en-IN")}
                </span>
              </div>
            </div>
            <div className="flex gap-2 pt-2">
              <Btn onClick={saveEditPurchase}>Save Changes</Btn>
              <Btn variant="secondary" onClick={() => setEditInv(null)}>Cancel</Btn>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
