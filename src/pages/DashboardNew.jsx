// ── Counter View dashboard ─────────────────────────────────────────────────────
// The alternative dashboard layout, chosen in Store Settings → Look & feel.
// The CLASSIC dashboard (pages/Dashboard.jsx) is untouched and remains the
// default; this file is additive, so switching back is a switch statement and
// not a migration.
//
// The difference is what leads. The classic dashboard opens with counts — how
// many items, how many invoices — which tell you what EXISTS. This one opens
// with a severity-ordered queue of what needs doing: stock below reorder level,
// money overdue, goods billed but not delivered, batches about to expire.
// "Low Stock: 1" is a count of rows; "Urea — 4 left, below reorder level of 10"
// is a decision.
//
// Three rules this layout holds to:
//
//  • Severity is carried by the stripe, the icon AND a word. Red and amber sit
//    at ΔE 5.5–7.5 under deuteranopia — below the ΔE 8 separation floor — so
//    colour alone would make "overdue" and "expiring soon" the same row to a
//    colour-blind reader.
//  • Semantic colour is independent of the theme accent. Overdue stays red on
//    all fourteen themes; the accent is branding, status is meaning.
//  • Every figure that is money is tabular and right-aligned, so a column of
//    them can be compared by eye rather than read digit by digit.
//
// Permissions match the classic dashboard exactly: `view_financials` gates
// revenue, margin and purchase cost. Staff still get the operational queue and
// overdue balances, which is what they need to chase payment at the counter.

import React, { useMemo } from 'react';
import { can } from '../utils/permissions';
import CountUp from '../components/CountUp';
import { Icon } from '../components/Icon';
import {
  fmtCurrency,
  today,
  daysUntilExpiry,
  isOverdue,
  num,
} from '../utils/helpers';

/** Date part of "YYYY-MM-DD", "YYYY-MM-DD HH:mm" or "YYYY-MM-DDTHH:mm". */
const datePart = (d) => (d ? String(d).split(' ')[0].split('T')[0] : '');

/** An invoice is awaiting delivery when any line is still undelivered. */
const awaitingDelivery = (inv) =>
  Array.isArray(inv.items) && inv.items.some((l) => !l.delivered);

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** One row of the Act-today queue. */
function Task({ severity, icon, title, detail, value, unit, onOpen }) {
  return (
    <button type="button" className={`cv-task sev-${severity}`} onClick={onOpen}>
      <span className="cv-stripe" aria-hidden="true"></span>
      <span className="cv-task-ico" aria-hidden="true"><Icon name={icon} size={17} /></span>
      <span>
        <span className="cv-task-main">{title}</span>
        <span className="cv-task-sub">{detail}</span>
      </span>
      <span className="cv-task-val">
        {value}
        {unit && <span className="cv-metric-sub" style={{ fontWeight: 500 }}> {unit}</span>}
      </span>
    </button>
  );
}

function Metric({ label, value, sub, format, alert, countUp = true }) {
  return (
    <div className={`cv-metric${alert ? ' is-alert' : ''}`}>
      <span className="cv-metric-label">{label}</span>
      {countUp
        ? <CountUp value={value} format={format} className="cv-metric-v" />
        : <span className="cv-metric-v">{format ? format(value) : value}</span>}
      <div className="cv-metric-foot"><span className="cv-metric-sub">{sub}</span></div>
    </div>
  );
}

export function DashboardNew({
  user,
  items = [],
  customers = [],
  invoices = [],
  purchases = [],
  setPage,
  setItemsStockFilter,
  storeInfo,
}) {
  const showFinancials = can(user, 'view_financials');

  // ── What needs doing ───────────────────────────────────────────────────────
  const lowStock = useMemo(
    () => items.filter((i) => num(i.minStock) > 0 && num(i.stock) <= num(i.minStock)),
    [items]);

  const expired = useMemo(
    () => items.filter((i) => { const d = daysUntilExpiry(i.expiryDate); return d !== null && d < 0; }),
    [items]);

  const expiringSoon = useMemo(
    () => items.filter((i) => { const d = daysUntilExpiry(i.expiryDate); return d !== null && d >= 0 && d <= 60; }),
    [items]);

  const overdue = useMemo(() => invoices.filter(isOverdue), [invoices]);

  const overdueAmount = useMemo(
    () => overdue.reduce((s, i) => s + (num(i.total) - num(i.paidAmount)), 0),
    [overdue]);

  // Named so the row can say WHO owes, which is what turns the count into an
  // action. Falls back to the invoice number when the buyer is a walk-in.
  const overdueWho = useMemo(() => {
    const names = [];
    for (const inv of overdue) {
      const c = customers.find((x) => String(x.id) === String(inv.customerId));
      const n = c?.name || inv.customerName || inv.invoiceNo || 'Walk-in';
      if (!names.includes(n)) names.push(n);
    }
    return names;
  }, [overdue, customers]);

  const pendingDelivery = useMemo(() => invoices.filter(awaitingDelivery), [invoices]);

  const tasks = [];
  if (lowStock.length) {
    const worst = [...lowStock].sort((a, b) => num(a.stock) - num(b.stock))[0];
    tasks.push({
      severity: 'crit', icon: 'package',
      title: lowStock.length === 1
        ? `${worst.name} — ${plural(num(worst.stock), 'left', 'left')}`
        : `${plural(lowStock.length, 'item is', 'items are')} below reorder level`,
      detail: lowStock.length === 1
        ? `Reorder level is ${num(worst.minStock)}`
        : `Lowest: ${worst.name}, ${num(worst.stock)} of ${num(worst.minStock)}`,
      value: lowStock.length === 1 ? num(worst.stock) : lowStock.length,
      unit: lowStock.length === 1 ? (worst.unit || 'left') : 'items',
      onOpen: () => { setItemsStockFilter?.('lowStock'); setPage?.('items'); },
    });
  }
  if (overdue.length) {
    tasks.push({
      severity: 'crit', icon: 'warning',
      title: `${plural(overdue.length, 'payment', 'payments')} overdue`,
      detail: overdueWho.slice(0, 3).join(' · ') + (overdueWho.length > 3 ? ` +${overdueWho.length - 3} more` : ''),
      value: fmtCurrency(overdueAmount),
      onOpen: () => setPage?.('customers'),
    });
  }
  if (expired.length) {
    tasks.push({
      severity: 'crit', icon: 'warning',
      title: `${plural(expired.length, 'batch has', 'batches have')} expired`,
      detail: expired.slice(0, 3).map((i) => i.name).join(' · '),
      value: expired.length, unit: 'items',
      onOpen: () => setPage?.('items'),
    });
  }
  if (pendingDelivery.length) {
    tasks.push({
      severity: 'warn', icon: 'cart',
      title: `${plural(pendingDelivery.length, 'invoice', 'invoices')} awaiting delivery`,
      detail: pendingDelivery.slice(0, 3).map((i) => i.invoiceNo || i.id).join(', ')
        + (pendingDelivery.length > 3 ? ' …' : ''),
      value: pendingDelivery.length, unit: pendingDelivery.length === 1 ? 'invoice' : 'invoices',
      onOpen: () => setPage?.('invoices'),
    });
  }
  if (expiringSoon.length) {
    const soonest = [...expiringSoon]
      .sort((a, b) => daysUntilExpiry(a.expiryDate) - daysUntilExpiry(b.expiryDate))[0];
    const days = daysUntilExpiry(soonest.expiryDate);
    tasks.push({
      severity: 'warn', icon: 'reports',
      title: expiringSoon.length === 1
        ? `${soonest.name} expires in ${plural(days, 'day', 'days')}`
        : `${plural(expiringSoon.length, 'batch expires', 'batches expire')} within 60 days`,
      detail: expiringSoon.length === 1
        ? `${num(soonest.stock)} ${soonest.unit || 'units'} on hand`
        : `Soonest: ${soonest.name}, ${plural(days, 'day', 'days')}`,
      value: expiringSoon.length === 1 ? num(soonest.stock) : expiringSoon.length,
      unit: expiringSoon.length === 1 ? (soonest.unit || 'units') : 'batches',
      onOpen: () => setPage?.('items'),
    });
  }

  const urgent = tasks.filter((t) => t.severity === 'crit').length;

  // ── Money ──────────────────────────────────────────────────────────────────
  const billed = useMemo(() => invoices.reduce((s, i) => s + num(i.total), 0), [invoices]);
  const collected = useMemo(() => invoices.reduce((s, i) => s + num(i.paidAmount), 0), [invoices]);
  const outstanding = Math.max(0, billed - collected);
  const collectedPct = billed > 0 ? Math.round((collected / billed) * 100) : 0;

  const purTotal = useMemo(() => purchases.reduce((s, p) => s + num(p.total), 0), [purchases]);
  const stockValue = useMemo(
    () => items.reduce((s, i) => s + (num(i.purchasePrice) || num(i.price)) * num(i.stock), 0),
    [items]);

  const paymentSplit = useMemo(() => {
    let cash = 0, upi = 0, other = 0;
    invoices.forEach((inv) => (inv.payments || []).forEach((p) => {
      if (p.method === 'upi') upi += num(p.amount);
      else if (p.method === 'cash' || !p.method) cash += num(p.amount);
      else other += num(p.amount);
    }));
    return { cash, upi, other, total: cash + upi + other };
  }, [invoices]);

  // Last 7 days of money actually received, same derivation the classic
  // dashboard uses so the two layouts cannot disagree.
  const trend = useMemo(() => {
    const days = [];
    for (let k = 6; k >= 0; k--) {
      const d = new Date();
      d.setDate(d.getDate() - k);
      const key = d.toISOString().split('T')[0];
      let amount = 0;
      invoices.forEach((inv) => (inv.payments || []).forEach((p) => {
        if (p.date && String(p.date).startsWith(key)) amount += num(p.amount);
      }));
      days.push({ key, label: d.toLocaleDateString('en-IN', { weekday: 'short' }), amount });
    }
    return days;
  }, [invoices]);

  const trendPeak = trend.reduce((m, d) => (d.amount > m.amount ? d : m), trend[0] || { amount: 0 });
  const trendMax = Math.max(1, ...trend.map((d) => d.amount));

  const topItems = useMemo(() => {
    const stats = {};
    invoices.forEach((inv) => (inv.items || []).forEach((line) => {
      if (line.itemId == null) return;
      const base = num(line.qty) * num(line.price) * (1 - num(line.discount) / 100);
      const tax = base * ((num(line.cgst) + num(line.sgst)) / 100);
      stats[line.itemId] = (stats[line.itemId] || 0) + base + tax;
    }));
    return Object.entries(stats)
      .map(([id, revenue]) => ({ id, item: items.find((i) => String(i.id) === String(id)), revenue }))
      // Lines can outlive the item they point at, once it has been deleted
      // from the ledger. A leaderboard is a list of things to act on, and
      // "Unknown item" is not one of them — it is a dead row that pushes a
      // real product off the bottom of the list. The money is not lost from
      // any total; this panel is a top-five, not an accounting figure.
      .filter((r) => r.item)
      .map((r) => ({ id: r.id, name: r.item.name, revenue: r.revenue }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);
  }, [invoices, items]);

  // ── Trend geometry ─────────────────────────────────────────────────────────
  // Plotted in a fixed 640x190 viewBox and scaled by the SVG, so the path does
  // not need to be recomputed on resize.
  const PLOT = { x0: 48, x1: 616, y0: 24, y1: 150 };
  const pt = (i, amount) => {
    const x = trend.length > 1
      ? PLOT.x0 + (i / (trend.length - 1)) * (PLOT.x1 - PLOT.x0)
      : (PLOT.x0 + PLOT.x1) / 2;
    const y = PLOT.y1 - (amount / trendMax) * (PLOT.y1 - PLOT.y0);
    return [x, y];
  };
  const linePath = trend.map((d, i) => `${i ? 'L' : 'M'}${pt(i, d.amount).join(' ')}`).join(' ');
  const areaPath = trend.length
    ? `${linePath} L${pt(trend.length - 1, 0)[0]} ${PLOT.y1} L${pt(0, 0)[0]} ${PLOT.y1} Z`
    : '';
  const last = trend.length ? pt(trend.length - 1, trend[trend.length - 1].amount) : null;

  const dateLabel = new Date().toLocaleDateString('en-IN', {
    weekday: 'long', day: 'numeric', month: 'long',
  });

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <p className="text-xs uppercase tracking-wider t-muted font-semibold">{dateLabel}</p>
          <h1 className="text-2xl font-bold t-primary mt-1">
            {storeInfo?.name || 'Counter View'}
          </h1>
        </div>
      </div>

      {/* Summary before detail. Owners see money; staff see the operational
          counts, because revenue and margin are gated by view_financials. */}
      {showFinancials ? (
        <section className="cv-metrics" style={{ '--cv-n': 6 }} aria-label="Key figures">
          <Metric label="Total sales"  value={billed}      sub={plural(invoices.length, 'invoice', 'invoices')} format={fmtCurrency} />
          <Metric label="Collected"    value={collected}   sub={`${collectedPct}% of billed`} format={fmtCurrency} />
          <Metric label="Outstanding"  value={outstanding} sub={plural(overdue.length, 'overdue', 'overdue')} format={fmtCurrency} alert={outstanding > 0} />
          <Metric label="Purchases"    value={purTotal}    sub={plural(purchases.length, 'order', 'orders')} format={fmtCurrency} />
          <Metric label="Stock value"  value={stockValue}  sub={plural(items.length, 'item', 'items')} format={fmtCurrency} />
          <Metric label="Customers"    value={customers.length} sub="on the books" />
        </section>
      ) : (
        <section className="cv-metrics" style={{ '--cv-n': 4 }} aria-label="Key figures">
          <Metric label="Items"        value={items.length}     sub={plural(lowStock.length, 'needs reorder', 'need reorder')} alert={lowStock.length > 0} />
          <Metric label="Customers"    value={customers.length} sub="on the books" />
          <Metric label="Invoices"     value={invoices.length}  sub={plural(pendingDelivery.length, 'to deliver', 'to deliver')} />
          <Metric label="Overdue"      value={overdue.length}   sub="payments to chase" alert={overdue.length > 0} />
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        {/* ── Act today ── */}
        <section className="card p-5 lg:col-span-7">
          <div className="flex items-start justify-between gap-3 mb-3">
            <div>
              <p className="text-xs uppercase tracking-wider t-muted font-semibold">Act today</p>
              <h2 className="font-bold t-primary mt-1">
                {tasks.length
                  ? `${plural(tasks.length, 'thing needs', 'things need')} you`
                  : 'Nothing needs you'}
              </h2>
            </div>
            {urgent > 0 && <span className="cv-chip sev-crit">{urgent} urgent</span>}
          </div>

          {tasks.length ? (
            <div className="cv-queue">
              {tasks.map((t, i) => <Task key={i} {...t} />)}
            </div>
          ) : (
            <div className="cv-clear">
              <span className="cv-clear-ico" aria-hidden="true"><Icon name="success" size={30} /></span>
              <p className="font-semibold t-secondary text-sm">All clear</p>
              <p className="text-xs t-muted">
                Stock is above reorder levels, nothing is overdue, and every invoice has been delivered.
              </p>
            </div>
          )}
        </section>

        {/* ── Collection ── */}
        <section className="card p-5 lg:col-span-5">
          <p className="text-xs uppercase tracking-wider t-muted font-semibold">Money in</p>
          <h2 className="font-bold t-primary mt-1 mb-4">Collection</h2>
          <div className="cv-gauge">
            <svg
              className="cv-gauge-ring" width="118" height="118" viewBox="0 0 132 132"
              role="img"
              aria-label={`${collectedPct}% of billed amount collected: ${fmtCurrency(collected)} of ${fmtCurrency(billed)}`}
            >
              <circle className="cv-gauge-track" cx="66" cy="66" r="52" fill="none" strokeWidth="14" />
              <circle
                className="cv-gauge-fill" cx="66" cy="66" r="52" fill="none" strokeWidth="14"
                strokeLinecap="round" transform="rotate(-90 66 66)"
                strokeDasharray={`${(collectedPct / 100) * 326.7} 326.7`}
              />
              <text x="66" y="63" textAnchor="middle" className="cv-metric-v"
                    style={{ fontSize: 25, fill: 'var(--t-text-primary)' }}>{collectedPct}%</text>
              <text x="66" y="81" textAnchor="middle" className="cv-axis">collected</text>
            </svg>
            <dl className="cv-gauge-rows">
              <div className="cv-gauge-row"><dt>Received</dt><dd>{fmtCurrency(collected)}</dd></div>
              <div className="cv-gauge-row">
                <dt>Outstanding</dt>
                <dd style={outstanding > 0 ? { color: 'var(--t-accent-red)' } : undefined}>
                  {fmtCurrency(outstanding)}
                </dd>
              </div>
              <div className="cv-gauge-row"><dt>Billed</dt><dd>{fmtCurrency(billed)}</dd></div>
            </dl>
          </div>
        </section>

        {/* ── Collection trend ── */}
        <section className="card p-5 lg:col-span-8">
          <div className="flex items-baseline justify-between gap-3 mb-3 flex-wrap">
            <div>
              <p className="text-xs uppercase tracking-wider t-muted font-semibold">Last 7 days</p>
              <h2 className="font-bold t-primary mt-1">Collection trend</h2>
            </div>
            {trendPeak?.amount > 0 && (
              <p className="text-xs t-muted">
                peak <strong className="t-primary">{fmtCurrency(trendPeak.amount)}</strong> on {trendPeak.label}
              </p>
            )}
          </div>
          {paymentSplit.total > 0 ? (
            <svg viewBox="0 0 640 190" width="100%" height="180" role="img"
                 aria-label={`Money received each day for the last seven days. Peak ${fmtCurrency(trendPeak.amount)} on ${trendPeak.label}.`}>
              {[0, 1, 2, 3].map((k) => {
                const y = PLOT.y0 + (k * (PLOT.y1 - PLOT.y0)) / 3;
                return <line key={k} className="cv-grid-line" x1={PLOT.x0} y1={y} x2={PLOT.x1} y2={y} />;
              })}
              {[0, 1, 2, 3].map((k) => {
                const y = PLOT.y0 + (k * (PLOT.y1 - PLOT.y0)) / 3;
                const v = trendMax - (k * trendMax) / 3;
                return (
                  <text key={k} className="cv-axis" x={PLOT.x0 - 8} y={y + 4} textAnchor="end">
                    {v >= 1000 ? `${Math.round(v / 100) / 10}k` : Math.round(v)}
                  </text>
                );
              })}
              <path className="cv-trend-area" d={areaPath} />
              <path className="cv-trend-line" d={linePath} />
              {last && <circle className="cv-trend-dot" cx={last[0]} cy={last[1]} r="5" />}
              {trend.map((d, i) => (
                <text key={d.key} className="cv-axis" x={pt(i, 0)[0]} y={PLOT.y1 + 26} textAnchor="middle">
                  {d.label}
                </text>
              ))}
            </svg>
          ) : (
            <p className="text-xs t-muted py-6 text-center">No payments recorded in the last 7 days.</p>
          )}
        </section>

        {/* ── Payment split ── */}
        <section className="card p-5 lg:col-span-4">
          <p className="text-xs uppercase tracking-wider t-muted font-semibold">How they pay</p>
          <h2 className="font-bold t-primary mt-1 mb-4">Cash vs UPI</h2>
          {paymentSplit.total > 0 ? (
            <div className="cv-bars">
              {[
                { label: 'Cash', v: paymentSplit.cash, cls: '' },
                { label: 'UPI', v: paymentSplit.upi, cls: 'is-2' },
                ...(paymentSplit.other > 0 ? [{ label: 'Other', v: paymentSplit.other, cls: 'is-3' }] : []),
              ].map((row) => {
                const pct = Math.round((row.v / paymentSplit.total) * 100);
                return (
                  <div className="cv-bar-row" key={row.label}>
                    <span className="cv-bar-label">{row.label} · {pct}%</span>
                    <span className="cv-bar-val">{fmtCurrency(row.v)}</span>
                    <span className="cv-bar-track">
                      <span className={`cv-bar-fill ${row.cls}`} style={{ width: `${pct}%` }} />
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs t-muted py-6 text-center">No payments recorded yet.</p>
          )}
        </section>

        {/* ── Top items ── */}
        {topItems.length > 0 && (
          <section className="card p-5 lg:col-span-7">
            <p className="text-xs uppercase tracking-wider t-muted font-semibold">Moving fastest</p>
            <h2 className="font-bold t-primary mt-1 mb-4">Top items</h2>
            <div className="cv-bars">
              {topItems.map((it, i) => {
                const pct = Math.round((it.revenue / topItems[0].revenue) * 100);
                return (
                  <div className="cv-bar-row" key={it.id}>
                    <span className="cv-bar-label">{i + 1}. {it.name}</span>
                    <span className="cv-bar-val">{fmtCurrency(it.revenue)}</span>
                    <span className="cv-bar-track">
                      <span className="cv-bar-fill" style={{ width: `${pct}%` }} />
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* ── Stock health ── */}
        <section className="card p-5 lg:col-span-5">
          <p className="text-xs uppercase tracking-wider t-muted font-semibold">Shelves</p>
          <h2 className="font-bold t-primary mt-1 mb-4">Stock health</h2>
          <dl className="cv-gauge-rows">
            <div className="cv-gauge-row">
              <dt>Above reorder level</dt>
              <dd>{items.length - lowStock.length} of {items.length}</dd>
            </div>
            <div className="cv-gauge-row">
              <dt>Needs reorder</dt>
              <dd style={lowStock.length > 0 ? { color: 'var(--t-accent-red)' } : undefined}>
                {lowStock.length}
              </dd>
            </div>
            <div className="cv-gauge-row">
              <dt>Expiring within 60 days</dt>
              <dd style={expiringSoon.length > 0 ? { color: 'var(--t-accent-amber)' } : undefined}>
                {expiringSoon.length}
              </dd>
            </div>
            <div className="cv-gauge-row">
              <dt>Expired</dt>
              <dd style={expired.length > 0 ? { color: 'var(--t-accent-red)' } : undefined}>
                {expired.length}
              </dd>
            </div>
          </dl>
        </section>
      </div>
    </div>
  );
}

export default DashboardNew;
