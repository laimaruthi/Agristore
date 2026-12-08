// ── Header tools: quick create, alerts, global search ─────────────────────────
// Three things a counter user does constantly that previously all required a
// sidebar trip first: start a new document, act on a stock/payment warning,
// and find a record. All three now work from any page.

import { useEffect, useMemo, useRef, useState, useLayoutEffect } from "react";
import { useDismissable, menuArrowKeys } from "../hooks/useDismissable";
import { Icon } from "./Icon";
import { fmtCurrency, num } from "../utils/helpers";

const PANEL =
  "absolute right-0 mt-2 rounded-xl border t-border modal-bg shadow-xl z-50 p-1.5 anim-drop";
const ITEM =
  "w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-lg " +
  "text-left transition-all focus:outline-none t-secondary hover:opacity-80";

// ── Quick create ─────────────────────────────────────────────────────────────
/**
 * Create a B2C invoice, straight from the header.
 *
 * This was a "+ New" dropdown offering five destinations — B2C invoice, B2B
 * invoice, item, customer, purchase. Four of those were just links to pages
 * that already have their own prominent create button, so the menu mostly
 * added a click to reach them. Raising a counter sale is the one thing done
 * constantly, so it is now the button itself: one press, no menu.
 *
 * B2C specifically. The B2C/B2B split decides the numbering series and
 * whether a buyer GSTIN is demanded, so it cannot be inferred later; B2B is
 * raised from the Invoices page, where the choice is explicit.
 */
export function NewInvoiceButton({ onNewInvoice }) {
  return (
    <button
      type="button"
      onClick={() => onNewInvoice(false)}
      // Sized to the search field beside it. At px-3 py-1.5 it came out 28px
      // tall — the SHORTEST control in a header holding a 38px search box and
      // a 42px account pill, which is the wrong way round for the primary
      // action. A fixed height rather than padding so it lines up exactly,
      // whatever the label or the text-size setting does.
      className="cta-attention flex items-center justify-center gap-2 h-[38px] px-4 rounded-xl text-sm font-bold text-white t-btn-grad shadow-sm hover:opacity-90 active:scale-95 transition-all"
    >
      <span aria-hidden="true">+</span>
      {/* The full label when there is room; the header gives it up first on a
          narrow window, and the aria-label carries the meaning regardless. */}
      <span className="hidden lg:inline">Create B2C Invoice</span>
      <span className="lg:hidden">Invoice</span>
    </button>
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

  // ── Ring on arrival ──
  // The bell swings and the badge pops when the count GOES UP — stock running
  // out, a payment falling overdue. It deliberately does not ring when the
  // count falls: clearing an alert is good news and does not need chasing.
  // The class is removed when the animation ends so the next increase can
  // re-trigger it; without that, re-adding a class the element already has is
  // a no-op and the bell only ever rings once per session.
  const prevTotal = useRef(total);
  const [ringing, setRinging] = useState(false);
  useEffect(() => {
    const rose = total > prevTotal.current;
    prevTotal.current = total;
    if (!rose) return undefined;
    setRinging(true);
    // Timer rather than animationend: animations do not advance on a hidden
    // window, and a bell stuck mid-swing would never reset.
    const t = setTimeout(() => setRinging(false), 900);
    return () => clearTimeout(t);
  }, [total]);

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
        {/* Three states, deliberately distinct:
              ringing  — the count just went UP (a hard swing, once)
              waiting  — alerts are outstanding (a slow nudge every few
                         seconds, so the bell keeps asking without becoming
                         something you have to look away from)
              still    — nothing wrong, and the bell says nothing at all */}
        <span
          className={`bell-glyph ${ringing ? "bell-ring" : total > 0 ? "bell-waiting" : ""}`}
          aria-hidden="true"
        >🔔</span>
        {total > 0 && (
          <>
            {/* Two rings, doing different jobs.
                bell-pulse  fires once, on the moment the count RISES.
                bell-halo   keeps going for as long as anything is
                            outstanding, so an alert that nobody has dealt
                            with carries on asking rather than going quiet
                            after its first announcement. */}
            {ringing && <span className="bell-pulse" aria-hidden="true" />}
            <span className="bell-halo" aria-hidden="true" />
            <span
              key={total}
              className={`absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center tabular bell-badge ${ringing ? "bell-badge-pop" : ""}`}
              aria-hidden="true"
            >
              {total > 99 ? "99+" : total}
            </span>
          </>
        )}
      </button>
      {open && (
        <div ref={panelRef} role="menu" aria-label="Alerts" onKeyDown={menuArrowKeys(panelRef)} className={`${PANEL} w-64`}>
          {rows.length === 0 ? (
            <div className="px-3 py-4 text-sm t-muted text-center alert-row" style={{ animationDelay: "60ms" }}>Nothing needs attention ✓</div>
          ) : (
            rows.map((r, i) => (
              <button
                key={r.id}
                role="menuitem"
                type="button"
                onClick={() => { close(false); r.run(); }}
                // The rows arrive behind the panel rather than with it, so the
                // eye lands on the panel and then reads down the list.
                style={{ animationDelay: `${60 + i * 55}ms` }}
                className={`${ITEM} justify-between alert-row`}
              >
                <span className="flex items-center gap-2.5">
                  <span aria-hidden="true" className="alert-icon">{r.icon}</span>
                  <span>{r.label}</span>
                </span>
                <span className={`font-bold tabular alert-count ${r.tone}`}>{r.count}</span>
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

  // ── Sizing the running border ───────────────────────────────────────────
  // Measured rather than expressed as a percentage. `width="calc(100% - 1px)"`
  // on an SVG rect resolved to 225px inside a 229px box in Chromium — the
  // HEIGHT resolved correctly and the width did not — so the stroke stopped
  // 4px short of the field's right edge and the two edges did not line up.
  // A ResizeObserver gives the exact box and keeps it right when the header,
  // the window or the text size changes.
  const [ringBox, setRingBox] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = rootRef.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setRingBox((prev) => (prev.w === width && prev.h === height ? prev : { w: width, h: height }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div className="search-ring relative flex-1 max-w-xs hidden md:block" ref={rootRef}>
      {/* Placeholder copy is sized to the field. The old text needed 238px
          in a box that offers 159, so it was clipped mid-word ("Search
          customers, items"). With a magnifier now sitting in the field the
          word "Search" is redundant; the space is better spent saying WHAT
          is searchable. The full list stays in the aria-label, which has no
          width limit. */}
      {/* The running edge. An SVG stroke rather than a gradient background,
          because the light has to follow the PERIMETER: a conic gradient
          sweeps by angle, which on a short wide box bunches the colour at the
          ends and reads as a circle wiping over a rectangle.
          pathLength="100" renormalises the perimeter, so the dash lengths in
          CSS are percentages of it and the light runs at the same speed and
          size whatever width the field ends up. */}
      <svg className="search-ring-svg" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id="search-ring-gradient" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="var(--t-accent-from)" />
            <stop offset="30%" stopColor="var(--t-accent-blue)" />
            <stop offset="55%" stopColor="var(--t-accent-to)" />
            <stop offset="80%" stopColor="var(--t-accent-amber)" />
            <stop offset="100%" stopColor="var(--t-accent-green)" />
          </linearGradient>
        </defs>
        {/* Sits ON the field's own border, not inside it. Inset by 1px it
            drew a second line a hair in from the real one, and the two read
            as a doubled edge — which is how it was reported. The field's
            border is 1px with a 12px radius, so its centre line is 0.5px in
            at radius 11.5; the stroke runs along exactly that, and the lit
            segment therefore lights the border itself rather than adding
            another ring beside it. */}
        <rect
          className="search-ring-comet"
          x={0.5} y={0.5}
          width={Math.max(0, ringBox.w - 1)}
          height={Math.max(0, ringBox.h - 1)}
          rx="11.5" pathLength="100"
        />
      </svg>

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
