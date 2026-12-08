// ── The action row under a full-page create form ─────────────────────────────
// "Create B2C Invoice" and "Cancel" sat hard against the left edge of a card
// that runs the full width of the content area, leaving the pair stranded in
// a wide empty row. They are the form's conclusion, so they are centred under
// it — the same for the purchase form, which is the same shape.
//
// Modal footers are deliberately NOT included: a dialog is narrow enough that
// its buttons already read as a group, and those rows are shared with Delete
// confirmations where the destructive button's position matters.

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

/** The row is found through the BUTTONS, not by selector — so the assertion
 *  follows the markup if the row is restructured, instead of silently passing
 *  against a class that no longer wraps anything. */
const actionRow = (createLabel) => {
  const create = screen.getByRole('button', { name: createLabel });
  const row = create.parentElement;
  const cancel = screen.getByRole('button', { name: /^Cancel$/ });
  expect(row, 'Create and Cancel must share one row').toBe(cancel.parentElement);
  return row;
};

describe('the invoice create form', () => {
  const props = {
    invoices: [], setInvoices: () => {}, customers: [{ id: 1, name: 'Ram', phone: '9' }],
    setCustomers: () => {}, items: [], setItems: () => {}, user: { id: 1, role: 'manager' },
    addActivity: () => {}, storeInfo: { name: 'S' },
    invoiceState: { view: 'create', custId: '', invItems: [], selected: null, b2b: false },
    setInvoiceState: () => {}, setPage: () => {}, companies: [], categoryGst: {},
    searchPrefill: '', setSearchPrefill: () => {},
  };

  it('centres its two buttons', () => {
    render(<ToastProvider><InvoicesPage {...props} /></ToastProvider>);
    expect(actionRow(/^Create B2C Invoice$/).className).toMatch(/\bjustify-center\b/);
  });

  it('keeps them side by side rather than stacking', () => {
    render(<ToastProvider><InvoicesPage {...props} /></ToastProvider>);
    const cls = actionRow(/^Create B2C Invoice$/).className;
    expect(cls).toMatch(/\bflex\b/);
    expect(cls).not.toMatch(/\bflex-col\b/);
  });
});

describe('the purchase create form', () => {
  const props = {
    purchases: [], setPurchases: () => {}, companies: [{ id: 1, name: 'Agro Ltd' }],
    setCompanies: () => {}, purchaseItems: [], setPurchaseItems: () => {},
    user: { id: 1, role: 'manager' }, addActivity: () => {}, storeInfo: { name: 'S' },
    purchaseState: { view: 'create', compId: '', purItems: [], selected: null },
    setPurchaseState: () => {}, purchaseCategories: [], setPurchaseCategories: () => {},
    categoryGst: {}, setCategoryGst: () => {}, debitNotes: [], setShowDebitNoteModal: () => {},
  };

  it('centres its two buttons, the same as the invoice form', () => {
    render(<ToastProvider><PurchasesPage {...props} /></ToastProvider>);
    expect(actionRow(/^Create Purchase$/).className).toMatch(/\bjustify-center\b/);
  });
});
