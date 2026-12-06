// ── Items Page ────────────────────────────────────────────────────────────────
// Product inventory management with role-based access

import { useState, useMemo, useRef, useEffect } from "react";
import { useToast } from "../components/UIComponents";
import { Modal, Input, Btn, Badge } from "../components/UIComponents";
import { Pagination } from "../components/Pagination";
import { BatchList } from "../components/BatchComponents";
import { ManageCategoriesModal, InclusivePriceField } from "../components/FormComponents";
import { usePagination } from "../hooks";
import { fmtCurrency, fmtDate, exportCSV, newId, expiryStatus, compressImage, num, round2, gstRate, exclusiveFromInclusive, inclusiveFromExclusive } from "../utils/helpers";
import { can } from "../utils/permissions";
import TransactionSuccess from "../components/TransactionSuccess";
import PageStats from "../components/PageStats";


// ── Blank Item Template ───────────────────────────────────────────────────────
export const BLANK_ITEM = () => ({
  name: "",
  category: "Seeds",
  price: "0",
  discount: "0",
  stock: "0",
  minStock: "0",
  cgst: "0",
  sgst: "0",
  image: "",
  expiryDate: "",
  hsnCode: "",      // HSN code for GST
  unit: "Piece",    // Unit: Kg, Bag, Liter, Piece, etc.
  purchasePrice: "0", // Purchase price for profit calculation
});

// The five GST slabs in force in India. Offered as suggestions rather than as
// the only choices — an exempt or a non-standard rate still has to be typable.
export const GST_SLABS = [0, 5, 12, 18, 28];

// Units, shared by the single-item form and the bulk grid so the two cannot
// offer different lists for the same field.
export const UNITS = ["Piece", "Kg", "Gram", "Liter", "ML", "Bag", "Bottle", "Packet", "Box", "Dozen"];

// One field style for the bulk grid. The cells were each repeating the same
// six utilities, so a change to one cell quietly left the others behind.
const BULK_FIELD =
  "border border-emerald-700/30 rounded-lg px-2 py-1.5 text-sm " +
  "focus:outline-none focus:ring-1 focus:ring-emerald-500/30";

// ── Category Field Component ──────────────────────────────────────────────────
function CategoryField({ label, value, onChange, categories, onAddCategory, onRemoveCategory }) {
  const [showAdd, setShowAdd] = useState(false);
  const [newCat, setNewCat] = useState("");
  const safeCats = Array.isArray(categories) ? categories : [];
  // A <select> fires no change event for the option it is ALREADY on. With no
  // saved categories the only option was "+ Add new category…", so it was the
  // selected one and clicking it did nothing — the add panel never opened.
  // Keeping the current value in the list guarantees something real is
  // selected, and also stops the box from showing a different category than
  // the one that will actually be saved.
  const options = !value || safeCats.includes(value) ? safeCats : [value, ...safeCats];

  const addCat = () => {
    const t = newCat.trim();
    if (!t) return;
    if (!safeCats.includes(t)) onAddCategory(t);
    onChange(t);
    setNewCat("");
    setShowAdd(false);
  };

  return (
    <div>
      <label className="block text-xs font-semibold text-emerald-400/70 uppercase tracking-wide mb-1">{label}</label>
      <div className="flex gap-2">
        {options.length === 0 ? (
          // Nothing to choose between — a dropdown whose only entry is an
          // action can't be clicked, so offer the action as a button.
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="flex-1 text-left border border-dashed border-emerald-700/40 rounded-xl px-3 py-2.5 text-sm text-emerald-400/70 hover:bg-emerald-900/20 transition-colors"
          >
            + Add new category...
          </button>
        ) : (
          <select
            value={value}
            onChange={(e) => {
              if (e.target.value === "__add__") setShowAdd(true);
              else onChange(e.target.value);
            }}
            className="flex-1 border border-emerald-700/30 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 bg-emerald-900/30"
          >
            {options.map((c) => <option key={c} value={c}>{c}</option>)}
            <option value="__add__">+ Add new category...</option>
          </select>
        )}
      </div>
      {showAdd && (
        <div className="flex gap-2 mt-2 p-3 rounded-xl bg-emerald-900/20 border border-emerald-700/30">
          <input
            autoFocus
            value={newCat}
            onChange={(e) => setNewCat(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addCat()}
            className="flex-1 border border-emerald-700/30 rounded-lg px-3 py-2 text-sm bg-emerald-900/30 focus:outline-none focus:ring-1 focus:ring-emerald-500/40"
            placeholder="Category name..."
          />
          <Btn size="sm" onClick={addCat}>Add</Btn>
          <Btn size="sm" variant="secondary" onClick={() => setShowAdd(false)}>✕</Btn>
        </div>
      )}
    </div>
  );
}

// ── Restock Notify Modal ──────────────────────────────────────────────────────
function RestockNotifyModal({ item, customers, storeInfo, onClose }) {
  const [selectedCustomers, setSelectedCustomers] = useState([]);
  const [notifyMode, setNotifyMode] = useState("sms"); // sms, whatsapp
  const showToast = useToast();

  const toggleCustomer = (id) => {
    setSelectedCustomers((prev) =>
      prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]
    );
  };

  const sendNotification = () => {
    const selected = customers.filter((c) => selectedCustomers.includes(c.id));
    const message = `${storeInfo.name}: ${item.name} is now back in stock! Visit us to purchase.`;
    
    if (notifyMode === "sms") {
      // SMS via tel: link (opens SMS app)
      selected.forEach((c) => {
        if (c.phone) {
          window.open(`sms:${c.phone}?body=${encodeURIComponent(message)}`);
        }
      });
    } else {
      // WhatsApp
      selected.forEach((c) => {
        if (c.phone) {
          const phone = c.phone.replace(/\D/g, "").replace(/^0/, "91");
          window.open(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`);
        }
      });
    }
    
    showToast(`Notification sent to ${selected.length} customer(s)`, "success");
    onClose();
  };

  return (
    <Modal title={`🔔 Notify Customers — ${item.name}`} onClose={onClose}>
      <div className="space-y-4">
        <div className="p-3 rounded-xl bg-emerald-900/20 border border-emerald-700/30">
          <p className="text-sm text-emerald-300">
            Notify customers that <strong>{item.name}</strong> is back in stock.
          </p>
          <p className="text-xs text-emerald-500/60 mt-1">
            Current stock: {item.stock} units
          </p>
        </div>

        <div className="flex gap-2">
          <button
            onClick={() => setNotifyMode("sms")}
            className={`flex-1 py-2 rounded-xl text-sm font-semibold ${
              notifyMode === "sms"
                ? "bg-emerald-600 text-white"
                : "bg-emerald-900/30 text-emerald-400 border border-emerald-700/30"
            }`}
          >
            📱 SMS
          </button>
          <button
            onClick={() => setNotifyMode("whatsapp")}
            className={`flex-1 py-2 rounded-xl text-sm font-semibold ${
              notifyMode === "whatsapp"
                ? "bg-green-600 text-white"
                : "bg-emerald-900/30 text-emerald-400 border border-emerald-700/30"
            }`}
          >
            💬 WhatsApp
          </button>
        </div>

        <div className="max-h-48 overflow-y-auto space-y-1">
          {customers.filter((c) => c.phone).map((c) => (
            <label
              key={c.id}
              className={`flex items-center gap-3 px-3 py-2 rounded-lg cursor-pointer transition-colors ${
                selectedCustomers.includes(c.id)
                  ? "bg-emerald-600/20 border border-emerald-600/40"
                  : "bg-emerald-900/20 border border-transparent hover:bg-emerald-900/30"
              }`}
            >
              <input
                type="checkbox"
                checked={selectedCustomers.includes(c.id)}
                onChange={() => toggleCustomer(c.id)}
                className="rounded"
              />
              <div className="flex-1">
                <p className="text-sm font-medium text-emerald-200">{c.name}</p>
                <p className="text-xs text-emerald-500/60">{c.phone}</p>
              </div>
            </label>
          ))}
        </div>

        <div className="flex gap-2">
          <Btn onClick={sendNotification} disabled={selectedCustomers.length === 0}>
            Send to {selectedCustomers.length || "—"} Customer(s)
          </Btn>
          <Btn variant="secondary" onClick={onClose}>Cancel</Btn>
        </div>
      </div>
    </Modal>
  );
}

// ── Main Items Page Component ─────────────────────────────────────────────────
/**
 * Does this item pass the list's current filters?
 *
 * Extracted so the SAVE path can ask the same question the list asks. Adding
 * an item while a filter is on saved it, said "added successfully", and then
 * showed nothing — the row was real but filtered out, which reads exactly
 * like a failed save.
 */
export function matchesItemFilters(i, { search = "", filterCat = "all", stockFilter = "all", expiryFilter = "all" } = {}) {
  const q = String(search).trim().toLowerCase();
  const cat = (i.category || "").toLowerCase();
  const name = (i.name || "").toLowerCase();

  const catMatch = filterCat === "all" || cat === String(filterCat).toLowerCase();
  const searchMatch = !q || name.includes(q) || cat.includes(q);

  let stockMatch = true;
  if (stockFilter === "lowStock") stockMatch = (i.minStock || 0) > 0 && i.stock <= (i.minStock || 0);
  else if (stockFilter === "outOfStock") stockMatch = i.stock === 0;

  let expiryMatch = true;
  if (expiryFilter === "expired") {
    const es = expiryStatus(i.expiryDate);
    expiryMatch = !!es && es.days < 0;
  } else if (expiryFilter === "expiringWeek") {
    const es = expiryStatus(i.expiryDate);
    expiryMatch = !!es && es.days >= 0 && es.days <= 7;
  } else if (expiryFilter === "expiringSoon") {
    const es = expiryStatus(i.expiryDate);
    expiryMatch = !!es && es.days >= 0 && es.days <= 60;
  }

  return catMatch && searchMatch && stockMatch && expiryMatch;
}

export function ItemsPage({
  items,
  setItems,
  user,
  addActivity,
  categories,
  categoryGst,
  setCategoryGst,
  onAddCategory,
  onRemoveCategory,
  customers,
  storeInfo,
  itemsStockFilter,
  setItemsStockFilter,
  purchases,
  searchPrefill, setSearchPrefill,
}) {
  // Global header search hands the page a term so a picked result lands here
  // already filtered. Consumed once, then cleared so it can't re-apply on a
  // later visit or fight the user's own typing.
  const [search, setSearch] = useState(searchPrefill || "");
  useEffect(() => {
    if (!searchPrefill) return;
    setSearch(searchPrefill);
    setSearchPrefill?.("");
  }, [searchPrefill, setSearchPrefill]);
  const [filterCat, setFilterCat] = useState("all");
  const [stockFilter, setStockFilter] = useState(itemsStockFilter || "all");
  const [expiryFilter, setExpiryFilter] = useState("all");
  // Same wrapper contract as the invoices and purchases pages: every view
  // branch returns through it, so the confirmation cannot end up mounted in
  // only one of them and play a view too late.
  const [justCreated, setJustCreated] = useState(null);
  const withOverlay = (content) => (
    <>
      {justCreated && <TransactionSuccess {...justCreated} onDone={() => setJustCreated(null)} />}
      {content}
    </>
  );

  const [modal, setModal] = useState(null);
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState(BLANK_ITEM());
  const [bulkRows, setBulkRows] = useState([BLANK_ITEM(), BLANK_ITEM(), BLANK_ITEM()]);
  const [bulkNewCat, setBulkNewCat] = useState(null);
  // Which row asked for the new category — without it the category was created
  // but the row that triggered it stayed on its old value.
  const [bulkNewCatRow, setBulkNewCatRow] = useState(null);
  // The bulk grid is too tight for a per-row breakdown panel, so the Price
  // column is switched for the whole batch — a sheet of price tags is all
  // MRPs or all base prices, rarely a mix. Rows still store the base in
  // `price`; `priceDraft` only holds what was typed.
  const [bulkPriceIncl, setBulkPriceIncl] = useState(false);
  const [stockModal, setStockModal] = useState(null);
  const [batchModalItem, setBatchModalItem] = useState(null);
  const [stockDelta, setStockDelta] = useState("");
  const [stockDir, setStockDir] = useState("add");
  const [showCatManager, setShowCatManager] = useState(false);
  const [restockNotify, setRestockNotify] = useState(null);
  const [formError, setFormError] = useState("");
  const [bulkError, setBulkError] = useState("");
  // Set by addBulkRow, consumed by the effect below once the row exists.
  const [focusLastBulkRow, setFocusLastBulkRow] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [imgError, setImgError] = useState("");
  const [imgUploading, setImgUploading] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(null);

  const csvRef = useRef(null);
  const imgRef = useRef(null);
  const saveLockRef = useRef(false);
  const showToast = useToast();
  
  // Role-based permissions
  // canEditPrice used to be computed here and then never read — the comment
  // claimed a rule the code didn't apply. It is now enforced on every price
  // input on this page.
  const canEditPrice = can(user, "edit_price");
  const canDelete = can(user, "delete_items");
  const canEdit = true;                  // Staff may edit non-price fields

  // Sync with external filter from Dashboard navigation
  useEffect(() => {
    if (itemsStockFilter) {
      setStockFilter(itemsStockFilter);
      setItemsStockFilter("all");
    }
  }, [itemsStockFilter, setItemsStockFilter]);

  // Merge categories (defensive: skip non-string / empty entries so stray data
  // from imports or older records can't crash the whole page)
  const allCategories = useMemo(() => {
    const seen = new Map();
    [...categories, ...items.map((i) => i.category)].forEach((c) => {
      if (typeof c !== "string") return;
      const key = c.toLowerCase();
      if (key && !seen.has(key)) seen.set(key, c);
    });
    return [...seen.values()].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
  }, [categories, items]);

  // Filtered items
  // ── Summary strip ─────────────────────────────────────────────────────────
  // No deltas here on purpose. The app stores the CURRENT stock level and
  // nothing historical, so "stock value down 4.3%" is unknowable — a figure
  // like that beside real money would be invented. Each tile instead names
  // the thing to act on.
  const itemTiles = useMemo(() => {
    const stockValue = items.reduce(
      (sum, i) => sum + (num(i.purchasePrice) || num(i.price)) * num(i.stock), 0);

    const low = items.filter((i) => num(i.minStock) > 0 && num(i.stock) <= num(i.minStock));
    const lowNames = low.slice(0, 2).map((i) => i.name).join(", ")
      + (low.length > 2 ? ` +${low.length - 2}` : "");

    const expiring = items.filter((i) => {
      const st = expiryStatus(i.expiryDate);
      return st && st.days >= 0 && st.days <= 30;
    });
    const expiringValue = expiring.reduce(
      (sum, i) => sum + (num(i.purchasePrice) || num(i.price)) * num(i.stock), 0);
    const soonest = [...expiring].sort(
      (a, b) => expiryStatus(a.expiryDate).days - expiryStatus(b.expiryDate).days)[0];

    const catCounts = {};
    for (const i of items) {
      const c = (i.category || "").trim();
      if (c) catCounts[c] = (catCounts[c] || 0) + 1;
    }
    const catNames = Object.keys(catCounts);
    const topCat = Object.entries(catCounts).sort((a, b) => b[1] - a[1])[0];

    return [
      { label: "Stock value", value: stockValue, format: fmtCurrency, sub: "at cost" },
      { label: "Needs reorder", value: low.length,
        sub: low.length ? lowNames : "all above level",
        alert: low.length > 0 },
      { label: "Expiring <30d", value: expiring.length,
        sub: expiring.length
          ? `${soonest ? soonest.name + " · " : ""}${fmtCurrency(expiringValue)}`
          : "nothing near expiry",
        alert: expiring.length > 0 },
      { label: "Categories", value: catNames.length,
        sub: topCat ? `${topCat[0]} leads` : "none set" },
    ];
  }, [items]);

  const filtered = useMemo(
    () => items.filter((i) => matchesItemFilters(i, { search, filterCat, stockFilter, expiryFilter })),
    [items, search, filterCat, stockFilter, expiryFilter]
  );

  // Weighted-average purchase cost per item, computed from purchase history.
  // Keyed primarily by itemId (robust to renames / duplicate names) with a
  // lowercased-name map as a fallback for purchase lines that predate item linking.
  const costMap = useMemo(() => {
    const byId = {}, byName = {};
    const add = (bucket, key, qty, price) => {
      if (!bucket[key]) bucket[key] = { totalQty: 0, totalCost: 0 };
      bucket[key].totalQty += qty;
      bucket[key].totalCost += qty * price;
    };
    (purchases || []).forEach((p) => {
      (p.items || []).forEach((it) => {
        const qty = num(it.qty);
        const price = num(it.price);
        if (it.itemId != null && it.itemId !== "") add(byId, String(it.itemId), qty, price);
        const name = (it.name || "").trim().toLowerCase();
        if (name) add(byName, name, qty, price);
      });
    });
    const avg = (bucket) => {
      const out = {};
      Object.entries(bucket).forEach(([k, v]) => { out[k] = v.totalQty > 0 ? v.totalCost / v.totalQty : 0; });
      return out;
    };
    return { byId: avg(byId), byName: avg(byName) };
  }, [purchases]);

  // Resolve an item's unit cost: purchase-history by id → by name → the item's
  // own recorded purchase price.
  const costForItem = (i) =>
    costMap.byId[String(i.id)] || costMap.byName[(i.name || "").trim().toLowerCase()] || num(i.purchasePrice);

  // Live filter counts (reflect search + category context)
  const filterCounts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const base = items.filter((i) => {
      const cat = (i.category || "").toLowerCase();
      const name = (i.name || "").toLowerCase();
      const catMatch = filterCat === "all" || cat === filterCat.toLowerCase();
      const searchMatch = !q || name.includes(q) || cat.includes(q);
      return catMatch && searchMatch;
    });
    const counts = { all: base.length, lowStock: 0, outOfStock: 0, expiringWeek: 0, expiringSoon: 0, expired: 0 };
    base.forEach((i) => {
      if ((i.minStock || 0) > 0 && i.stock <= (i.minStock || 0)) counts.lowStock++;
      if (i.stock === 0) counts.outOfStock++;
      const es = expiryStatus(i.expiryDate);
      if (es) {
        if (es.days < 0) counts.expired++;
        else if (es.days <= 7) counts.expiringWeek++;
        if (es.days >= 0 && es.days <= 60) counts.expiringSoon++;
      }
    });
    return counts;
  }, [items, search, filterCat]);

  const pagination = usePagination(filtered, 50);

  const ff = (k) => (e) => setForm((p) => ({ ...p, [k]: e.target.value }));

  // Image upload handler
  const handleImage = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setImgError("");
    const validTypes = ["image/jpeg", "image/png"];
    if (!validTypes.includes(file.type)) {
      setImgError("Only JPG and PNG images are allowed.");
      e.target.value = "";
      return;
    }
    if (file.size > 1 * 1024 * 1024) {
      setImgError(`Image too large (${(file.size / 1024 / 1024).toFixed(1)}MB). Maximum size is 1MB.`);
      e.target.value = "";
      return;
    }
    try {
      setImgUploading(true);
      const compressed = await compressImage(file, 200, 0.5);
      setForm((p) => ({ ...p, image: compressed }));
    } catch (err) {
      setImgError("Image processing failed: " + err.message);
    } finally {
      setImgUploading(false);
    }
  };

  useEffect(() => {
    if (!focusLastBulkRow) return;
    setFocusLastBulkRow(false);
    const names = document.querySelectorAll('input[placeholder="Item name"]');
    const last = names[names.length - 1];
    // `block: "center"` rather than the default: landing the new row in the
    // middle of the scroller keeps the rows above it visible, so you can see
    // what you just copied the pattern from.
    last?.scrollIntoView({ block: "center", behavior: "smooth" });
    last?.focus({ preventScroll: true });
  }, [focusLastBulkRow, bulkRows.length]);

  const openAdd = () => { setForm(BLANK_ITEM()); setFormError(""); setModal("add"); };
  const openBulk = () => { setBulkRows([BLANK_ITEM(), BLANK_ITEM(), BLANK_ITEM()]); setBulkNewCat(null); setBulkNewCatRow(null); setBulkPriceIncl(false); setBulkError(""); setModal("bulk"); };
  const openEdit = (item) => {
    setSelected(item);
    setForm({
      ...BLANK_ITEM(),
      ...item,
      price: String(item.price),
      discount: String(item.discount),
      stock: String(item.stock),
      minStock: String(item.minStock),
      cgst: String(item.cgst ?? 0),
      sgst: String(item.sgst ?? 0),
    });
    setFormError("");
    setModal("edit");
  };

  const save = () => {
    if (isSaving || saveLockRef.current) return;
    if (!form.name.trim()) { setFormError("Item name is required"); return; }

    const normalizedName = form.name.trim().toLowerCase();
    const normalizedCat = (form.category || "").trim().toLowerCase();
    const existingItem = items.find((i) =>
      i.name.trim().toLowerCase() === normalizedName &&
      (modal === "add" || i.id !== selected?.id)
    );

    if (existingItem) {
      const sameCat = (existingItem.category || "").trim().toLowerCase() === normalizedCat;
      const msg = sameCat
        ? `⚠ Duplicate: Item "${existingItem.name}" already exists in the SAME category "${existingItem.category}". Please use a unique name.`
        : `Item "${existingItem.name}" already exists in category "${existingItem.category || "—"}". Please use a unique name.`;
      setFormError(msg);
      saveLockRef.current = false;
      setIsSaving(false);
      return;
    }

    saveLockRef.current = true;
    setIsSaving(true);
    setFormError("");

    const item = {
      ...form,
      id: selected?.id || newId(items),
      price: Number(form.price),
      discount: Number(form.discount),
      stock: Number(form.stock),
      minStock: Number(form.minStock),
      cgst: Number(form.cgst),
      sgst: Number(form.sgst),
    };

    if (modal === "add") {
      setItems((p) => {
        // Synchronous double-check inside setter to defeat rapid double-clicks
        const dupId = p.some((x) => x.id === item.id);
        const dupName = p.some((x) => x.name.trim().toLowerCase() === normalizedName);
        if (dupId || dupName) return p;
        return [...p, item];
      });
      addActivity(`New item added: ${form.name}`, "stock");

      // If the row the user just created would not survive the filters that
      // are on, clear them. "Added successfully" followed by an unchanged
      // list is indistinguishable from a save that failed, and the item they
      // were looking for is the one thing they definitely want to see.
      const hidden = !matchesItemFilters(item, { search, filterCat, stockFilter, expiryFilter });
      if (hidden) {
        setSearch("");
        setFilterCat("all");
        setStockFilter("all");
        setExpiryFilter("all");
        showToast(`Item "${form.name}" added — filters cleared so you can see it`, "success");
      } else {
        showToast(`Item "${form.name}" added successfully`, "success");
      }
      setJustCreated({
        title: "Item added",
        headline: form.name,
        sub: `${form.category || "Uncategorised"} · ${num(form.stock)} in stock`,
        amount: fmtCurrency(num(form.price)),
      });
    } else {
      setItems((p) => p.map((i) => (i.id === selected.id ? item : i)));
      addActivity(`Item updated: ${form.name}`, "stock");
      showToast(`Item "${form.name}" updated successfully`, "success");
    }
    setModal(null);
    setIsSaving(false);
    saveLockRef.current = false;
  };

  // Create a category from the bulk grid and select it on the row that asked
  // for it — picking "+ Add new category…" is a way of choosing a category,
  // not just of defining one.
  const addBulkCategory = () => {
    const t = (bulkNewCat || "").trim();
    if (!t) return;
    onAddCategory(t);
    if (bulkNewCatRow !== null) {
      setBulkRows((p) => p.map((r, i) => i === bulkNewCatRow ? { ...r, category: t } : r));
    }
    showToast(`Category "${t}" added`, "success");
    setBulkNewCat(null);
    setBulkNewCatRow(null);
  };

  // Re-derive a bulk row's tax-exclusive `price` from whatever is in its box.
  // Called on every edit that can move the answer: the price itself, and the
  // CGST/SGST rates the all-in figure is divided by.
  const bulkRowPriced = (row, draft) => {
    const typed = draft ?? row.priceDraft ?? row.price;
    return bulkPriceIncl
      ? { ...row, priceDraft: typed, price: String(round2(exclusiveFromInclusive(typed, row.cgst, row.sgst))) }
      : { ...row, priceDraft: typed, price: String(typed) };
  };

  // The same thing for the cost price, which is also stored net of GST because
  // profit is computed from it. Kept as its own draft so typing in one column
  // never moves the figure in the other.
  // The cost column is ALWAYS tax-inclusive — a supplier's bill quotes one
  // all-in number — so it does not follow the checkbox above, which now
  // governs the sales price only. Leaving it on the checkbox would make the
  // same "Purchase ₹" column mean one thing here and another on the
  // single-item form. What is stored is unchanged: the tax-exclusive base.
  const bulkRowCosted = (row, draft) => {
    const typed = draft ?? row.purchaseDraft ?? row.purchasePrice;
    return {
      ...row,
      purchaseDraft: typed,
      purchasePrice: String(round2(exclusiveFromInclusive(typed, row.cgst, row.sgst))),
    };
  };

  // Flip the whole Price column. Each row's figure is carried across rather
  // than cleared, so ₹100 base reads as ₹118 inclusive and nothing is lost.
  const toggleBulkIncl = (on) => {
    setBulkRows((p) => p.map((r) => ({
      ...r,
      priceDraft: String(on ? round2(inclusiveFromExclusive(r.price, r.cgst, r.sgst)) : round2(num(r.price))),
      // The cost column does not follow this checkbox, so its draft stays the
      // all-in figure either way.
      purchaseDraft: String(round2(inclusiveFromExclusive(r.purchasePrice, r.cgst, r.sgst))),
    })));
    setBulkPriceIncl(on);
  };

  /**
   * Add a row and put the cursor in it.
   *
   * Appending alone left the new row below the fold: the grid is inside the
   * dialog's own scroller, so after a dozen rows the thing you just created
   * was off-screen and nothing moved to show it. Focusing the new name field
   * scrolls it into view as a side effect of focusing — which is also where
   * you were about to type anyway.
   */
  const addBulkRow = () => {
    setBulkRows((p) => [...p, BLANK_ITEM()]);
    setFocusLastBulkRow(true);
  };

  const saveBulk = () => {
    const valid = bulkRows.filter((r) => r.name.trim());
    if (!valid.length) { setBulkError("Please add at least one item"); return; }

    const bulkNames = valid.map((r) => r.name.trim().toLowerCase());
    const uniqueBulkNames = new Set(bulkNames);
    if (bulkNames.length !== uniqueBulkNames.size) {
      setBulkError("Duplicate item names found in your bulk list. Please use unique names.");
      return;
    }

    const existingNames = new Set(items.map((i) => i.name.trim().toLowerCase()));
    const duplicates = valid.filter((r) => existingNames.has(r.name.trim().toLowerCase()));
    if (duplicates.length > 0) {
      setBulkError(`These items already exist: ${duplicates.map((d) => d.name).join(", ")}`);
      return;
    }

    setBulkError("");
    const base = newId(items);
    setItems((p) => [
      ...p,
      // hsnCode, unit, purchasePrice and expiryDate were silently dropped
      // here even once the grid collected them, so every item added in bulk
      // reached the ledger with no HSN code — which is a required column on a
      // GST tax invoice — no unit, and no cost price, so it never appeared in
      // a profit figure. The grid and this list now carry the same fields the
      // single-item form does, image aside.
      ...valid.map((r, i) => ({
        id: base + i,
        name: r.name.trim(),
        category: r.category || "Seeds",
        price: Number(r.price) || 0,
        discount: Number(r.discount) || 0,
        stock: Number(r.stock) || 0,
        minStock: Number(r.minStock) || 0,
        cgst: Number(r.cgst) || 0,
        sgst: Number(r.sgst) || 0,
        hsnCode: (r.hsnCode || "").trim(),
        unit: r.unit || "Piece",
        purchasePrice: Number(r.purchasePrice) || 0,
        expiryDate: r.expiryDate || "",
        image: "",
      })),
    ]);
    addActivity(`${valid.length} items added in bulk`, "stock");
    showToast(`${valid.length} items added in bulk`, "success");
    setJustCreated({
      title: "Items added",
      headline: `${valid.length} item${valid.length > 1 ? "s" : ""}`,
      sub: valid.slice(0, 3).map((r) => r.name.trim()).join(", ") + (valid.length > 3 ? `, +${valid.length - 3} more` : ""),
    });
    setModal(null);
  };

  const del = () => {
    if (!deleteConfirm) return;
    const name = deleteConfirm.name;
    setItems((p) => p.filter((i) => i.id !== deleteConfirm.id));
    setDeleteConfirm(null);
    showToast(`Item "${name}" deleted`, "warning");
  };

  const applyStock = () => {
    const d = Number(stockDelta);
    if (!d) return;
    const wasZero = stockModal.stock === 0 && stockDir === "add";
    let updatedItem = null;
    setItems((p) =>
      p.map((i) => {
        if (i.id !== stockModal.id) return i;
        const ns = stockDir === "add" ? i.stock + d : Math.max(0, i.stock - d);
        addActivity(`Stock updated: ${i.name} → ${ns} units`, "stock");
        updatedItem = { ...i, stock: ns };
        return updatedItem;
      })
    );
    showToast(`Stock updated: ${stockModal.name} → ${stockDir === "add" ? "+" : "-"}${d} units`, "success");
    setStockModal(null);
    setStockDelta("");
    if (wasZero && updatedItem) {
      setTimeout(() => setRestockNotify(updatedItem), 150);
    }
  };

  const handleCSV = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const lines = ev.target.result.trim().split("\n").slice(1);
      const imported = lines
        .map((l, i) => {
          const [name, category, price, discount, stock, minStock] = l.split(",").map((s) => s.trim());
          return {
            id: newId(items) + i,
            name: name || "",
            category: category || "Other",
            price: Number(price) || 0,
            discount: Number(discount) || 0,
            stock: Number(stock) || 0,
            minStock: Number(minStock) || 0,
            cgst: 0,
            sgst: 0,
            image: "",
          };
        })
        .filter((i) => i.name);
      setItems((p) => [...p, ...imported]);
      addActivity(`${imported.length} items imported`, "stock");
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  return withOverlay(
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <h1 className="text-2xl font-bold page-title flex items-center gap-2">
          <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-emerald-400">
            <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path>
            <polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline>
            <line x1="12" y1="22.08" x2="12" y2="12"></line>
          </svg>
          Items
        </h1>
        <div className="flex gap-2 flex-wrap">
          {canEdit && (
            <>
              <input ref={csvRef} type="file" accept=".csv" className="hidden" onChange={handleCSV} />
              <Btn variant="outline" size="sm" onClick={() => csvRef.current?.click()}>⬆ CSV</Btn>
            </>
          )}
          <Btn
            variant="outline"
            size="sm"
            onClick={() =>
              exportCSV(
                "items.csv",
                ["Name", "Category", "Price", "Discount%", "Stock", "MinStock", "CGST%", "SGST%", "HSN Code", "Unit", "Purchase Price", "ExpiryDate"],
                items.map((i) => [i.name, i.category, i.price, i.discount, i.stock, i.minStock, i.cgst, i.sgst, i.hsnCode || "", i.unit || "Piece", i.purchasePrice || 0, i.expiryDate || ""])
              )
            }
          >
            ⬇ Export CSV
          </Btn>
          {canEdit && (
            <>
              <Btn variant="outline" size="sm" onClick={() => setShowCatManager(true)}>⚙ Categories</Btn>
              <Btn variant="outline" size="sm" onClick={openBulk}>+ Add Multiple</Btn>
              <Btn size="sm" onClick={openAdd}>+ Add Item</Btn>
            </>
          )}
        </div>
      </div>

      <PageStats tiles={itemTiles} label="Stock summary" />

      <div className="flex gap-3 mt-4 mb-3">
        <input
          className="flex-1 border border-emerald-700/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 bg-emerald-900/30 shadow-sm"
          placeholder="Search items…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          className="border border-emerald-700/30 rounded-xl px-3 py-2.5 text-sm bg-emerald-900/30 shadow-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
          value={filterCat}
          onChange={(e) => setFilterCat(e.target.value)}
        >
          <option value="all">All Categories</option>
          {allCategories.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>

      {/* Stock & Expiry Filter Options */}
      <div className="flex flex-wrap items-center gap-2 mb-3" role="group" aria-label="Stock and expiry filters">
        <span className="text-xs font-semibold text-emerald-500/60 uppercase">Filter:</span>
        {[
          { key: "all",          label: "All Items",            icon: "📦", group: "stock",  activeBg: "bg-emerald-600", activeText: "text-white" },
          { key: "lowStock",     label: "Low Stock",            icon: "⚠️", group: "stock",  activeBg: "bg-red-600",     activeText: "text-white" },
          { key: "outOfStock",   label: "Out of Stock",         icon: "❌", group: "stock",  activeBg: "bg-red-700",     activeText: "text-white" },
          { key: "expiringWeek", label: "Expiring This Week",   icon: "🚨", group: "expiry", activeBg: "bg-red-600",     activeText: "text-white" },
          { key: "expiringSoon", label: "Expiring Soon 60d",    icon: "🕐", group: "expiry", activeBg: "bg-amber-600",   activeText: "text-white" },
          { key: "expired",      label: "Expired",              icon: "⛔", group: "expiry", activeBg: "bg-red-700",     activeText: "text-white" },
        ].map(({ key, label, icon, group, activeBg, activeText }) => {
          const isStock = group === "stock";
          const isActive = isStock ? stockFilter === key : expiryFilter === key;
          const handleClick = () => {
            if (isStock) {
              setStockFilter(key);
              if (key !== "all") setExpiryFilter("all");
            } else {
              setExpiryFilter(key);
              setStockFilter("all");
            }
          };
          const count = filterCounts[key] ?? 0;
          return (
            <button
              key={key}
              onClick={handleClick}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors inline-flex items-center gap-1.5 ${
                isActive
                  ? `${activeBg} ${activeText} shadow-md`
                  : "bg-emerald-900/30 text-emerald-400 border border-emerald-700/30 hover:bg-emerald-900/50"
              }`}
              aria-pressed={isActive}
            >
              <span aria-hidden="true">{icon}</span>
              <span>{label}</span>
              <span className={`ml-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold ${isActive ? "bg-white/25" : "bg-emerald-800/50 text-emerald-300"}`}>{count}</span>
            </button>
          );
        })}
      </div>

      <div className="card overflow-hidden overflow-x-auto">
        <div className="section-header">
          <h3 className="text-sm font-semibold text-emerald-300">
            {filtered.length} item{filtered.length !== 1 ? "s" : ""}{pagination.totalPages > 1 ? ` · page ${pagination.currentPage}/${pagination.totalPages}` : ""}
          </h3>
        </div>
        <div className="overflow-y-auto max-h-[calc(100vh-260px)]">
          <table className="w-full text-sm">
            <thead className="thead-sticky">
              <tr>
                {["", "Item Name", "Category", "Price", "Profit", "Tax", "Stock", "Expiry", "Actions"].map((h) => (
                  <th key={h} className="text-left px-4 py-3 text-xs font-bold text-emerald-500/50 uppercase tracking-wide">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-emerald-800/30">
              {pagination.paginatedItems.map((i) => {
                const avgCost = costForItem(i);
                const hasCost = avgCost > 0;
                const profit = hasCost ? num(i.price) - avgCost : 0;
                const margin = hasCost && num(i.price) > 0 ? (profit / num(i.price)) * 100 : 0;
                const profitColor = !hasCost ? "text-emerald-600/40"
                  : profit > 0 ? "text-emerald-400"
                  : profit === 0 ? "text-amber-400"
                  : "text-red-400";
                // The whole row opens the item: reaching for one small button to
                // do the most common thing is needless precision at a counter.
                // Enter/Space do the same, and the Actions cell stops the click
                // so its own buttons keep working.
                return (
                <tr key={i.id} role="button" tabIndex={0}
                  onClick={() => openEdit(i)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openEdit(i); } }}
                  aria-label={`Open ${i.name}`}
                  className={`transition-colors cursor-pointer ${i.stock <= i.minStock && (i.minStock || 0) > 0 ? "bg-red-900/20" : "hover:bg-emerald-800/20"}`}>
                  <td className="px-3 py-2">
                    {i.image ? (
                      <img src={i.image} alt={i.name} className="w-16 h-16 rounded-lg object-cover border border-emerald-700/30" />
                    ) : (
                      <div className="w-16 h-16 rounded-lg bg-emerald-900/40 flex items-center justify-center text-emerald-600/40 text-2xl">📦</div>
                    )}
                  </td>
                  <td className="px-4 py-3 font-semibold text-emerald-100">{i.name}</td>
                  <td className="px-4 py-3"><Badge color="green">{i.category}</Badge></td>
                  <td className="px-4 py-3 text-emerald-200 font-medium">
                    {fmtCurrency(i.price)}
                    {i.discount > 0 && <span className="ml-1 text-xs text-emerald-600">-{i.discount}%</span>}
                  </td>
                  <td className="px-4 py-3">
                    {hasCost ? (
                      <div>
                        <p className={`font-bold ${profitColor}`}>{fmtCurrency(profit)}</p>
                        <p className={`text-xs ${profitColor} opacity-80`}>{margin >= 0 ? "+" : ""}{margin.toFixed(1)}%</p>
                      </div>
                    ) : (
                      <span className="text-xs text-emerald-600/40">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-emerald-400/70">C:{i.cgst ?? 0}% S:{i.sgst ?? 0}%</td>
                  <td className="px-4 py-3">
                    <span className={`font-bold ${i.stock === 0 ? "text-red-400" : (i.minStock || 0) > 0 && i.stock <= i.minStock ? "text-amber-400" : "text-emerald-100"}`}>
                      {i.stock}
                    </span>
                    {(i.minStock || 0) > 0 && i.stock <= i.minStock && <span className="ml-1 text-xs text-red-400">⚠</span>}
                  </td>
                  <td className="px-4 py-3">
                    {(() => {
                      const es = expiryStatus(i.expiryDate);
                      if (!es) return <span className="text-xs text-emerald-600/40">—</span>;
                      return (
                        <div>
                          <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${es.bg} ${es.text}`}>
                            {es.days < 0 ? "⛔ Expired" : es.days <= 60 ? `⚠️ ${es.label}` : `✓ ${es.label}`}
                          </span>
                          <p className="text-xs text-emerald-500/50 mt-0.5">{fmtDate(i.expiryDate)}</p>
                        </div>
                      );
                    })()}
                  </td>
                  <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                    <div className="flex gap-1.5 flex-wrap">
                      <Btn size="sm" variant="secondary" onClick={() => { setStockModal(i); setStockDelta(""); setStockDir("add"); }}>Stock</Btn>
                      {storeInfo?.features?.batch_tracking !== false && <Btn size="sm" variant="outline" onClick={() => setBatchModalItem(i)}>📦 Batches</Btn>}
                      <Btn size="sm" variant="outline" onClick={() => setRestockNotify(i)}>🔔 Notify</Btn>
                      {canEdit && <Btn size="sm" variant="outline" onClick={() => openEdit(i)}>Edit</Btn>}
                      {canDelete && <Btn size="sm" variant="danger" onClick={() => setDeleteConfirm(i)}>Delete</Btn>}
                    </div>
                  </td>
                </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr><td colSpan={9} className="px-4 py-10 text-center text-emerald-500/50">No items found</td></tr>
              )}
            </tbody>
          </table>
        </div>
        {pagination.totalPages > 1 && (
          <Pagination
            currentPage={pagination.currentPage}
            totalPages={pagination.totalPages}
            totalItems={pagination.totalItems}
            startIndex={pagination.startIndex}
            endIndex={pagination.endIndex}
            onPageChange={pagination.goToPage}
            onNext={pagination.nextPage}
            onPrev={pagination.prevPage}
            onFirst={pagination.firstPage}
            onLast={pagination.lastPage}
            hasNextPage={pagination.hasNextPage}
            hasPrevPage={pagination.hasPrevPage}
          />
        )}
      </div>

      {/* Add / Edit Modal */}
      {(modal === "add" || modal === "edit") && (
        <Modal wide title={modal === "add" ? "Add Item" : "Edit Item"} onClose={() => setModal(null)}>
          <div className="space-y-3">
            {/* Image upload */}
            <div>
              <label className="block text-xs font-semibold text-emerald-400/70 uppercase tracking-wide mb-1">Item Image</label>
              <div className="flex items-center gap-3">
                {form.image ? (
                  <img src={form.image} alt="preview" className="w-16 h-16 rounded-xl object-cover border border-emerald-700/30 shadow-sm" />
                ) : (
                  <div className="w-16 h-16 rounded-xl bg-emerald-900/40 flex items-center justify-center text-emerald-600/40 text-2xl border border-dashed border-emerald-700/30">📷</div>
                )}
                <div>
                  <input ref={imgRef} type="file" accept=".jpg,.jpeg,.png" className="hidden" onChange={handleImage} />
                  <Btn size="sm" variant="outline" onClick={() => imgRef.current?.click()} disabled={imgUploading}>
                    {imgUploading ? "Uploading…" : "Upload Image"}
                  </Btn>
                  {form.image && (
                    <button onClick={() => setForm((p) => ({ ...p, image: "" }))} className="ml-2 text-xs text-red-400 hover:text-red-400">
                      Remove
                    </button>
                  )}
                  <p className="text-xs text-emerald-500/50 mt-1">JPG/PNG only · Max 1MB</p>
                </div>
              </div>
              {imgError && <p className="text-xs text-red-400 bg-red-900/20 px-3 py-2 rounded-xl border border-red-800/30">⚠️ {imgError}</p>}
            </div>
            <Input label="Item Name *" value={form.name} onChange={(e) => { ff("name")(e); setFormError(""); }} placeholder="e.g. Wheat Seeds 50kg" />
            <CategoryField label="Category" value={form.category} onChange={(v) => {
              const gst = Number(categoryGst?.[v]);
              setForm((p) => {
                const next = { ...p, category: v };
                if (Number.isFinite(gst) && gst >= 0) {
                  const half = gst / 2;
                  next.cgst = String(half);
                  next.sgst = String(half);
                }
                return next;
              });
            }} categories={categories} onAddCategory={onAddCategory} onRemoveCategory={onRemoveCategory} />
            {/* The two prices sit side by side, directly under Category:
                they are the pair being compared, they share one GST rate, and
                each carries its own "includes GST" toggle. Discount moves
                down to the row with the other classification fields — it is
                not a price, it is a rule applied to one. */}
            <div className="grid grid-cols-2 gap-3 items-start">
              {/* Both store the tax-exclusive base price either way — ticking
                  "includes GST" only changes how the figure is typed in. */}
              <InclusivePriceField
                disabled={!canEditPrice}
                label="Sales Price (₹)"
                value={form.price}
                onChange={(v) => { setForm((p) => ({ ...p, price: v })); setFormError(""); }}
                cgst={form.cgst}
                sgst={form.sgst}
              />
              {/* COGS is computed from this figure, so it is stored net of GST
                  like every other price. */}
              <InclusivePriceField
                disabled={!canEditPrice}
                label="Purchase Price (₹)"
                value={form.purchasePrice || ""}
                onChange={(v) => setForm((p) => ({ ...p, purchasePrice: v }))}
                cgst={form.cgst}
                sgst={form.sgst}
                alwaysInclusive
              />
            </div>
            {/* Three columns for the short fields. Two columns left HSN alone
                beside an empty cell, and made the dialog taller than most
                laptop screens — the Save bar had to be pinned to stay
                reachable. Each of these is a number or a short code, so a
                narrower column costs nothing. */}
            <div className="grid grid-cols-3 gap-3">
              <Input label="CGST (%)" type="number" value={form.cgst} onChange={ff("cgst")} placeholder="0" hint="e.g. 9 for 9%" />
              <Input label="SGST (%)" type="number" value={form.sgst} onChange={ff("sgst")} placeholder="0" hint="e.g. 9 for 9%" />
              <Input label="Discount (%)" type="number" value={form.discount} onChange={ff("discount")} placeholder="0" hint="On the sales price" />
            </div>
            <div className="grid grid-cols-3 gap-3 items-start">
              <Input
                label="HSN Code"
                value={form.hsnCode || ""}
                onChange={(e) => setForm((p) => ({ ...p, hsnCode: e.target.value }))}
                placeholder="e.g. 3102"
                hint="GST HSN code"
              />
              <div>
                <label className="block text-xs font-semibold text-emerald-400/70 uppercase tracking-wide mb-1">Unit</label>
                <select
                  value={form.unit || "Piece"}
                  onChange={(e) => setForm((p) => ({ ...p, unit: e.target.value }))}
                  className="w-full border border-emerald-700/30 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 bg-emerald-900/30"
                >
                  {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-emerald-400/70 uppercase tracking-wide mb-1">
                  Expiry Date <span className="text-emerald-600/40 font-normal normal-case">(optional)</span>
                </label>
                <input
                  type="date"
                  value={form.expiryDate || ""}
                  onChange={(e) => setForm((p) => ({ ...p, expiryDate: e.target.value }))}
                  className="w-full border border-emerald-700/30 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 bg-emerald-900/30"
                />
                {form.expiryDate && (() => {
                  const es = expiryStatus(form.expiryDate);
                  if (!es) return null;
                  return (
                    <p className={`text-xs mt-1 font-semibold ${es.text}`}>
                      {es.days < 0 ? "⛔ Already expired!" : es.days <= 60 ? `⚠️ Expires in ${es.days} days` : `✓ ${es.days} remaining`}
                    </p>
                  );
                })()}
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <Input label="Current Stock" type="number" value={form.stock} onChange={ff("stock")} placeholder="0" />
              <Input label="Min Stock Limit" type="number" value={form.minStock} onChange={ff("minStock")} placeholder="0" />
            </div>
            {/* Error Message */}
            {formError && (
              <div className="p-3 rounded-xl bg-red-900/20 border border-red-700/30">
                <p className="text-sm text-red-400 font-semibold">⚠️ {formError}</p>
              </div>
            )}
            <div className="modal-footer flex gap-2">
              <Btn onClick={save} disabled={isSaving}>{isSaving ? "Saving..." : "Save"}</Btn>
              <Btn variant="secondary" onClick={() => setModal(null)}>Cancel</Btn>
            </div>
          </div>
        </Modal>
      )}

      {/* Bulk Modal */}
      {modal === "bulk" && (
        <Modal title="Add Multiple Items" onClose={() => setModal(null)} extraWide>
          <div className="space-y-4">
            <p className="text-sm t-muted">Fill rows below. Empty rows skipped. Scroll sideways for the GST and stock columns.</p>
            {bulkNewCat !== null && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-900/30 border border-emerald-500/30">
                <span className="text-xs font-semibold text-emerald-400">New Category:</span>
                <input
                  autoFocus
                  value={bulkNewCat}
                  onChange={(e) => setBulkNewCat(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") addBulkCategory();
                    else if (e.key === "Escape") { setBulkNewCat(null); setBulkNewCatRow(null); }
                  }}
                  className="flex-1 max-w-48 border border-emerald-700/30 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                  placeholder="New category name…"
                />
                <Btn size="sm" onClick={addBulkCategory} disabled={!bulkNewCat.trim()}>
                  Add
                </Btn>
                <Btn size="sm" variant="secondary" onClick={() => { setBulkNewCat(null); setBulkNewCatRow(null); }}>✕</Btn>
              </div>
            )}
            <label className="flex items-center gap-2 cursor-pointer select-none w-fit">
              <input
                type="checkbox"
                checked={bulkPriceIncl}
                disabled={!canEditPrice}
                onChange={(e) => toggleBulkIncl(e.target.checked)}
                className="accent-emerald-500 w-3.5 h-3.5"
              />
              <span className="text-xs text-emerald-400/70">
                Sales prices below include GST — the base price is worked out per row
              </span>
            </label>
            {/* The GST slabs, offered as a datalist rather than a fixed select:
                the five standard rates are one click away, and a rate that is
                not one of them can still simply be typed. */}
            <datalist id="bulk-gst-slabs">
              {GST_SLABS.map((r) => <option key={r} value={r} />)}
            </datalist>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="thead-sticky">
                  <tr>
                    {["Name *", "Category", "GST %", "HSN", "Unit",
                      bulkPriceIncl ? "Price (incl. GST)" : "Price",
                      "Disc%", "Stock", "Min", "Purchase ₹ (incl. GST)", "Expiry", ""].map((h) => (
                      <th key={h} className="text-left px-2 py-2 text-xs font-bold t-muted whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {bulkRows.map((row, idx) => (
                    <tr key={idx}>
                      <td className="px-1 py-1.5 align-top">
                        <input
                          value={row.name}
                          onChange={(e) => setBulkRows((p) => p.map((r, i) => i === idx ? { ...r, name: e.target.value } : r))}
                          className={`w-36 ${BULK_FIELD}`}
                          placeholder="Item name"
                        />
                      </td>
                      <td className="px-1 py-1.5 align-top">
                        <select
                          value={row.category}
                          onChange={(e) => {
                            const v = e.target.value;
                            if (v === "__add__") {
                              setBulkNewCat("");
                              setBulkNewCatRow(idx);
                            } else {
                              const gst = Number(categoryGst?.[v]);
                              const half = Number.isFinite(gst) && gst >= 0 ? gst / 2 : null;
                              setBulkRows((p) => p.map((r, i) => {
                                if (i !== idx) return r;
                                const next = {
                                  ...r,
                                  category: v,
                                  ...(half !== null ? { cgst: String(half), sgst: String(half) } : {}),
                                };
                                // New rates → both all-in figures split
                                // differently, cost included.
                                return half !== null ? bulkRowCosted(bulkRowPriced(next)) : next;
                              }));
                            }
                          }}
                          className={`w-28 ${BULK_FIELD} bg-emerald-900/30`}
                          // Every other cell in the row names itself; this one
                          // did not, so a screen reader announced only "Seeds"
                          // with no indication of which column or row it was.
                          aria-label={`Category for row ${idx + 1}`}
                        >
                          {/* Same trap as the single-item form: a <select>
                              already sitting on "+ Add new category…" fires no
                              change event when you pick it. Listing the row's
                              own category keeps a real option selected. */}
                          {row.category && !categories.includes(row.category) && (
                            <option value={row.category}>{row.category}</option>
                          )}
                          {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                          <option value="__add__">+ Add new category...</option>
                        </select>
                      </td>
                      {/* GST. The bulk grid had no GST column at all beyond raw
                          CGST/SGST boxes, so a sheet of items entered here
                          arrived with no HSN code and — if you did not know to
                          fill both halves — no tax either, and every GST
                          invoice raised against them was wrong. One TOTAL rate
                          is what is printed on a supplier's price list, so that
                          is what is typed; the halves are derived. */}
                      <td className="px-1 py-1.5 align-top">
                        <input
                          type="number"
                          min="0"
                          step="0.5"
                          list="bulk-gst-slabs"
                          // The TOTAL PERCENT, not gstRate() — that returns
                          // (cgst + sgst) / 100, a fraction, so typing 7 read
                          // back as 0.07. Worse than a cosmetic slip: the next
                          // edit halved the shrunken value, so the rate
                          // collapsed 7 -> 0.07 -> 0.035 with every touch and
                          // the saved rate went with it.
                          value={num(row.cgst) + num(row.sgst) || ""}
                          onChange={(e) => {
                            const half = (Number(e.target.value) || 0) / 2;
                            setBulkRows((p) => p.map((r, i) => {
                              if (i !== idx) return r;
                              // A rate edit changes the divisor, so an all-in
                              // figure has to be re-split off the SAME typed
                              // number — for the COST as well as the price.
                              // Re-splitting only the price left a cost typed
                              // before the rate was chosen stored gross, which
                              // understates profit on every later sale.
                              const rated = { ...r, cgst: String(half), sgst: String(half) };
                              return bulkRowCosted(bulkRowPriced(rated));
                            }));
                          }}
                          className={`w-20 ${BULK_FIELD}`}
                          placeholder="0"
                          aria-label={`Total GST % for row ${idx + 1}`}
                        />
                        {gstRate(row.cgst, row.sgst) > 0 && (
                          <div className="text-[10px] t-muted mt-0.5 whitespace-nowrap">
                            CGST {row.cgst} + SGST {row.sgst}
                          </div>
                        )}
                      </td>
                      <td className="px-1 py-1.5 align-top">
                        <input
                          value={row.hsnCode || ""}
                          onChange={(e) => setBulkRows((p) => p.map((r, i) => i === idx ? { ...r, hsnCode: e.target.value } : r))}
                          className={`w-20 ${BULK_FIELD}`}
                          placeholder="3102"
                          aria-label={`HSN code for row ${idx + 1}`}
                        />
                      </td>
                      <td className="px-1 py-1.5 align-top">
                        <select
                          value={row.unit || "Piece"}
                          onChange={(e) => setBulkRows((p) => p.map((r, i) => i === idx ? { ...r, unit: e.target.value } : r))}
                          className={`w-24 ${BULK_FIELD} bg-emerald-900/30`}
                          aria-label={`Unit for row ${idx + 1}`}
                        >
                          {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
                        </select>
                      </td>
                      {["price", "discount", "stock", "minStock"].map((k) => {
                        const w = k === "price" ? "w-24" : "w-16";
                        return (
                          <td key={k} className="px-1 py-1.5 align-top">
                            <input
                              type="number"
                              disabled={k === "price" && !canEditPrice}
                              value={k === "price" && bulkPriceIncl ? (row.priceDraft ?? row.price) : row[k]}
                              onChange={(e) => {
                                const v = e.target.value;
                                setBulkRows((p) => p.map((r, i) => {
                                  if (i !== idx) return r;
                                  if (k === "price") return bulkRowPriced(r, v);
                                  return { ...r, [k]: v };
                                }));
                              }}
                              className={`${w} ${BULK_FIELD}`}
                              placeholder="0"
                              aria-label={`${k} for row ${idx + 1}`}
                            />
                            {k === "price" && bulkPriceIncl && gstRate(row.cgst, row.sgst) > 0 && (
                              <div className="text-[10px] t-muted mt-0.5 whitespace-nowrap">
                                base {fmtCurrency(row.price)}
                              </div>
                            )}
                          </td>
                        );
                      })}
                      {/* Cost price. Stored net of GST like every other price,
                          because profit is computed from it — the row's own
                          rate does the converting when the "includes GST"
                          switch is on, exactly as the sales price does. */}
                      <td className="px-1 py-1.5 align-top">
                        <input
                          type="number"
                          disabled={!canEditPrice}
                          value={bulkPriceIncl ? (row.purchaseDraft ?? row.purchasePrice) : row.purchasePrice}
                          onChange={(e) => {
                            const v = e.target.value;
                            setBulkRows((p) => p.map((r, i) => i === idx ? bulkRowCosted(r, v) : r));
                          }}
                          className={`w-24 ${BULK_FIELD}`}
                          placeholder="0"
                          aria-label={`Purchase price for row ${idx + 1}`}
                        />
                        {bulkPriceIncl && gstRate(row.cgst, row.sgst) > 0 && num(row.purchasePrice) > 0 && (
                          <div className="text-[10px] t-muted mt-0.5 whitespace-nowrap">
                            base {fmtCurrency(row.purchasePrice)}
                          </div>
                        )}
                      </td>
                      <td className="px-1 py-1.5 align-top">
                        <input
                          type="date"
                          value={row.expiryDate || ""}
                          onChange={(e) => setBulkRows((p) => p.map((r, i) => i === idx ? { ...r, expiryDate: e.target.value } : r))}
                          className={`w-36 ${BULK_FIELD}`}
                          aria-label={`Expiry date for row ${idx + 1}`}
                        />
                      </td>
                      <td className="px-1 py-1.5 text-center align-top">
                        {bulkRows.length > 1 && (
                          <button
                            onClick={() => setBulkRows((p) => p.filter((_, i) => i !== idx))}
                            className="text-red-400 hover:opacity-80 px-2 py-1.5"
                            aria-label={`Remove row ${idx + 1}`}
                          >✕</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button onClick={addBulkRow} className="text-sm text-emerald-600 font-semibold">+ Add row</button>
            {bulkError && (
              <div className="p-3 rounded-xl bg-red-900/20 border border-red-700/30">
                <p className="text-sm text-red-400 font-semibold">⚠️ {bulkError}</p>
              </div>
            )}
            <div className="modal-footer flex gap-2">
              <Btn onClick={saveBulk} disabled={!bulkRows.some((r) => r.name.trim())}>
                Save {bulkRows.filter((r) => r.name.trim()).length} Items
              </Btn>
              <Btn variant="secondary" onClick={() => setModal(null)}>Cancel</Btn>
            </div>
          </div>
        </Modal>
      )}
      {/* Stock Update Modal */}
      {stockModal && (
        <Modal title={`Update Stock — ${stockModal.name}`} onClose={() => setStockModal(null)}>
          <div className="space-y-4">
            <p className="text-sm text-emerald-400/70">Current: <strong>{stockModal.stock} units</strong></p>
            <div className="flex gap-2">
              <button
                onClick={() => setStockDir("add")}
                className={`flex-1 py-2.5 rounded-xl text-sm font-semibold border transition-all ${
                  stockDir === "add" ? "text-white shadow-md border-transparent" : "bg-emerald-900/30 text-emerald-300 border-emerald-700/30"
                }`}
                style={stockDir === "add" ? { background: "linear-gradient(135deg,#059669,#10b981)" } : {}}
              >
                ➕ Add Stock
              </button>
              <button
                onClick={() => setStockDir("remove")}
                className={`flex-1 py-2.5 rounded-xl text-sm font-semibold border transition-all ${
                  stockDir === "remove" ? "bg-red-600 text-white border-red-500" : "bg-emerald-900/30 text-emerald-300 border-emerald-700/30"
                }`}
              >
                ➖ Remove Stock
              </button>
            </div>
            <Input label="Quantity" type="number" value={stockDelta} onChange={(e) => setStockDelta(e.target.value)} placeholder="Enter quantity" />
            <div className="flex gap-2">
              <Btn onClick={applyStock} disabled={!stockDelta}>Update</Btn>
              <Btn variant="secondary" onClick={() => setStockModal(null)}>Cancel</Btn>
            </div>
          </div>
        </Modal>
      )}

      {/* Batch management modal */}
      {batchModalItem && (
        <Modal title={`📦 Batches — ${batchModalItem.name}`} onClose={() => setBatchModalItem(null)} extraWide>
          <BatchList item={batchModalItem} onUpdate={() => {}} />
        </Modal>
      )}

      {/* Category manager modal */}
      {showCatManager && (
        <ManageCategoriesModal
          categories={categories}
          categoryGst={categoryGst}
          setCategoryGst={setCategoryGst}
          onAddCategory={onAddCategory}
          onRemoveCategory={onRemoveCategory}
          onClose={() => setShowCatManager(false)}
        />
      )}

      {/* Delete confirmation modal */}
      {deleteConfirm && (
        <Modal title="Delete Item" onClose={() => setDeleteConfirm(null)}>
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-red-900/20 border border-red-800/30">
              <p className="text-sm text-red-300 font-semibold mb-1">
                Are you sure you want to delete <strong>{deleteConfirm.name}</strong>?
              </p>
              <p className="text-xs text-red-400/70">This action cannot be undone. Current stock: {deleteConfirm.stock} units.</p>
            </div>
            <div className="flex gap-2 justify-end">
              <Btn variant="secondary" size="sm" onClick={() => setDeleteConfirm(null)}>Cancel</Btn>
              <button onClick={del} className="px-4 py-2 text-sm font-bold rounded-xl text-white bg-red-600 hover:bg-red-700 transition-colors shadow-md">
                Yes, Delete
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Restock notify modal */}
      {restockNotify && (
        <RestockNotifyModal
          item={restockNotify}
          customers={customers}
          storeInfo={storeInfo}
          onClose={() => setRestockNotify(null)}
        />
      )}
    </div>
  );
}
