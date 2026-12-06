/**
 * The page summary strips.
 *
 * Two things are worth protecting here, and neither is cosmetic:
 *
 *  1. A delta must describe the figure it sits under. The strips first
 *     shipped with a month-over-month arrow beside an ALL-TIME total —
 *     "Billed ₹7,075, ▼ 24%" — and an all-time total cannot fall. The arrow
 *     was measuring a different window from the number above it.
 *
 *  2. A delta must be derivable from stored data. The app keeps the CURRENT
 *     stock level and no history, so there is no honest "stock value down
 *     4.3%" to show; inventing one would put a fabricated percentage beside
 *     real money.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import PageStats from '../components/PageStats';
import { monthOverMonth, formatDelta, previousMonth, currentMonth } from '../utils/periodStats';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const read = (p) => readFileSync(resolve(root, p), 'utf8');

beforeEach(() => {
  localStorage.getItem.mockReturnValue(null);
  window.matchMedia = vi.fn().mockImplementation((q) => ({
    matches: q.includes('prefers-reduced-motion'), media: q, onchange: null,
    addListener: vi.fn(), removeListener: vi.fn(),
    addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
  }));
});

describe('PageStats', () => {
  it('renders a tile per figure, with its subtitle', () => {
    render(<PageStats tiles={[
      { label: 'Billed', value: 7075, format: (n) => `₹${n}`, sub: '11 invoices' },
      { label: 'Unpaid', value: 2478, format: (n) => `₹${n}`, sub: '3 invoices', alert: true },
    ]} />);
    expect(screen.getByText('Billed')).toBeInTheDocument();
    expect(screen.getByText('11 invoices')).toBeInTheDocument();
  });

  it('marks the tile that needs attention with a border, not a fill', () => {
    // One filled tile in a row of outlined ones reads as "selected".
    const { container } = render(<PageStats tiles={[
      { label: 'Billed', value: 1, sub: 'x' },
      { label: 'Unpaid', value: 2, sub: 'y', alert: true },
    ]} />);
    const tiles = container.querySelectorAll('.cv-metric');
    expect(tiles[0].classList.contains('is-alert')).toBe(false);
    expect(tiles[1].classList.contains('is-alert')).toBe(true);
  });

  it('omits the delta entirely when there is none to show', () => {
    const { container } = render(<PageStats tiles={[{ label: 'Stock value', value: 18240, sub: 'at cost' }]} />);
    expect(container.querySelector('.cv-delta')).toBeNull();
  });

  it('does not count up a value that is text', () => {
    render(<PageStats tiles={[{ label: 'Biggest head', value: 'Rent', sub: 'this month' }]} />);
    expect(screen.getByText('Rent')).toBeInTheDocument();
  });
});

describe('period comparison', () => {
  it('returns no percentage when there is nothing to compare against', () => {
    // "Up 100%" from zero is noise, not information.
    const { pct } = monthOverMonth([{ date: `${currentMonth()}-05`, v: 10 }], (r) => r.date, (r) => r.v);
    expect(pct).toBeNull();
    expect(formatDelta(null)).toBeNull();
  });

  it('compares this month against last', () => {
    const rows = [
      { date: `${currentMonth()}-05`, v: 150 },
      { date: `${previousMonth()}-05`, v: 100 },
    ];
    const { current, previous, pct } = monthOverMonth(rows, (r) => r.date, (r) => r.v);
    expect({ current, previous }).toEqual({ current: 150, previous: 100 });
    expect(Math.round(pct)).toBe(50);
  });

  it('flips the colour for figures where up is worse', () => {
    expect(formatDelta(20).tone).toBe('up');
    expect(formatDelta(20, { goodWhenUp: false }).tone).toBe('down');
  });

  it('carries direction in the glyph as well as the colour', () => {
    // Red and green sit below the separation floor for deuteranopia, so the
    // arrow has to say which way it went on its own.
    expect(formatDelta(20).text).toContain('▲');
    expect(formatDelta(-20).text).toContain('▼');
  });
});

describe('deltas describe the figure they sit under', () => {
  it('Invoices puts no month arrow on the all-time billed total', () => {
    const s = read('src/pages/InvoicesPage.jsx');
    const tile = s.slice(s.indexOf('{ label: "Billed"'), s.indexOf('{ label: "Unpaid"'));
    expect(tile, 'all-time total carries a month-over-month delta').not.toMatch(/delta:/);
    expect(tile).toMatch(/this month/);     // the month figure is named instead
  });

  it('puts no month arrow on an all-time AVERAGE either', () => {
    // An average is not cumulative, which is why this one slipped through at
    // first — but the figure shown is the ALL-TIME average, so a
    // month-against-month arrow still measures a different window. With no
    // orders this month it read "▼ 100%", which says the average collapsed
    // when in fact nothing was bought.
    for (const [file, label] of [
      ['src/pages/InvoicesPage.jsx', '{ label: "Avg invoice"'],
      ['src/pages/PurchasesPage.jsx', '{ label: "Avg order"'],
      ['src/pages/CustomersPage.jsx', '{ label: "Avg basket"'],
    ]) {
      const src = read(file);
      const tile = src.slice(src.indexOf(label), src.indexOf(label) + 400);
      expect(tile, `${file} still carries a delta on an all-time average`).not.toMatch(/delta:/);
      expect(tile).toMatch(/this month/);
    }
  });

  it('Purchases puts no month arrow on the all-time purchased total', () => {
    const s = read('src/pages/PurchasesPage.jsx');
    const tile = s.slice(s.indexOf('{ label: "Purchased"'), s.indexOf('{ label: "Owed to suppliers"'));
    expect(tile).not.toMatch(/delta:/);
  });

  it('Reports shows arrows only when its period filter is the month', () => {
    const s = read('src/pages/ReportsPage.jsx');
    expect(s).toMatch(/const comparable = range === "month"/);
    expect(s).toMatch(/const d = \(pct, opts\) => \(comparable \? formatDelta\(pct, opts\) : null\)/);
  });

  it('Items shows no deltas at all, having no stock history to derive them from', () => {
    const s = read('src/pages/ItemsPage.jsx');
    const block = s.slice(s.indexOf('const itemTiles'), s.indexOf('const filtered = useMemo'));
    expect(block, 'a delta appeared on a figure with no stored history').not.toMatch(/delta:/);
  });
});

describe('Pending receipt subtitle', () => {
  it('lists DISTINCT suppliers, never the same one twice', () => {
    // Mapping each pending purchase to its supplier and slicing the first two
    // repeated whoever had more than one order waiting: three orders from one
    // supplier rendered as "a, a +1", which reads as a rendering fault.
    const s = read('src/pages/PurchasesPage.jsx');
    const block = s.slice(s.indexOf('const pendingSuppliers'), s.indexOf('const purMom'));
    expect(block).toMatch(/new Set\(/);
    expect(block).toMatch(/pendingSuppliers\.slice\(0, 2\)/);
    // The "+N" must count remaining SUPPLIERS, not remaining purchases.
    expect(block).toMatch(/pendingSuppliers\.length > 2 \? ` \+\$\{pendingSuppliers\.length - 2\} more`/);
    expect(block).not.toMatch(/pendingReceipt\.length - 2/);
  });
});

describe('Purchase History landing view', () => {
  it('opens the history list, not a blank create form', () => {
    // The sidebar item is named "Purchase History" and the list carries its
    // own "+ Create Purchase" button, so landing on the form meant the
    // history could only be reached by pressing Back.
    const s = read('src/App.jsx');
    const line = s.split('\n').find((l) => l.includes('const [purchaseState, setPurchaseState]'));
    expect(line).toMatch(/view: "list"/);
  });

  it('matches how Invoices behaves', () => {
    const s = read('src/App.jsx');
    const inv = s.split('\n').find((l) => l.includes('const [invoiceState, setInvoiceState]'));
    const pur = s.split('\n').find((l) => l.includes('const [purchaseState, setPurchaseState]'));
    expect(pur.match(/view: "(\w+)"/)[1]).toBe(inv.match(/view: "(\w+)"/)[1]);
  });
});

describe('Invoices filter band', () => {
  const src = () => read('src/pages/InvoicesPage.jsx');

  it('puts the search beside the filters instead of on its own row', () => {
    // Three short filter rows left a wide empty gutter down the right and
    // pushed the table a whole row further down.
    const s = src();
    expect(s).toMatch(/flex flex-col lg:flex-row lg:items-start gap-3/);
    expect(s).toMatch(/w-full lg:w-72 shrink-0/);
  });

  it('stacks on narrow screens rather than overflowing', () => {
    // `flex-col` is the base and `lg:flex-row` the enhancement, so a narrow
    // window gets the stacked layout rather than a squeezed one.
    const s = src();
    const i = s.indexOf('flex flex-col lg:flex-row');
    expect(s.slice(i, i + 60)).toMatch(/^flex flex-col lg:flex-row/);
    expect(s).toMatch(/className="flex-1 min-w-0 space-y-2"/);   // min-w-0 or the column cannot shrink
  });

  it('hides the money in that panel from users without view_financials', () => {
    // The totals it replaced were gated. A panel that forgot the check would
    // have put the day's takings in front of every counter user.
    const s = src();
    const panel = s.slice(s.indexOf('rounded-xl border border-emerald-700/30 bg-emerald-900/20'));
    const upToClose = panel.slice(0, 1800);
    expect(upToClose).toMatch(/\{showTotals && \(/);
    // The money lines must sit INSIDE that guard, not beside it.
    expect(upToClose.indexOf('{showTotals && (')).toBeLessThan(upToClose.indexOf('totalAmount'));
  });

  it('does not repeat the totals in the table header', () => {
    // They appeared in the gutter panel and again in the section header a
    // hundred pixels below. The table's own FOOTER row still carries them —
    // that one is a totals row aligned under its columns, which is a
    // different thing from a second copy of the same summary.
    const s = src();
    const header = s.slice(
      s.indexOf('section-header flex flex-wrap items-center justify-between'),
      s.indexOf('{filteredInvoices.length > 10 &&'));
    expect(header, 'the section header repeats the totals').not.toMatch(/invoiceTotals\./);
    // ...and the footer row is untouched.
    expect(s.slice(s.indexOf('<tfoot')) || s).toMatch(/invoiceTotals\.totalAmount/);
  });
});
