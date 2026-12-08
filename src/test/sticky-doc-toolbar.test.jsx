/**
 * The sticky toolbar on an invoice and a purchase.
 *
 * A full tax invoice runs well past one screen — items, tax breakdown,
 * payments, terms — so by the time you have read to the end, Print, Download
 * PDF, WhatsApp and Back are all a page-scroll away. The toolbar stays put.
 *
 * It pins BELOW the app header, never under it, which means it needs the
 * header's real height. That is published as --app-header-h from a callback
 * ref on the header element itself (App.jsx), because the header is taller
 * when the store name wraps and shorter on a narrow window.
 *
 * Measured in the running app at a 1728px window: header 105px, the toolbar
 * pinned at exactly 105 with the page scrolled to its end, 53px tall, the
 * full width of the content column, no horizontal overflow.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { readFileSync } from 'fs';
import { join } from 'path';
import InvoicesPage from '../pages/InvoicesPage';
import PurchasesPage from '../pages/PurchasesPage';
import { ToastProvider } from '../components/UIComponents';

const css = readFileSync(join(__dirname, '..', 'index.css'), 'utf8');
const appSrc = readFileSync(join(__dirname, '..', 'App.jsx'), 'utf8');

/** The body of one CSS rule, by selector. */
const rule = (selector) => {
  const at = css.indexOf(`${selector} {`);
  if (at < 0) return '';
  return css.slice(at, css.indexOf('}', at));
};

beforeEach(() => {
  localStorage.getItem.mockReturnValue(null);
  window.matchMedia = vi.fn().mockImplementation((q) => ({
    matches: false, media: q, onchange: null,
    addListener: vi.fn(), removeListener: vi.fn(),
    addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
  }));
});

const INVOICE = {
  id: 'INV-1', customerId: 1, date: '2026-11-10', total: 118, paidAmount: 0,
  roundOff: 0, status: 'unpaid', payments: [],
  items: [{ itemId: 1, name: 'urea', qty: 1, price: 100, discount: 0, cgst: 9, sgst: 9, cost: 0 }],
};
const PURCHASE = {
  id: 'PUR-1', companyId: 1, date: '2026-11-10', total: 118, paidAmount: 0,
  roundOff: 0, status: 'pending', payments: [],
  items: [{ itemId: 1, name: 'urea', qty: 1, price: 100, discount: 0, cgst: 9, sgst: 9 }],
};

const showInvoice = () => render(
  <ToastProvider>
    <InvoicesPage
      invoices={[INVOICE]} setInvoices={() => {}} customers={[{ id: 1, name: 'Ram', phone: '9' }]}
      setCustomers={() => {}} items={[]} setItems={() => {}} user={{ id: 1, role: 'manager' }}
      addActivity={() => {}} storeInfo={{ name: 'S' }}
      invoiceState={{ view: 'detail', custId: '', invItems: [], selected: INVOICE }}
      setInvoiceState={() => {}} setPage={() => {}} companies={[]} categoryGst={{}}
      searchPrefill="" setSearchPrefill={() => {}}
    />
  </ToastProvider>
);

const showPurchase = () => render(
  <ToastProvider>
    <PurchasesPage
      purchases={[PURCHASE]} setPurchases={() => {}} companies={[{ id: 1, name: 'Agro Ltd' }]}
      setCompanies={() => {}} purchaseItems={[]} setPurchaseItems={() => {}}
      user={{ id: 1, role: 'manager' }} addActivity={() => {}} storeInfo={{ name: 'S' }}
      purchaseState={{ view: 'detail', compId: '', purItems: [], selected: PURCHASE }}
      setPurchaseState={() => {}} purchaseCategories={[]} setPurchaseCategories={() => {}}
      categoryGst={{}} setCategoryGst={() => {}} debitNotes={[]} setShowDebitNoteModal={() => {}}
    />
  </ToastProvider>
);

/** The bar is found through a control inside it, so the test follows the
 *  markup rather than passing against a class that wraps nothing. */
const barAround = (buttonName) => screen.getByRole('button', { name: buttonName }).closest('.doc-toolbar');

describe('the invoice toolbar', () => {
  it('is the bar that holds Back and the actions', () => {
    showInvoice();
    const bar = barAround(/Back/);
    expect(bar, 'Back is not inside a .doc-toolbar').not.toBeNull();
    // The actions have to travel WITH it; a bar carrying only Back would
    // leave Print and WhatsApp at the top of the page.
    expect(bar).toBe(barAround(/Print/));
    expect(bar).toBe(barAround(/WhatsApp/));
  });

  it('stays out of the printed document', () => {
    showInvoice();
    expect(barAround(/Back/).className).toMatch(/\bno-print\b/);
  });
});

describe('the purchase toolbar', () => {
  it('gets the same treatment', () => {
    showPurchase();
    const bar = screen.getByRole('button', { name: /Back/ }).closest('.doc-toolbar');
    expect(bar).not.toBeNull();
    expect(bar.className).toMatch(/\bno-print\b/);
  });
});

describe('where it sticks', () => {
  const r = () => rule('.doc-toolbar');

  it('sticks, rather than scrolling away or floating free', () => {
    expect(r()).toMatch(/position:\s*sticky/);
  });

  it('pins below the measured header, not at the top of the viewport', () => {
    // top: 0 would slide the bar underneath the header, which is itself
    // sticky at 0 — the buttons would be hidden exactly when needed.
    expect(r()).toMatch(/top:\s*var\(--app-header-h/);
  });

  it('layers under the header and over the document', () => {
    const z = Number((r().match(/z-index:\s*(\d+)/) || [])[1]);
    const headerZ = Number((appSrc.match(/sticky top-0 z-(\d+)/) || [])[1]);
    expect(headerZ).toBeGreaterThan(0);
    expect(z).toBeLessThan(headerZ);
    expect(z).toBeGreaterThan(1);
  });

  it('has a ground the document cannot be read through', () => {
    // --t-main-bg is half transparent (rgba(15,36,16,.5) on the default
    // theme) and the invoice was legible straight through the bar. The
    // header's own material is 90% plus a blur.
    const body = r();
    expect(body).toMatch(/background:\s*var\(--t-header-bg\)/);
    expect(body).toMatch(/backdrop-filter:\s*blur/);
    expect(body).not.toMatch(/background:\s*var\(--t-main-bg\)/);
  });
});

describe('the header height it depends on', () => {
  it('is measured from the header element itself', () => {
    expect(appSrc).toMatch(/<header ref=\{measureHeader\}/);
    expect(appSrc).toMatch(/--app-header-h/);
  });

  it('is declared inside App, where the header is rendered', () => {
    // The bug this covers: the ref was first written next to another
    // component's refs, so `measureHeader` was out of scope at the header and
    // every render threw — a blank white window, with a green test suite,
    // because nothing renders the whole shell.
    const appStarts = appSrc.indexOf('export default function App()');
    const declared = appSrc.indexOf('const measureHeader');
    expect(appStarts).toBeGreaterThan(-1);
    expect(declared).toBeGreaterThan(appStarts);
    // App is the last declaration in the file, so "after App starts" is the
    // whole of the check — assert that premise rather than assuming it.
    expect(appSrc.slice(appStarts).match(/^(export default )?function [A-Z]/gm) || []).toHaveLength(1);
  });

  it('survives an engine with no ResizeObserver instead of throwing', () => {
    expect(appSrc).toMatch(/typeof ResizeObserver === "undefined"/);
  });
});
