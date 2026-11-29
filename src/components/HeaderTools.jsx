// ── Header tools: quick create, alerts, global search ─────────────────────────
// Three things a counter user does constantly that previously all required a
// sidebar trip first: start a new document, act on a stock/payment warning,
// and find a record. All three now work from any page.

import { useMemo, useRef, useState } from "react";
import { useDismissable, menuArrowKeys } from "../hooks/useDismissable";
import { Icon } from "./Icon";
import { fmtCurrency, num } from "../utils/helpers";
import { can } from "../utils/permissions";

const PANEL =
  "absolute right-0 mt-2 rounded-xl border t-border modal-bg shadow-xl z-50 p-1.5";
const ITEM =
  "w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-lg " +
  "text-left transition-all focus:outline-none t-secondary hover:opacity-80";

// ── Quick create ─────────────────────────────────────────────────────────────
export function QuickCreateMenu({ user, setPage, onNewInvoice }) {
  const { open, close, toggle, rootRef, triggerRef } = useDismissable();
  const panelRef = useRef(null);

  // Staff can raise invoices and add customers/items; the restricted pages
  // aren't offered here any more than they are in the sidebar.
  const actions = [
    // Split B2C / B2B, matching the two buttons on the Invoices page. The
    // distinction decides the numbering series and whether a buyer GSTIN is
    // demanded, so it has to be chosen up front rather than discovered after
    // the line items are in.
    { id: "invoice-b2c", label: "New B2C Invoice", icon: "invoice", run: () => onNewInvoice(false) },
    { id: "invoice-b2b", label: "New B2B Invoice", icon: "store", run: () => onNewInvoice(true) },
    { id: "items", label: "New Item", icon: "package", run: () => setPage("items") },
    { id: "customers", label: "New Customer", icon: "users", run: () => setPage("customers") },
    ...(can(user, "purchases")
      ? [{ id: "purchases", label: "New Purchase", icon: "cart", run: () => setPage("purchases") }]
      : []),
  ];

  return (
    <div className="relative" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        onClick={toggle}
        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold text-white t-btn-grad shadow-sm hover:opacity-90 transition-all"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Create new"
      >
        <span aria-hidden="true">+</span>
        <span className="hidden md:inline">New</span>
        <span className={`text-[9px] transition-all ${open ? "rotate-180" : ""}`} aria-hidden="true">▼</span>
      </button>
      {open && (
        <div ref={panelRef} role="menu" aria-label="Create new" onKeyDown={menuArrowKeys(panelRef)} className={`${PANEL} w-52`}>
          {actions.map((a) => (
            <button
              key={a.id}
              role="menuitem"
              type="button"
              onClick={() => { close(false); a.run(); }}
              className={ITEM}
            >
              <Icon name={a.icon} size={16} />
              <span>{a.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Alerts bell ──────────────────────────────────────────────────────────────
// Replaces three separate always-on badges. One control that stays the same
// width whether there is 1 alert or 300, and that says nothing at all when
// everything is fine.
export function AlertsBell({ lowStock, expiring, overdue, setPage, setItemsStockFilter }) {
  const { open, close, toggle, rootRef, triggerRef } = useDismissable();
  const panelRef = useRef(null);
  const total = lowStock + expiring + overdue;

  const rows = [
    {
      id: "low", icon: "⚠️", label: "Low Stock", count: lowStock, tone: "text-red-400",
      run: () => { setItemsStockFilter?.("low"); setPage("items"); },
    },
    { id: "exp", icon: "🕐", label: "Expiring soon", count: expiring, tone: "text-amber-400", run: () => setPage("items") },
    { id: "due", icon: "💰", label: "Overdue payments", count: overdue, tone: "text-purple-400", run: () => setPage("invoices") },
  ].filter((r) => r.count > 0);

  return (
    <div className="relative" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        onClick={toggle}
        className="relative flex items-center justify-center w-9 h-9 rounded-xl border t-border t-secondary hover:opacity-80 transition-all"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={total > 0 ? `Alerts: ${total} needing attention` : "Alerts: nothing needs attention"}
      >
        <span aria-hidden="true">🔔</span>
        {total > 0 && (
          <span
            className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center tabular"
            aria-hidden="true"
          >
            {total > 99 ? "99+" : total}
          </span>
        )}
      </button>
      {open && (
        <div ref={panelRef} role="menu" aria-label="Alerts" onKeyDown={menuArrowKeys(panelRef)} className={`${PANEL} w-64`}>
          {rows.length === 0 ? (
            <div className="px-3 py-4 text-sm t-muted text-center">Nothing needs attention ✓</div>
          ) : (
            rows.map((r) => (
              <button key={r.id} role="menuitem" type="button" onClick={() => { close(false); r.run(); }} className={`${ITEM} justify-between`}>
                <span className="flex items-center gap-2.5">
                  <span aria-hidden="true">{r.icon}</span>
                  <span>{r.label}</span>
                </span>
                <span className={`font-bold tabular ${r.tone}`}>{r.count}</span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

// ── Global search ────────────────────────────────────────────────────────────
// Each page already has its own search box; this one works from anywhere and
// crosses record types, which is what you want when a customer is standing
// there asking about "that invoice from last week".
export function GlobalSearch({ customers, items, invoices, setPage, setSearchPrefill, onOpenInvoice }) {
  const [q, setQ] = useState("");
  const { open, setOpen, close, rootRef, triggerRef } = useDismissable();
  const panelRef = useRef(null);

  const results = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (term.length < 2) return [];
    const hit = (v) => String(v ?? "").toLowerCase().includes(term);
    const out = [];
    // Capped per type so one noisy match set can't bury the others.
    for (const c of customers || []) {
      if (out.length >= 24) break;
      if (hit(c.name) || hit(c.phone)) out.push({ type: "Customer", id: c.id, title: c.name, sub: c.phone || "—", run: () => { setSearchPrefill?.(c.name); setPage("customers"); } });
    }
    for (const it of items || []) {
      if (out.length >= 24) break;
      if (hit(it.name) || hit(it.category) || hit(it.hsnCode)) {
        out.push({ type: "Item", id: it.id, title: it.name, sub: `${fmtCurrency(num(it.price))} · ${num(it.stock)} in stock`, run: () => { setSearchPrefill?.(it.name); setPage("items"); } });
      }
    }
    for (const inv of invoices || []) {
      if (out.length >= 24) break;
      const cust = (customers || []).find((c) => String(c.id) === String(inv.customerId));
      if (hit(inv.id) || hit(cust?.name)) {
        out.push({ type: "Invoice", id: inv.id, title: inv.id, sub: `${cust?.name || "—"} · ${fmtCurrency(num(inv.total))}`, run: () => onOpenInvoice?.(inv) });
      }
    }
    return out;
  }, [q, customers, items, invoices, setPage, setSearchPrefill, onOpenInvoice]);

  const pick = (r) => { setQ(""); close(false); r.run(); };

  return (
    <div className="relative flex-1 max-w-xs hidden md:block" ref={rootRef}>
      {/* Placeholder copy is sized to the field. The old text needed 238px
          in a box that offers 159, so it was clipped mid-word ("Search
          customers, items"). With a magnifier now sitting in the field the
          word "Search" is redundant; the space is better spent saying WHAT
          is searchable. The full list stays in the aria-label, which has no
          width limit. */}
      <input
        ref={triggerRef}
        type="search"
        value={q}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          // Enter on the box takes the first hit — the common case is that
          // what you typed is the thing you want.
          if (e.key === "Enter" && results[0]) { e.preventDefault(); pick(results[0]); }
          if (e.key === "ArrowDown") menuArrowKeys(panelRef)(e);
        }}
        placeholder="Customers, items…"
        aria-label="Search customers, items and invoices"
        aria-expanded={open && q.trim().length >= 2}
        className="w-full border t-border rounded-xl pl-9 pr-8 py-2 text-sm"
      />
      {/* Leading magnifier. Decorative only — the input already carries an
          aria-label, so announcing the icon too would just repeat it. It sits
          behind the field (pointer-events-none) so clicking it still focuses
          the input rather than swallowing the click. */}
      <span
        className="absolute left-3 top-1/2 -translate-y-1/2 t-muted opacity-60 pointer-events-none"
        aria-hidden="true"
      >
        <Icon name="search" size={15} />
      </span>
      {/* Our own clear button. The native one is hidden in index.css because
          Chromium paints it blue regardless of theme. */}
      {q && (
        <button
          type="button"
          onClick={() => { setQ(""); triggerRef.current?.focus(); }}
          aria-label="Clear search"
          title="Clear search"
          className="absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 flex items-center justify-center rounded t-muted hover:opacity-100 opacity-60 transition-all"
        >
          <svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden="true">
            <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 11 12l-6 5.59L6.41 19 12 13.41 17.59 19 19 17.59 13.41 12 19 6.41z" />
          </svg>
        </button>
      )}
      {open && q.trim().length >= 2 && (
        <div ref={panelRef} role="listbox" aria-label="Search results" onKeyDown={menuArrowKeys(panelRef)} className={`${PANEL} left-0 w-full max-h-80 overflow-y-auto`}>
          {results.length === 0 ? (
            <div className="px-3 py-4 text-sm t-muted text-center">No matches for “{q.trim()}”</div>
          ) : (
            results.map((r) => (
              <button
                key={`${r.type}-${r.id}`}
                role="option"
                type="button"
                onClick={() => pick(r)}
                className={`${ITEM} justify-between`}
              >
                <span className="min-w-0">
                  <span className="block truncate t-primary">{r.title}</span>
                  <span className="block text-xs t-muted truncate">{r.sub}</span>
                </span>
                <span className="text-[10px] uppercase tracking-wide t-muted flex-shrink-0 ml-2">{r.type}</span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
