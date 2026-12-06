/**
 * The old/new dashboard switch.
 *
 * Two separate things are covered, because two separate things can break:
 *
 *  1. The SWITCH — which layout mounts for a given setting. The important case
 *     is the absent value: every existing install has no `dashboardUI` key at
 *     all, and it must keep the classic layout rather than silently changing.
 *
 *  2. The SETTING SURVIVING A SAVE. Store Settings used to replace storeInfo
 *     wholesale (`setStoreInfo({ ...form })`), and `form` is seeded once at
 *     mount and never resyncs — so any key the form had not heard of was wiped
 *     on the next Save. The dashboard choice is exactly such a key, and so is
 *     the theme. That is a data-loss bug, not a cosmetic one, so it gets a
 *     regression test of its own.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { DashboardNew } from '../pages/DashboardNew';

// ── fixtures ────────────────────────────────────────────────────────────────
// Dates built the way helpers.js reads them: LOCAL midnight. Deriving these
// from toISOString() gives a UTC date string, which lands a day either side of
// the intended one depending on the machine's offset — the fixture, not the
// code, was what failed first here.
const shift = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const ITEMS = [
  { id: 1, name: 'Urea 50kg',    stock: 4,  minStock: 10, price: 420,  purchasePrice: 352, unit: 'bags' },
  { id: 2, name: 'DAP 50kg',     stock: 22, minStock: 10, price: 1350, purchasePrice: 1160 },
  { id: 3, name: 'Pesticide 1L', stock: 32, minStock: 15, price: 140,  purchasePrice: 114,
    expiryDate: shift(21) },
];
const CUSTOMERS = [{ id: 10, name: 'Murugan S' }, { id: 11, name: 'Selvam R' }];

const old = (days) => shift(-days);

const INVOICES = [
  // overdue: balance outstanding and 34 days old
  { id: 'i1', invoiceNo: 'INV-0045', customerId: 10, date: old(34), total: 860, paidAmount: 0,
    items: [{ itemId: 1, qty: 2, price: 420, delivered: true }], payments: [] },
  // paid, but a line is still undelivered
  { id: 'i2', invoiceNo: 'INV-0046', customerId: 11, date: old(2), total: 840, paidAmount: 840,
    items: [{ itemId: 2, qty: 1, price: 840, delivered: false }],
    payments: [{ date: old(2), amount: 840, method: 'upi' }] },
];

const base = {
  user: { id: 1, role: 'manager' },
  items: ITEMS, customers: CUSTOMERS, invoices: INVOICES, purchases: [],
  setPage: vi.fn(), setItemsStockFilter: vi.fn(), storeInfo: { name: 'Sri Kannan Agri' },
};

beforeEach(() => {
  localStorage.getItem.mockReturnValue(null);
  window.matchMedia = vi.fn().mockImplementation((q) => ({
    matches: q.includes('prefers-reduced-motion'), media: q, onchange: null,
    addListener: vi.fn(), removeListener: vi.fn(),
    addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
  }));
});
afterEach(() => vi.restoreAllMocks());

// ── 1. which layout mounts ──────────────────────────────────────────────────
describe('dashboard selection in App.jsx', () => {
  const src = () => require('node:fs').readFileSync(
    require('node:path').resolve(__dirname, '../App.jsx'), 'utf8');

  it('treats only the exact string "new" as the new layout', () => {
    // Anything else — undefined, "", "classic", a typo, a stale value from an
    // older build — must fall through to the classic dashboard.
    expect(src()).toMatch(/storeInfo\?\.dashboardUI === "new"/);
  });

  it('routes both dashboard mount points through one helper', () => {
    // renderPage() mounts a dashboard twice: the permission fallback and the
    // default case. Wiring only one of them is the obvious way for this to
    // half-work, so neither may name a component directly any more.
    const s = src();
    expect(s).toMatch(/const renderDashboard = \(\)/);
    expect(s).toMatch(/!canViewPage\(currentUser, page\)\) return renderDashboard\(\)/);
    expect(s).toMatch(/default: return renderDashboard\(\)/);
    const direct = s.match(/return <Dashboard \{\.\.\.dashboardProps\} \/>/g) || [];
    expect(direct, 'a dashboard is still mounted directly, bypassing the switch').toEqual([]);
  });

  it('does not touch the classic Dashboard component', () => {
    // "Don't disturb the current design" is the whole premise of this feature.
    const d = require('node:fs').readFileSync(
      require('node:path').resolve(__dirname, '../pages/Dashboard.jsx'), 'utf8');
    expect(d).not.toMatch(/dashboardUI|DashboardNew|cv-/);
  });
});

// ── 2. the setting surviving Save Settings ──────────────────────────────────
describe('Store Settings persistence', () => {
  const src = () => require('node:fs').readFileSync(
    require('node:path').resolve(__dirname, '../pages/StoreSettingsPage.jsx'), 'utf8');

  it('save() merges into storeInfo instead of replacing it', () => {
    // The replace form wiped every key not present in `form`.
    expect(src()).toMatch(/setStoreInfo\(\(prev\) => \(\{ \.\.\.\(prev \|\| \{\}\), \.\.\.form/);
    expect(src()).not.toMatch(/setStoreInfo\(\{ \.\.\.form, bgImage: "" \}\)/);
  });

  it('the toggle updates the form copy as well as storeInfo', () => {
    // Writing only storeInfo leaves `form.dashboardUI` holding the previous
    // value, and the next Save merges that stale value back over the new one.
    const s = src();
    const fn = s.slice(s.indexOf('const setDashboardUI'), s.indexOf('const dashboardUI'));
    expect(fn).toMatch(/setForm\(/);
    expect(fn).toMatch(/setStoreInfo\(/);
  });
});

// ── 3. the new dashboard derives real work from real data ───────────────────
describe('Counter View queue', () => {
  it('names the item that is short, and how short', () => {
    const { container } = render(<DashboardNew {...base} />);
    // Scoped to the queue: the name also appears in Top items, and this is an
    // assertion about the QUEUE naming the shortage.
    const queue = within(container.querySelector('.cv-queue'));
    // Not "Low stock: 1" — the figure that makes it actionable.
    expect(queue.getByText(/Urea 50kg/)).toBeInTheDocument();
    expect(queue.getByText(/Reorder level is 10/)).toBeInTheDocument();
  });

  it('names who owes the overdue money', () => {
    render(<DashboardNew {...base} />);
    expect(screen.getByText(/1 payment overdue/)).toBeInTheDocument();
    expect(screen.getByText('Murugan S')).toBeInTheDocument();
  });

  it('counts an invoice as awaiting delivery when any line is undelivered', () => {
    // INV-0046 is fully PAID but not delivered. Payment state and delivery
    // state are independent, and conflating them was a real bug on this app's
    // customer page.
    render(<DashboardNew {...base} />);
    expect(screen.getByText(/1 invoice awaiting delivery/)).toBeInTheDocument();
    expect(screen.getByText(/INV-0046/)).toBeInTheDocument();
  });

  it('flags a batch expiring inside 60 days', () => {
    render(<DashboardNew {...base} />);
    expect(screen.getByText(/Pesticide 1L expires in 21 days/)).toBeInTheDocument();
  });

  it('orders urgent work above merely important work', () => {
    const { container } = render(<DashboardNew {...base} />);
    const sev = [...container.querySelectorAll('.cv-task')]
      .map((el) => (el.className.match(/sev-(\w+)/) || [])[1]);
    expect(sev.length).toBeGreaterThan(1);
    // No warn may appear before a crit.
    expect(sev.indexOf('warn')).toBeGreaterThan(sev.lastIndexOf('crit'));
  });

  it('never carries severity by colour alone', () => {
    // Red and amber measure ΔE 5.5-7.5 apart under deuteranopia, below the
    // ΔE 8 floor, so each row must also carry an icon and a word.
    const { container } = render(<DashboardNew {...base} />);
    for (const task of container.querySelectorAll('.cv-task')) {
      expect(task.querySelector('.cv-task-ico svg'), 'row has no icon').toBeTruthy();
      expect(task.querySelector('.cv-task-main').textContent.trim().length).toBeGreaterThan(0);
    }
  });

  it('says so plainly when there is nothing to do', () => {
    render(<DashboardNew {...base} items={[]} invoices={[]} />);
    expect(screen.getByText('Nothing needs you')).toBeInTheDocument();
    expect(screen.getByText('All clear')).toBeInTheDocument();
  });
});

describe('Counter View permissions', () => {
  it('hides money from a user without view_financials', () => {
    render(<DashboardNew {...base} user={{ id: 2, role: 'salesperson' }} />);
    expect(screen.queryByText('Total sales')).toBeNull();
    expect(screen.queryByText('Stock value')).toBeNull();
    // ...but keeps the operational figures they need at the counter.
    expect(screen.getByText('Overdue')).toBeInTheDocument();
  });

  it('shows money to a manager', () => {
    const { container } = render(<DashboardNew {...base} />);
    const strip = within(container.querySelector('.cv-metrics'));
    expect(strip.getByText('Total sales')).toBeInTheDocument();
    // Also a row in the collection gauge, so this is scoped to the strip.
    expect(strip.getByText('Outstanding')).toBeInTheDocument();
  });
});

describe('Counter View money figures', () => {
  it('derives collection from billed and paid, not from a stored percentage', () => {
    render(<DashboardNew {...base} />);
    // billed 1700, paid 840 -> 49%
    expect(screen.getByText('49%')).toBeInTheDocument();
  });

  it('clamps outstanding at zero when a bill is overpaid', () => {
    const over = [{ ...INVOICES[0], total: 100, paidAmount: 150, items: [] }];
    render(<DashboardNew {...base} invoices={over} />);
    // A negative "outstanding" would read as the shop owing the customer.
    expect(screen.queryByText(/-₹/)).toBeNull();
  });
});

// ── The settings form filling in when the data arrives ──────────────────────
describe('Store Settings form hydration', () => {
  const src = () => require('node:fs').readFileSync(
    require('node:path').resolve(__dirname, '../pages/StoreSettingsPage.jsx'), 'utf8');

  it('fills the form in once storeInfo arrives', () => {
    // Seeded once at mount from an asynchronously-read storeInfo, the form
    // rendered every field blank when the page was opened before the read
    // landed — as though no store details had ever been saved.
    const s = src();
    expect(s).toMatch(/hydratedRef/);
    expect(s).toMatch(/setForm\(\(prev\) => \(\{ \.\.\.storeInfo, \.\.\.prev \}\)\)/);
  });

  it('lets anything already typed win over the arriving data', () => {
    // { ...storeInfo, ...prev } and not the reverse: spreading storeInfo last
    // would overwrite edits made while the read was still in flight.
    const s = src();
    const i = s.indexOf('hydratedRef.current = true;');
    const merge = s.slice(i, i + 200);
    expect(merge).toMatch(/\.\.\.storeInfo, \.\.\.prev/);
    expect(merge).not.toMatch(/\.\.\.prev, \.\.\.storeInfo/);
  });

  it('hydrates at most once, so a later write cannot stomp the form', () => {
    // The layout toggle writes storeInfo. Without the guard that write would
    // re-seed the form from storeInfo mid-edit.
    const s = src();
    const i = s.indexOf('useEffect(() => {\n    if (hydratedRef.current) return;');
    expect(i, 'the hydrate effect is not guarded by hydratedRef').toBeGreaterThan(-1);
  });
});
