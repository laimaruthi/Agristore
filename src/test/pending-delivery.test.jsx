/**
 * Finding pending deliveries on the customers page.
 *
 * The filter already narrowed the list to the right CUSTOMERS. What it could
 * not do was say which of their invoices was waiting — so finding the actual
 * invoice meant opening each one in turn.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { CustomersPage } from '../pages/CustomersPage';
import { ToastProvider } from '../components/UIComponents';

const CUSTOMER = { id: 1, name: 'Ram', phone: '9000000001' };
const invoice = (id, lines) => ({
  id, customerId: 1, date: '2026-01-10', total: 100, paidAmount: 100,
  status: 'paid', payments: [], items: lines,
});
const delivered = { itemId: 1, name: 'Seed', qty: 1, price: 100, delivered: true };
const waiting   = { itemId: 2, name: 'Urea', qty: 1, price: 100, delivered: false };

const renderPage = (invoices) => render(
  <ToastProvider>
    <CustomersPage
      customers={[CUSTOMER]} setCustomers={() => {}}
      invoices={invoices} setInvoices={() => {}}
      setInvoiceState={() => {}} setPage={() => {}}
      user={{ id: 1, role: 'manager' }} addActivity={() => {}}
      searchPrefill="" setSearchPrefill={() => {}}
    />
  </ToastProvider>
);

beforeEach(() => { localStorage.getItem.mockReturnValue(null); });

describe('pending delivery is findable without opening every invoice', () => {
  it('names the waiting invoices right on the customer row', () => {
    renderPage([
      invoice('INV-001', [delivered]),
      invoice('INV-002', [delivered, waiting]),
      invoice('INV-003', [waiting]),
    ]);
    const row = screen.getByText('Ram').closest('tr');
    expect(within(row).getByText(/To deliver/i)).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: 'INV-002' })).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: 'INV-003' })).toBeInTheDocument();
    // A fully delivered invoice is not listed.
    expect(within(row).queryByRole('button', { name: 'INV-001' })).toBeNull();
  });

  it('keeps the row a row when there are many', () => {
    const many = Array.from({ length: 6 }, (_, i) => invoice(`INV-10${i}`, [waiting]));
    renderPage(many);
    const row = screen.getByText('Ram').closest('tr');
    const listed = within(row).getAllByRole('button').filter((b) => /^INV-/.test(b.textContent));
    expect(listed).toHaveLength(3);
    expect(within(row).getByText('+3 more')).toBeInTheDocument();
  });

  it('says nothing when everything has gone out', () => {
    renderPage([invoice('INV-001', [delivered, delivered])]);
    const row = screen.getByText('Ram').closest('tr');
    expect(within(row).queryByText(/To deliver/i)).toBeNull();
  });

  it('counts INVOICES awaiting delivery, not customers', () => {
    // One customer holding three waiting invoices is three deliveries, not
    // one. This tile is what gets read when planning a run.
    renderPage([
      invoice('INV-001', [waiting]),
      invoice('INV-002', [waiting]),
      invoice('INV-003', [waiting]),
      invoice('INV-004', [delivered]),
    ]);
    // Deliveries owed moved out of the money strip and onto a chip beneath
    // it: they are an action to take, not a measure of the book. The figure
    // it has to get right is unchanged — three waiting invoices held by one
    // customer is three deliveries, not one.
    expect(screen.getByText(/3 invoices awaiting delivery/)).toBeInTheDocument();
    expect(screen.getByText(/across 1 customer/)).toBeInTheDocument();
    // And it must not quietly become the customer count again.
    expect(screen.queryByText(/1 invoice awaiting delivery/)).toBeNull();
  });

  it('shows how much of each invoice is outstanding when expanded', () => {
    renderPage([invoice('INV-002', [delivered, waiting])]);
    fireEvent.click(screen.getByRole('button', { name: /expand/i }));
    expect(screen.getByText(/1 of 2 pending/)).toBeInTheDocument();
  });

  it('marks a fully delivered invoice as done in the ledger', () => {
    renderPage([invoice('INV-001', [delivered])]);
    fireEvent.click(screen.getByRole('button', { name: /expand/i }));
    // Scoped to the ledger row — "delivered" also appears in the Delivery
    // filter's own options above the table.
    const ledgerRow = screen.getByRole('button', { name: 'INV-001' }).closest('tr');
    expect(within(ledgerRow).getByText(/✓ delivered/)).toBeInTheDocument();
  });
});
