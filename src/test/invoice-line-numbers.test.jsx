// ── Numbering and bounding the item table on a create form ───────────────────
// Reported from a real bill: twelve lines on screen, no line numbers to call
// out ("remove the fourth one"), and the table simply kept growing — the
// totals, the amount-received field and the Create button were all pushed off
// the bottom, so finishing a sale meant scrolling the whole page.
//
// Nothing caps how many lines an invoice may carry, and nothing should. The
// TABLE is what gets bounded.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import InvoicesPage from '../pages/InvoicesPage';
import PurchasesPage from '../pages/PurchasesPage';
import { ToastProvider } from '../components/UIComponents';

beforeEach(() => {
  localStorage.getItem.mockReturnValue(null);
  window.matchMedia = vi.fn().mockImplementation((q) => ({
    matches: false, media: q, onchange: null,
    addListener: vi.fn(), removeListener: vi.fn(),
    addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
  }));
});

const line = (n) => ({
  itemId: n, name: `item ${n}`, qty: 1, price: 100, priceDraft: '100', priceIncl: false,
  discount: 0, cgst: 0, sgst: 0, cost: 0, delivered: false,
});

const invoiceProps = (invItems) => ({
  invoices: [], setInvoices: () => {}, customers: [{ id: 1, name: 'Ram', phone: '9' }],
  setCustomers: () => {}, items: [], setItems: () => {}, user: { id: 1, role: 'manager' },
  addActivity: () => {}, storeInfo: { name: 'S' },
  invoiceState: { view: 'create', custId: '', invItems, selected: null, b2b: false },
  setInvoiceState: () => {}, setPage: () => {}, companies: [], categoryGst: {},
  searchPrefill: '', setSearchPrefill: () => {},
});

const purchaseProps = (purItems) => ({
  purchases: [], setPurchases: () => {}, companies: [{ id: 1, name: 'Agro Ltd' }],
  setCompanies: () => {}, purchaseItems: [], setPurchaseItems: () => {},
  user: { id: 1, role: 'manager' }, addActivity: () => {}, storeInfo: { name: 'S' },
  purchaseState: { view: 'create', compId: '', purItems, selected: null },
  setPurchaseState: () => {}, purchaseCategories: [], setPurchaseCategories: () => {},
  categoryGst: {}, setCategoryGst: () => {}, debitNotes: [], setShowDebitNoteModal: () => {},
});

/** The scroller is found through the TABLE, so the assertion follows the
 *  markup instead of passing against a class that wraps nothing. */
const scrollerAround = (table) => {
  for (let el = table.parentElement; el; el = el.parentElement) {
    if (/\boverflow-y-auto\b/.test(el.className || '')) return el;
  }
  return null;
};

describe('the invoice item table', () => {
  it('numbers every line from 1, in order', () => {
    const rows = [line(1), line(2), line(3)];
    render(<ToastProvider><InvoicesPage {...invoiceProps(rows)} /></ToastProvider>);
    const table = screen.getByText('item 1').closest('table');
    const numbers = [...table.querySelectorAll('tbody tr')]
      .map((tr) => tr.firstElementChild.textContent.trim());
    expect(numbers).toEqual(['1', '2', '3']);
  });

  it('labels the column, so the numbers are not mistaken for data', () => {
    render(<ToastProvider><InvoicesPage {...invoiceProps([line(1)])} /></ToastProvider>);
    const table = screen.getByText('item 1').closest('table');
    expect(table.querySelector('thead th').textContent.trim()).toBe('#');
    // Every body row must carry the same number of cells as the header, or
    // the new column silently shifts every value one place left.
    const heads = table.querySelectorAll('thead th').length;
    for (const tr of table.querySelectorAll('tbody tr')) {
      expect(tr.children.length).toBe(heads);
    }
  });

  it('scrolls instead of growing without end', () => {
    render(<ToastProvider><InvoicesPage {...invoiceProps([line(1)])} /></ToastProvider>);
    const box = scrollerAround(screen.getByText('item 1').closest('table'));
    expect(box, 'the item table needs a bounded scroller').not.toBeNull();
    expect(box.className).toMatch(/\bmax-h-/);
  });

  it('counts the lines where the counter can see it', () => {
    render(<ToastProvider><InvoicesPage {...invoiceProps([line(1), line(2)])} /></ToastProvider>);
    expect(screen.getByText(/^2 lines$/)).toBeInTheDocument();
  });

  it('says "line", not "lines", for one', () => {
    render(<ToastProvider><InvoicesPage {...invoiceProps([line(1)])} /></ToastProvider>);
    expect(screen.getByText(/^1 line$/)).toBeInTheDocument();
  });

  it('shows no count on an empty invoice', () => {
    render(<ToastProvider><InvoicesPage {...invoiceProps([])} /></ToastProvider>);
    expect(screen.queryByText(/\b0 lines?\b/)).toBeNull();
  });
});

describe('the purchase item table', () => {
  it('is numbered and bounded the same way', () => {
    render(<ToastProvider><PurchasesPage {...purchaseProps([line(1), line(2)])} /></ToastProvider>);
    const table = screen.getByText('item 1').closest('table');
    expect([...table.querySelectorAll('tbody tr')]
      .map((tr) => tr.firstElementChild.textContent.trim())).toEqual(['1', '2']);
    expect(scrollerAround(table)).not.toBeNull();
  });
});
