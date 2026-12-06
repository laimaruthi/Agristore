/**
 * Hooks must run on every render of a component.
 *
 * InvoicesPage returns early for the create and detail views. A `useMemo`
 * added next to the LIST markup it fed therefore ran only in the list view —
 * so switching view changed the hook count and React threw #300, "Rendered
 * more hooks than during the previous render", taking the whole app to the
 * error boundary.
 *
 * The behavioural test below drives the actual view change. The structural
 * one catches the same mistake in any page, including ones not yet written.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render } from '@testing-library/react';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import InvoicesPage from '../pages/InvoicesPage';
import { ToastProvider } from '../components/UIComponents';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

const MANAGER = { id: 1, name: 'Manager', role: 'manager' };
const INVOICE = {
  id: 'INV-001', customerId: 1, date: '2026-12-01', total: 118, paidAmount: 118,
  subtotal: 100, totalTax: 18, status: 'paid',
  items: [{ itemId: 1, name: 'Urea', qty: 1, price: 100, cgst: 9, sgst: 9, delivered: true }],
  payments: [{ date: '2026-12-01', amount: 118, method: 'cash' }],
};

function renderAt(view, extra = {}) {
  const setInvoiceState = vi.fn();
  const utils = render(
    <ToastProvider>
      <InvoicesPage
        invoices={[INVOICE]} setInvoices={() => {}}
        customers={[{ id: 1, name: 'Murugan' }]} setCustomers={() => {}}
        items={[{ id: 1, name: 'Urea', price: 100, stock: 10, cgst: 9, sgst: 9 }]} setItems={() => {}}
        user={MANAGER} addActivity={() => {}}
        storeInfo={{ name: 'Test Store' }}
        invoiceState={{ view, custId: '', invItems: [], selected: view === 'detail' ? INVOICE : null, b2b: false }}
        setInvoiceState={setInvoiceState}
        {...extra}
      />
    </ToastProvider>
  );
  return { ...utils, setInvoiceState };
}

beforeEach(() => {
  localStorage.getItem.mockReturnValue(null);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe('InvoicesPage survives a view change', () => {
  it('goes list -> create without a hook-count error', () => {
    // This is the exact sequence that crashed: the list view ran one more
    // hook than the create view, so React tore the tree down on the switch.
    const { rerender } = renderAt('list');
    expect(() => {
      rerender(
        <ToastProvider>
          <InvoicesPage
            invoices={[INVOICE]} setInvoices={() => {}}
            customers={[{ id: 1, name: 'Murugan' }]} setCustomers={() => {}}
            items={[{ id: 1, name: 'Urea', price: 100, stock: 10, cgst: 9, sgst: 9 }]} setItems={() => {}}
            user={MANAGER} addActivity={() => {}}
            storeInfo={{ name: 'Test Store' }}
            invoiceState={{ view: 'create', custId: '', invItems: [], selected: null, b2b: false }}
            setInvoiceState={() => {}}
          />
        </ToastProvider>
      );
    }).not.toThrow();
  });

  it('mounts in each view on its own', () => {
    for (const view of ['list', 'create']) {
      expect(() => renderAt(view).unmount()).not.toThrow();
    }
  });
});

describe('no page declares a hook after an early return', () => {
  const HOOK = /^ {2}(?:const|let)\s+[^=]+=\s*use(?:Memo|State|Effect|Callback|Ref|Context|Reducer|Id)\s*\(/;
  // A component-level early return: `  if (…) {` or `  if (…) return` at the
  // component's own indent. Deeper matches are inside callbacks.
  const EARLY = /^ {2}if \([^\n]*\)\s*\{?\s*$|^ {2}if \([^\n]*\) return/;

  const pages = readdirSync(resolve(root, 'src/pages')).filter((f) => f.endsWith('.jsx'));

  for (const file of pages) {
    it(`${file}`, () => {
      const lines = readFileSync(resolve(root, 'src/pages', file), 'utf8').split('\n');
      let firstEarlyReturn = -1;
      for (let i = 0; i < lines.length; i++) {
        if (firstEarlyReturn === -1 && EARLY.test(lines[i])) {
          // Only counts if this block actually returns out of the component.
          const window = lines.slice(i, i + 6).join('\n');
          if (/\breturn\b/.test(window)) firstEarlyReturn = i;
        }
        if (firstEarlyReturn !== -1 && i > firstEarlyReturn && HOOK.test(lines[i])) {
          throw new Error(
            `${file}:${i + 1} declares a hook after the early return at line ${firstEarlyReturn + 1}.\n` +
            `  ${lines[i].trim()}\n` +
            `Hooks must run on every render — move it up with the other hooks.`
          );
        }
      }
      expect(true).toBe(true);
    });
  }
});
