// ── UI Components ─────────────────────────────────────────────────────────────
// Shared UI components used across all pages

import React, { useState, useEffect, useRef, useMemo, createContext, useContext, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { fmtCurrency, fmtDate, fmtDateTime, nowTimestamp, normalizeGstin, isValidGstin, hasGstin } from '../utils/helpers';

// ── Badge Component ───────────────────────────────────────────────────────────
// A pill. Two rules it has to keep wherever it is used, both of which it was
// breaking in the invoice list's status column:
//
//   w-fit            — badges are often stacked in a `flex flex-col`, where
//                      the default align-items:stretch makes every child fill
//                      the cell. The pills spanned the whole column instead of
//                      hugging their label, so a one-word status read as a
//                      wide bar. A set width opts out of that stretch.
//   whitespace-nowrap — "📦 Delivered" broke between the emoji and the word,
//                      leaving a two-line pill beside the single-line "✓ Paid"
//                      above it. A pill that wraps is not a pill.
//
// inline-flex + gap aligns the leading glyph with the text properly, rather
// than relying on the space character inside the label.
export function Badge({ children, color = "gray" }) {
  return (
    <span
      className={`inline-flex items-center gap-1 w-fit whitespace-nowrap
                  text-xs font-medium px-2 py-0.5 rounded-full badge-${color}`}
    >
      {children}
    </span>
  );
}

// ── Modal Component ───────────────────────────────────────────────────────────
export function Modal({ title, onClose, children, wide, extraWide }) {
  // Handle Escape key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  // ── Rendered through a portal, into <body> ──────────────────────────────────
  // Not a nicety. `position: fixed` is only relative to the VIEWPORT while no
  // ancestor establishes a containing block — and transform, filter,
  // backdrop-filter, perspective and will-change all do. The app's own page
  // transition put a transform on the wrapper around every page, and that
  // alone was enough to re-anchor every dialog in the app to that wrapper:
  // the bulk-add grid ended up 735px tall at y=131 in a 799px window, with its
  // bottom — Save button included — cut off.
  //
  // Fixing the one transform fixes today's bug. Portalling out of the page
  // entirely fixes the whole class of it: a dialog in <body> cannot be
  // re-anchored by anything a page does to its own subtree, whatever gets
  // added later.
  return createPortal(
    <div 
      className="modal-scrim fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-50 p-4" 
      style={{ backdropFilter: "blur(4px)" }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      {/* Every add/edit dialog in the app is this component, so the entrance
          is written once here rather than seven times. The panel scales up
          from the centre while the scrim fades, which is what makes it read
          as opening rather than as appearing.

          Enter only, no exit: an exit animation means keeping the dialog
          mounted after it has been dismissed, and a dialog that lingers after
          you close it is worse than one that simply goes. */}
      <div className={`modal-panel modal-bg rounded-2xl shadow-2xl w-full ${extraWide ? "max-w-4xl" : wide ? "max-w-2xl" : "max-w-lg"} max-h-[92vh] overflow-y-auto`} style={{ border:"1px solid" }}>
        <div className="modal-header flex items-center justify-between p-5" style={{ borderRadius:"16px 16px 0 0" }}>
          <h2 id="modal-title" className="text-base font-semibold text-emerald-200">{title}</h2>
          <button 
            onClick={onClose} 
            className="text-emerald-500/50 hover:text-emerald-300 text-2xl w-8 h-8 flex items-center justify-center rounded-full hover:bg-emerald-900/30"
            aria-label="Close modal"
          >
            &times;
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>,
    document.body
  );
}

// ── Input Component ───────────────────────────────────────────────────────────
// `className` is pulled out of props rather than left in the spread: the spread
// is applied AFTER the base className below, so a caller passing one used to
// replace the field's entire styling instead of adding to it. Merged, a caller
// can reserve room for an adornment (the login page's reveal button) without
// losing the border, padding and focus ring.
// `size` is a real prop rather than something a caller patches on through
// `className`. Tailwind emits `text-base` BEFORE `text-sm`, so a passed-in
// `text-base` loses the cascade to the default and silently does nothing —
// class-order overrides are a trap here, and this is the honest way to offer
// a bigger field.
const INPUT_SIZES = {
  md: { field: "px-3 py-2.5 text-sm rounded-xl", label: "text-xs mb-1", pad: "pr-11" },
  lg: { field: "px-4 py-3.5 text-base rounded-xl", label: "text-sm mb-1.5", pad: "pr-12" },
};

export function Input({ label, error, hint, id, className = "", adornment, size = "md", ...props }) {
  const inputId = id || `input-${label?.replace(/\s+/g, '-').toLowerCase()}`;
  const sz = INPUT_SIZES[size] || INPUT_SIZES.md;
  return (
    <div>
      {label && (
        <label 
          htmlFor={inputId}
          className={`block ${sz.label} font-semibold text-emerald-400/70 uppercase tracking-wide`}
        >
          {label}
        </label>
      )}
      {/* The adornment is positioned against the INPUT, not against the field
          group. The login page used to place its reveal button on the group
          with a hardcoded top-[30px] to clear the label — which left it
          sitting low, and drifted further the moment anything changed the
          label's height. The A-/A+ control changes exactly that: the label is
          in rem and the offset was in px, so at 140% text the icon fell well
          below the field. Centred on the input, it is right at every size. */}
      <div className="relative">
        <input 
          id={inputId}
          className={`w-full border ${sz.field} focus:outline-none focus:ring-2 transition-all text-emerald-100 placeholder:text-emerald-600/40 ${
            error 
              ? "border-red-700/40 focus:ring-red-500/30 bg-red-900/20" 
              : "border-emerald-700/30 focus:ring-emerald-500/30 focus:border-emerald-500/50 bg-emerald-900/30"
          } ${className}`}
          aria-invalid={!!error}
          aria-describedby={error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined}
          {...props} 
        />
        {adornment && (
          <span className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center">
            {adornment}
          </span>
        )}
      </div>
      {error && <p id={`${inputId}-error`} className="text-xs text-red-400 mt-1" role="alert">{error}</p>}
      {hint && !error && <p id={`${inputId}-hint`} className="text-xs text-emerald-500/50 mt-1">{hint}</p>}
    </div>
  );
}

// ── SelectField Component ─────────────────────────────────────────────────────
export function SelectField({ label, options, id, ...props }) {
  const selectId = id || `select-${label?.replace(/\s+/g, '-').toLowerCase()}`;
  return (
    <div>
      {label && (
        <label 
          htmlFor={selectId}
          className="block text-xs font-semibold text-emerald-400/70 uppercase tracking-wide mb-1"
        >
          {label}
        </label>
      )}
      <select 
        id={selectId}
        className="w-full border border-emerald-700/30 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 bg-emerald-900/30 text-emerald-100" 
        {...props}
      >
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}

// ── Button Component ──────────────────────────────────────────────────────────
// `...rest` forwards aria-label, title, data-* and friends. Without it they
// were dropped, leaving every icon-only Btn in the app with no accessible name.
export function Btn({ children, onClick, variant = "primary", size = "md", disabled, className = "", type = "button", ...rest }) {
  // whitespace-nowrap, and deliberately NOT shrink-0. In a flex row with no
  // room a button was squeezed below its own content width and its label
  // wrapped — "Download PDF" over two lines, "Simple" broken into four, one
  // letter per line. nowrap alone fixes that: a flex item's automatic minimum
  // size is its min-content width, and with nowrap that is the whole label,
  // so it cannot be squeezed any further.
  //
  // shrink-0 was added here too at first and was both redundant and harmful:
  // it made every button in a table's ACTIONS column rigid, the column
  // narrowed from 224px to 114px, and five buttons landed on five separate
  // lines — turning 91px invoice rows into 231px ones.
  const base = "rounded-xl font-semibold transition-all focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-emerald-500 inline-flex items-center justify-center gap-1.5 whitespace-nowrap";
  // `xs` existed at one call site (the backup table's Restore button) but not
  // here, so sz["xs"] was undefined and the literal string "undefined" went
  // into the class list. The button rendered with NO padding and NO font size,
  // inheriting the table's — which is why its label sat flush against its own
  // border. A missing key has to be visible, not silently styleless.
  const sz = {
    xs: "px-2.5 py-1 text-[11px]",
    sm: "px-3 py-1.5 text-xs",
    md: "px-4 py-2.5 text-sm",
    lg: "px-6 py-3 text-sm"
  };
  const v = { 
    primary: "bg-gradient-to-r from-emerald-600 to-emerald-800 hover:from-emerald-500 hover:to-emerald-700 text-white shadow-md", 
    secondary: "bg-emerald-900/40 hover:bg-emerald-800/50 text-emerald-300 border border-emerald-700/30", 
    danger: "bg-red-900/30 hover:bg-red-900/50 text-red-400 border border-red-800/40", 
    outline: "border border-emerald-700/30 hover:bg-emerald-800/30 hover:border-emerald-500/40 text-emerald-300 bg-emerald-900/30" 
  };
  
  return (
    <button 
      type={type}
      onClick={onClick} 
      disabled={disabled} 
      // Falling back rather than interpolating undefined: an unknown size or
      // variant now looks like an ordinary button instead of an unstyled one.
      className={`${base} ${sz[size] || sz.md} ${v[variant] || v.primary} ${disabled ? "opacity-40 cursor-not-allowed" : ""} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

// ── Toast Notification System ─────────────────────────────────────────────────
const ToastContext = createContext();

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  
  const showToast = useCallback((message, type = "success", duration = 3000) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, duration);
  }, []);

  return (
    <ToastContext.Provider value={showToast}>
      {children}
      {/* Toast Container */}
      <div className="fixed bottom-4 right-4 z-[9999] flex flex-col gap-2 max-w-sm" role="region" aria-label="Notifications">
        {/* The surface is .t-toast (see buildCSS): an opaque theme panel with a
            coloured left edge. These were bg-emerald-900/90 and friends, which
            on the light themes rendered as a 9% wash the text vanished into. */}
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="alert"
            aria-live={toast.type === 'error' ? 'assertive' : 'polite'}
            className={`flex items-center gap-3 px-4 py-3 rounded-xl animate-slide-in t-toast ${
              toast.type === "success"
                ? "t-toast-success"
                : toast.type === "error"
                ? "t-toast-error"
                : toast.type === "warning"
                ? "t-toast-warning"
                : "t-toast-info"
            }`}
          >
            {/* Success draws its tick rather than printing a ✓.
                Everything in the app that succeeds WITHOUT being a money
                transaction lands here — an item added, a customer added,
                stock adjusted, twenty rows imported — so putting the drawn
                mark in the toast gives all of them the same confirmation
                without a single call site changing, and without the
                full-screen overlay that would make a run of twenty adds take
                forty seconds of standing still. */}
            {toast.type === "success" ? (
              <svg className="t-toast-icon toast-tick" viewBox="0 0 24 24" aria-hidden="true">
                <circle className="toast-tick-ring" cx="12" cy="12" r="10" />
                <path className="toast-tick-mark" d="M7 12.5 L10.5 16 L17 9" />
              </svg>
            ) : (
              <span className="text-lg t-toast-icon" aria-hidden="true">
                {toast.type === "error" ? "✕" : toast.type === "warning" ? "⚠️" : "ℹ️"}
              </span>
            )}
            <span className="text-sm font-medium">{toast.message}</span>
          </div>
        ))}
      </div>
      <style>{`
        @keyframes slide-in {
          from { transform: translateX(100%); opacity: 0; }
          to { transform: translateX(0); opacity: 1; }
        }
        .animate-slide-in { animation: slide-in 0.3s ease-out; }
      `}</style>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    // Return a no-op function if used outside provider
    return () => console.warn('useToast must be used within ToastProvider');
  }
  return context;
}

// ── Quick Add Customer Modal ──────────────────────────────────────────────────
/**
 * `requireGstin` is set when the caller is raising a B2B invoice: a customer
 * added mid-sale then had no way to record a GSTIN at all, so the invoice
 * could not be completed without abandoning it and editing the customer.
 */
export function QuickAddCustomerModal({ prefill, onSave, onClose, requireGstin = false }) {
  const [form, setForm] = useState({ name: prefill || "", phone: "", aadhar: "", email: "", address: "", gstin: "" });
  const [errors, setErrors] = useState({});
  const ff = (k) => (e) => { setForm((p) => ({ ...p, [k]: e.target.value })); setErrors((p) => ({ ...p, [k]: undefined })); };
  // Uppercased as it is typed, the way the number is always written.
  const ffGstin = (e) => { setForm((p) => ({ ...p, gstin: normalizeGstin(e.target.value) })); setErrors((p) => ({ ...p, gstin: undefined })); };

  const validate = () => {
    const e = {};
    if (!form.name.trim()) e.name = "Name is required";
    if (requireGstin && !hasGstin(form.gstin)) {
      e.gstin = "A B2B invoice needs the buyer's GSTIN";
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const save = () => { if (!validate()) return; onSave(form); };
  
  return (
    <Modal title="➕ Add New Customer" onClose={onClose}>
      <div className="space-y-3">
        <Input label="Name *" value={form.name} onChange={ff("name")} error={errors.name} placeholder="Customer name" autoFocus />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Phone" value={form.phone} onChange={ff("phone")} placeholder="9876543210" />
          <Input label="Email" value={form.email} onChange={ff("email")} placeholder="email@example.com" />
        </div>
        <Input label="Aadhar Number" value={form.aadhar} onChange={ff("aadhar")} placeholder="XXXX XXXX XXXX" />
        <Input label="Address" value={form.address} onChange={ff("address")} placeholder="Full address" />
        <Input
          label={requireGstin ? "GSTIN *" : "GSTIN (for B2B)"}
          value={form.gstin}
          onChange={ffGstin}
          error={errors.gstin}
          maxLength={15}
          placeholder="33AACCA1234A1Z5"
          hint={hasGstin(form.gstin) && !isValidGstin(form.gstin)
            ? "Doesn't look like a GSTIN (15 characters) — double-check it, but it will still save."
            : requireGstin ? "Required — this is a B2B invoice" : "Optional — for registered dealers"}
        />
        <div className="flex gap-2 pt-1">
          <Btn onClick={save}>Save & Select</Btn>
          <Btn variant="secondary" onClick={onClose}>Cancel</Btn>
        </div>
      </div>
    </Modal>
  );
}

// ── Customer Combobox ─────────────────────────────────────────────────────────
export function CustomerCombobox({ customers, value, onChange, onAddCustomer, requireGstin = false }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const ref = useRef(null);

  const selected = value ? customers.find((c) => String(c.id) === String(value)) : null;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return customers;
    const matches = customers.filter((c) =>
      (c.name || "").toLowerCase().includes(q) ||
      (c.phone || "").includes(q) ||
      (c.aadhar || "").replace(/\s/g, "").includes(q.replace(/\s/g, ""))
    );
    return [...matches].sort((a, b) => {
      const aStarts = (a.name || "").toLowerCase().startsWith(q) ? 0 : 1;
      const bStarts = (b.name || "").toLowerCase().startsWith(q) ? 0 : 1;
      return aStarts - bStarts;
    });
  }, [query, customers]);

  const select = (c) => { onChange(c.id); setQuery(""); setOpen(false); };
  const clear = () => { onChange(""); setQuery(""); };

  const handleQuickAdd = (form) => {
    const newCust = onAddCustomer(form);
    onChange(newCust.id);
    setQuery(""); setOpen(false); setShowQuickAdd(false);
  };

  return (
    <div ref={ref} className="relative">
      <label className="block text-xs font-semibold text-emerald-400/70 uppercase tracking-wide mb-1">Select Customer *</label>
      {selected && !open ? (
        <div className="flex items-center justify-between border border-emerald-700/30 rounded-xl px-3 py-2.5 bg-emerald-900/20">
          <div>
            <p className="text-sm font-semibold text-emerald-100">{selected.name}</p>
            <p className="text-xs text-emerald-400/70">{selected.phone}{selected.aadhar ? ` · ${selected.aadhar}` : ""}</p>
          </div>
          <button onClick={clear} className="text-emerald-500/50 hover:text-red-400 text-lg ml-2" aria-label="Clear selection">✕</button>
        </div>
      ) : (
        <div className="relative">
          <input
            autoFocus={open}
            className="w-full border border-emerald-700/30 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 bg-emerald-900/30"
            placeholder="Search by name, phone or Aadhar…"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 200)}
            aria-expanded={open}
            aria-haspopup="listbox"
          />
          {open && (
            <div className="combobox-drop" role="listbox">
              {filtered.length === 0 && (
                <p className="px-4 py-2.5 text-sm text-emerald-500/50 italic">No customers match "{query}"</p>
              )}
              {filtered.map((c) => (
                <div key={c.id} className="combobox-item px-4 py-2.5 cursor-pointer" role="option" onMouseDown={() => select(c)}>
                  <p className="text-sm font-semibold text-emerald-100">{c.name}</p>
                  <p className="text-xs text-emerald-500/50">{c.phone}{c.aadhar ? ` · Aadhar: ${c.aadhar}` : ""}</p>
                </div>
              ))}
              <div
                className="px-4 py-3 cursor-pointer border-t border-emerald-700/20 flex items-center gap-2"
                style={{ background: "linear-gradient(135deg,rgba(16,185,129,.06),rgba(99,102,241,.04))" }}
                onMouseDown={(e) => { e.preventDefault(); setOpen(false); setShowQuickAdd(true); }}
              >
                <span className="w-6 h-6 rounded-full flex items-center justify-center text-white text-sm font-bold shadow-sm" style={{ background: "linear-gradient(135deg,#059669,#4f46e5)" }}>+</span>
                <div>
                  <p className="text-sm font-semibold text-emerald-400">Add New Customer</p>
                  {query.trim() && <p className="text-xs text-emerald-500/50">Create "{query}" as a new customer</p>}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
      {showQuickAdd && (
        <QuickAddCustomerModal
          prefill={query}
          requireGstin={requireGstin}
          onSave={handleQuickAdd}
          onClose={() => setShowQuickAdd(false)}
        />
      )}
    </div>
  );
}

// ── Item Combobox ─────────────────────────────────────────────────────────────
export function ItemCombobox({ items, value, onChange }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const blurTimer = useRef(null);

  const selected = items.find((i) => String(i.id) === String(value));

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    const matches = items.filter((i) =>
      (i.name || "").toLowerCase().includes(q) ||
      (i.category || "").toLowerCase().includes(q)
    );
    return [...matches].sort((a, b) => {
      const aName = (a.name || "").toLowerCase();
      const bName = (b.name || "").toLowerCase();
      const aScore = aName === q ? 0 : aName.startsWith(q) ? 1 : aName.includes(q) ? 2 : 3;
      const bScore = bName === q ? 0 : bName.startsWith(q) ? 1 : bName.includes(q) ? 2 : 3;
      return aScore - bScore;
    });
  }, [query, items]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    if (open) document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  const select = (i) => {
    if (blurTimer.current) clearTimeout(blurTimer.current);
    onChange(String(i.id));
    setQuery("");
    setOpen(false);
  };
  const clear = () => { onChange(""); setQuery(""); };

  return (
    <div ref={ref} className="relative flex-1">
      {selected && !open ? (
        <div className="flex items-center justify-between border border-emerald-700/30 rounded-xl px-3 py-2.5 bg-emerald-900/20">
          <div>
            <p className="text-sm font-semibold text-emerald-100">{selected.name}</p>
            <p className="text-xs text-emerald-400/70">
              {fmtCurrency(selected.price)} · {selected.stock === 0 ? "Out of stock" : `${selected.stock} in stock`}
              {selected.category ? ` · ${selected.category}` : ""}
            </p>
          </div>
          <button onClick={clear} className="text-emerald-500/50 hover:text-red-400 text-lg ml-2" aria-label="Clear selection">✕</button>
        </div>
      ) : (
        <div className="relative">
          <input
            autoFocus
            className="w-full border border-emerald-700/30 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 bg-emerald-900/30"
            placeholder="Search by item name or category…"
            value={query}
            onChange={(e) => { if (blurTimer.current) clearTimeout(blurTimer.current); setQuery(e.target.value); setOpen(true); }}
            onFocus={() => { if (blurTimer.current) clearTimeout(blurTimer.current); setOpen(true); }}
            onBlur={() => { blurTimer.current = setTimeout(() => setOpen(false), 300); }}
            aria-expanded={open}
            aria-haspopup="listbox"
          />
          {open && filtered.length > 0 && (
            <div className="combobox-drop" role="listbox">
              {filtered.map((i) => (
                <div 
                  key={i.id} 
                  className={`combobox-item px-4 py-2.5 cursor-pointer ${i.stock === 0 ? "opacity-40" : ""}`} 
                  role="option"
                  onMouseDown={() => { if (i.stock > 0) select(i); }}
                >
                  <p className="text-sm font-semibold text-emerald-100">{i.name}</p>
                  <p className="text-xs text-emerald-500/50">
                    {fmtCurrency(i.price)} · {i.stock === 0 ? "Out of stock" : `${i.stock} in stock`}
                    {i.category ? ` · ${i.category}` : ""}
                  </p>
                </div>
              ))}
            </div>
          )}
          {open && query.trim() && filtered.length === 0 && (
            <div className="combobox-drop">
              <p className="px-4 py-4 text-sm text-emerald-500/50 italic text-center">No items match "{query}"</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Record Payment Modal ──────────────────────────────────────────────────────
export function RecordPaymentModal({ invoice, onRecord, onClose }) {
  const balance = invoice.total - (invoice.paidAmount || 0);
  const [amount, setAmount] = useState(balance > 0 ? balance : 0);
  const [method, setMethod] = useState("cash");
  const [note, setNote] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  // Don't allow payment if already fully paid
  if (balance <= 0) {
    return (
      <Modal title={`💵 Record Payment — ${invoice.id}`} onClose={onClose}>
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-emerald-900/20 border border-emerald-700/20 text-center">
            <p className="text-emerald-400 font-semibold">✅ This invoice is already fully paid!</p>
            <p className="text-sm text-emerald-500/70 mt-1">Total: {fmtCurrency(invoice.total)} | Paid: {fmtCurrency(invoice.paidAmount || 0)}</p>
          </div>
          <Btn variant="secondary" onClick={onClose} className="w-full">Close</Btn>
        </div>
      </Modal>
    );
  }
  
  const handleSubmit = () => {
    if (isSubmitting) return; // Prevent double-click
    if (amount <= 0 || amount > balance) return;
    
    setIsSubmitting(true);
    onRecord(invoice.id, amount, method, note);
    onClose(); // Close modal after recording
  };
  
  return (
    <Modal title={`💵 Record Payment — ${invoice.id}`} onClose={onClose}>
      <div className="space-y-4">
        <div className="p-3 rounded-xl bg-emerald-900/20 border border-emerald-700/20">
          <div className="flex justify-between items-center">
            <span className="text-sm text-emerald-400/70">Invoice Total</span>
            <span className="font-bold text-emerald-300">{fmtCurrency(invoice.total)}</span>
          </div>
          <div className="flex justify-between items-center mt-1">
            <span className="text-sm text-emerald-400/70">Already Paid</span>
            <span className="font-bold text-emerald-400">{fmtCurrency(invoice.paidAmount || 0)}</span>
          </div>
          <div className="flex justify-between items-center mt-1 pt-2 border-t border-emerald-700/20">
            <span className="text-sm font-bold text-amber-400">Balance Due</span>
            <span className="font-bold text-amber-400">{fmtCurrency(balance)}</span>
          </div>
        </div>
        
        <Input 
          label="Payment Amount" 
          type="number" 
          value={amount} 
          onChange={(e) => setAmount(Number(e.target.value))}
          min={1}
          max={balance}
        />
        
        <div>
          <label className="block text-xs font-semibold text-emerald-400/70 uppercase tracking-wide mb-2">Payment Method</label>
          <div className="flex gap-2">
            {[
              { id: "cash", label: "💵 Cash", color: "emerald" },
              { id: "upi", label: "📱 UPI", color: "purple" },
            ].map((m) => (
              <button
                key={m.id}
                onClick={() => setMethod(m.id)}
                className={`flex-1 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                  method === m.id
                    ? m.color === "emerald" 
                      ? "bg-emerald-600 text-white shadow-md" 
                      : "bg-purple-600 text-white shadow-md"
                    : "bg-emerald-900/30 text-emerald-400 border border-emerald-700/30 hover:bg-emerald-900/50"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
        
        <Input 
          label="Note (optional)" 
          value={note} 
          onChange={(e) => setNote(e.target.value)}
          placeholder="Payment note..."
        />
        
        <div className="flex gap-2 pt-2">
          <Btn onClick={handleSubmit} disabled={amount <= 0 || amount > balance || isSubmitting}>
            {isSubmitting ? "Recording..." : `Record Payment ${fmtCurrency(amount)}`}
          </Btn>
          <Btn variant="secondary" onClick={onClose} disabled={isSubmitting}>Cancel</Btn>
        </div>
      </div>
    </Modal>
  );
}

// ── Delete Confirmation Modal ─────────────────────────────────────────────────
export function DeleteConfirmModal({ title, itemName, onConfirm, onClose }) {
  return (
    <Modal title={title || "Delete Item"} onClose={onClose}>
      <div className="space-y-4">
        <div className="p-4 rounded-xl bg-red-900/20 border border-red-800/30">
          <p className="text-sm text-red-300 font-semibold mb-1">
            Are you sure you want to delete <strong>{itemName}</strong>?
          </p>
          <p className="text-xs text-red-400/70">This action cannot be undone.</p>
        </div>
        <div className="flex gap-2 justify-end">
          <Btn variant="secondary" size="sm" onClick={onClose}>Cancel</Btn>
          <button 
            onClick={onConfirm} 
            className="px-4 py-2 text-sm font-bold rounded-xl text-white bg-red-600 hover:bg-red-700 transition-colors shadow-md"
          >
            Yes, Delete
          </button>
        </div>
      </div>
    </Modal>
  );
}

export default {
  Badge,
  Modal,
  Input,
  SelectField,
  Btn,
  ToastProvider,
  useToast,
  QuickAddCustomerModal,
  CustomerCombobox,
  ItemCombobox,
  RecordPaymentModal,
  DeleteConfirmModal,
  QuickAddCompanyModal,
  CompanyCombobox,
  PurchaseItemCombobox,
};

// ── Purchase Item Combobox ────────────────────────────────────────────────────
export function PurchaseItemCombobox({ items, value, onChange }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const blurTimer = useRef(null);

  const selected = items.find((i) => String(i.id) === String(value));

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    const matches = items.filter((i) =>
      (i.name || "").toLowerCase().includes(q) ||
      (i.category || "").toLowerCase().includes(q)
    );
    return [...matches].sort((a, b) => {
      const aName = (a.name || "").toLowerCase();
      const bName = (b.name || "").toLowerCase();
      const aCat = (a.category || "").toLowerCase();
      const bCat = (b.category || "").toLowerCase();
      const aScore = aName === q ? 0 : aName.startsWith(q) ? 1 : aName.includes(q) ? 2 : aCat.includes(q) ? 3 : 4;
      const bScore = bName === q ? 0 : bName.startsWith(q) ? 1 : bName.includes(q) ? 2 : bCat.includes(q) ? 3 : 4;
      return aScore - bScore;
    });
  }, [query, items]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    if (open) document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  const select = (i) => {
    if (blurTimer.current) clearTimeout(blurTimer.current);
    onChange(String(i.id));
    setQuery("");
    setOpen(false);
  };
  const clear = () => { onChange(""); setQuery(""); };

  return (
    <div ref={ref} className="relative flex-1">
      {selected && !open ? (
        <div className="flex items-center justify-between border border-emerald-700/30 rounded-xl px-3 py-2.5 bg-emerald-900/20">
          <div>
            <p className="text-sm font-semibold text-emerald-100">{selected.name}</p>
            <p className="text-xs text-emerald-400/70">{fmtCurrency(selected.price)}{selected.category ? ` · ${selected.category}` : ""}</p>
          </div>
          <button onClick={clear} className="text-emerald-500/50 hover:text-red-400 text-lg ml-2">✕</button>
        </div>
      ) : (
        <div className="relative">
          <input
            autoFocus
            className="w-full border border-emerald-700/30 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 bg-emerald-900/30"
            placeholder="Search purchase items by name or category…"
            value={query}
            onChange={(e) => { if (blurTimer.current) clearTimeout(blurTimer.current); setQuery(e.target.value); setOpen(true); }}
            onFocus={() => { if (blurTimer.current) clearTimeout(blurTimer.current); setOpen(true); }}
            onBlur={() => { blurTimer.current = setTimeout(() => setOpen(false), 300); }}
          />
          {open && filtered.length > 0 && (
            <div key={query} className="combobox-drop">
              {filtered.map((i) => (
                <div key={i.id} className="combobox-item px-4 py-2.5 cursor-pointer" onMouseDown={() => select(i)}>
                  <p className="text-sm font-semibold text-emerald-100">{i.name}</p>
                  <p className="text-xs text-emerald-500/50">{fmtCurrency(i.price)}{i.category ? ` · ${i.category}` : ""}</p>
                </div>
              ))}
            </div>
          )}
          {open && query.trim() && filtered.length === 0 && (
            <div className="combobox-drop">
              <p className="px-4 py-4 text-sm text-emerald-500/50 italic text-center">No purchase items match "{query}"</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Quick Add Company Modal ───────────────────────────────────────────────────
export function QuickAddCompanyModal({ prefill, onSave, onClose }) {
  const [form, setForm] = useState({ name: prefill || "", phone: "", email: "", address: "", gstin: "" });
  const ff = (k) => (e) => setForm((p) => ({ ...p, [k]: e.target.value }));
  return (
    <Modal title="+ Add New Company" onClose={onClose}>
      <div className="space-y-3">
        <Input label="Company Name *" value={form.name} onChange={ff("name")} placeholder="Company name" />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Phone" value={form.phone} onChange={ff("phone")} placeholder="Phone number" />
          <Input label="GSTIN" value={form.gstin} onChange={ff("gstin")} placeholder="GST number" />
        </div>
        <Input label="Email" value={form.email} onChange={ff("email")} placeholder="email@company.com" />
        <Input label="Address" value={form.address} onChange={ff("address")} placeholder="Full address" />
        <div className="flex gap-2 pt-2"><Btn onClick={() => { if (form.name.trim()) onSave(form); }} disabled={!form.name.trim()}>Save Company</Btn><Btn variant="secondary" onClick={onClose}>Cancel</Btn></div>
      </div>
    </Modal>
  );
}

// ── Company Combobox (search by name / phone / GSTIN + inline add) ────────────
export function CompanyCombobox({ companies, value, onChange, onAddCompany }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const ref = useRef(null);

  const selected = value ? companies.find((c) => String(c.id) === String(value)) : null;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return companies;
    return companies.filter((c) =>
      (c.name || "").toLowerCase().includes(q) ||
      (c.phone || "").includes(q) ||
      (c.gstin || "").toLowerCase().includes(q)
    );
  }, [query, companies]);

  const select = (c) => { onChange(c.id); setQuery(""); setOpen(false); };
  const clear = () => { onChange(""); setQuery(""); };

  const handleQuickAdd = (form) => {
    const newComp = onAddCompany(form);
    onChange(newComp.id);
    setQuery(""); setOpen(false); setShowQuickAdd(false);
  };

  return (
    <div ref={ref} className="relative">
      <label className="block text-xs font-semibold text-emerald-400/70 uppercase tracking-wide mb-1">Select Company *</label>
      {selected && !open ? (
        <div className="flex items-center justify-between border border-emerald-700/30 rounded-xl px-3 py-2.5 bg-emerald-900/20">
          <div>
            <p className="text-sm font-semibold text-emerald-100">{selected.name}</p>
            <p className="text-xs text-emerald-400/70">{selected.phone}{selected.gstin ? ` · GSTIN: ${selected.gstin}` : ""}</p>
          </div>
          <button onClick={clear} className="text-emerald-500/50 hover:text-red-400 text-lg ml-2">✕</button>
        </div>
      ) : (
        <div className="relative">
          <input
            autoFocus={open}
            className="w-full border border-emerald-700/30 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/30 bg-emerald-900/30"
            placeholder="Search by company name, phone or GSTIN…"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 300)}
          />
          {open && (
            <div className="combobox-drop">
              {filtered.length === 0 && (
                <p className="px-4 py-2.5 text-sm text-emerald-500/50 italic">No companies match "{query}"</p>
              )}
              {filtered.map((c) => (
                <div key={c.id} className="combobox-item px-4 py-2.5 cursor-pointer" onMouseDown={() => select(c)}>
                  <p className="text-sm font-semibold text-emerald-100">{c.name}</p>
                  <p className="text-xs text-emerald-500/50">{c.phone}{c.gstin ? ` · GSTIN: ${c.gstin}` : ""}</p>
                </div>
              ))}
              <div
                className="px-4 py-3 cursor-pointer border-t border-emerald-700/20 flex items-center gap-2"
                style={{ background: "linear-gradient(135deg,rgba(16,185,129,.06),rgba(99,102,241,.04))" }}
                onMouseDown={(e) => { e.preventDefault(); setOpen(false); setShowQuickAdd(true); }}
              >
                <span className="w-6 h-6 rounded-full flex items-center justify-center text-white text-sm font-bold shadow-sm" style={{ background: "linear-gradient(135deg,#059669,#4f46e5)" }}>+</span>
                <div>
                  <p className="text-sm font-semibold text-emerald-400">Add New Company</p>
                  {query.trim() && <p className="text-xs text-emerald-500/50">Create "{query}" as a new company</p>}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
      {showQuickAdd && (
        <QuickAddCompanyModal
          prefill={query}
          onSave={handleQuickAdd}
          onClose={() => setShowQuickAdd(false)}
        />
      )}
    </div>
  );
}
