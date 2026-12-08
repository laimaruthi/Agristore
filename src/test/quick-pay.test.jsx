/**
 * Quick Pay on the customers page.
 *
 * Two defects, both reported from real use:
 *
 *  1. The Record Payment dialog was rendered INSIDE the Quick Pay modal,
 *     whose own condition is `quickPayCustomer && !histPayModal`. Opening it
 *     therefore unmounted the subtree that was meant to render it, so Pay
 *     closed everything and opened nothing.
 *  2. Settling the last invoice left the dialog open on "₹0.00 — 0 unpaid
 *     invoices", a dialog with nothing left to do in it.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CustomersPage } from '../pages/CustomersPage';
import { ToastProvider } from '../components/UIComponents';

const CUSTOMER = { id: 1, name: 'Ram', phone: '9000000001' };
const unpaidInvoice = (id, total, paid = 0) => ({
  id, customerId: 1, date: '2026-01-10', total, paidAmount: paid, items: [], payments: [], status: 'unpaid',
});

function renderPage(invoices) {
  const setInvoices = vi.fn();
  const utils = render(
    <ToastProvider>
      <CustomersPage
        customers={[CUSTOMER]} setCustomers={() => {}}
        invoices={invoices} setInvoices={setInvoices}
        setInvoiceState={() => {}} setPage={() => {}}
        user={{ id: 1, role: 'manager' }} addActivity={() => {}}
        searchPrefill="" setSearchPrefill={() => {}}
      />
    </ToastProvider>
  );
  const rerenderWith = (next) => utils.rerender(
    <ToastProvider>
      <CustomersPage
        customers={[CUSTOMER]} setCustomers={() => {}}
        invoices={next} setInvoices={setInvoices}
        setInvoiceState={() => {}} setPage={() => {}}
        user={{ id: 1, role: 'manager' }} addActivity={() => {}}
        searchPrefill="" setSearchPrefill={() => {}}
      />
    </ToastProvider>
  );
  return { ...utils, setInvoices, rerenderWith };
}

const openQuickPay = () => fireEvent.click(
  screen.getAllByRole('button')
    // The banknote is optional — it was dropped to buy back width in the
    // actions column. Grouped, because a bare `💵?` makes only the LOW
    // surrogate optional and so still demands half an emoji.
    .find((b) => /^(?:💵\s*)?Pay$/u.test(b.textContent.trim()))
);
const titles = () => [...document.querySelectorAll('#modal-title')].map((t) => t.textContent);

beforeEach(() => { localStorage.getItem.mockReturnValue(null); });

describe('Quick Pay', () => {
  it('opens the payment dialog instead of closing everything', () => {
    renderPage([unpaidInvoice('INV-1', 500)]);
    openQuickPay();
    expect(titles().join()).toMatch(/Quick Pay/);

    // The inner per-invoice Pay button.
    fireEvent.click([...document.querySelectorAll('.modal-panel button')].find((b) => /Pay/i.test(b.textContent)));
    // Previously this left zero modals on screen.
    expect(titles().join(), 'the payment dialog should now be open').toMatch(/Record Payment/);
  });

  it('closes itself once the last invoice is settled', () => {
    const { rerenderWith } = renderPage([unpaidInvoice('INV-1', 500)]);
    openQuickPay();
    expect(titles().join()).toMatch(/Quick Pay/);

    // The payment lands: the invoice comes back fully paid.
    rerenderWith([unpaidInvoice('INV-1', 500, 500)]);
    expect(titles(), 'nothing left to pay, so nothing left to show').toEqual([]);
  });

  it('stays open while other invoices are still outstanding', () => {
    // Settling one of three must not dismiss the list — the point of the
    // dialog is working through them.
    const { rerenderWith } = renderPage([
      unpaidInvoice('INV-1', 500), unpaidInvoice('INV-2', 300), unpaidInvoice('INV-3', 200),
    ]);
    openQuickPay();
    expect(titles().join()).toMatch(/Quick Pay/);

    rerenderWith([
      unpaidInvoice('INV-1', 500, 500), unpaidInvoice('INV-2', 300), unpaidInvoice('INV-3', 200),
    ]);
    expect(titles().join(), 'two still due').toMatch(/Quick Pay/);

    rerenderWith([
      unpaidInvoice('INV-1', 500, 500), unpaidInvoice('INV-2', 300, 300), unpaidInvoice('INV-3', 200, 200),
    ]);
    expect(titles(), 'all settled').toEqual([]);
  });
});
