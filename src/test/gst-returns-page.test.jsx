/**
 * The GST Returns page.
 *
 * It leads with what would make the return WRONG and only then shows the
 * figures, so most of what is worth testing is the warnings: they are the
 * part a shopkeeper cannot work out for themselves from the totals.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import GstReturnsPage from '../pages/GstReturnsPage';
import { ToastProvider } from '../components/UIComponents';
import { currentMonth } from '../hooks/useGstPeriod';

beforeEach(() => {
  localStorage.getItem.mockReturnValue(null);
  window.matchMedia = vi.fn().mockImplementation((q) => ({
    matches: false, media: q, onchange: null,
    addListener: vi.fn(), removeListener: vi.fn(),
    addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
  }));
});

// The page opens on the current month, so the fixtures have to land in it.
const THIS_MONTH = `${currentMonth()}-05`;

const line = (price, rate, extra = {}) => ({
  itemId: extra.itemId ?? 1, name: 'urea', qty: 1, price, discount: 0,
  cgst: rate / 2, sgst: rate / 2, ...extra,
});
const invoice = (id, items, extra = {}) => ({
  id, customerId: 1, date: THIS_MONTH, items, total: 0, roundOff: 0, ...extra,
});

const STORE = { name: 'Uzhavan', gstNo: '33AAAAA0000A1Z5', stateCode: '33' };
const ITEMS = [{ id: 1, name: 'urea', hsnCode: '3102', unit: 'Bag' }];

const show = (props = {}) => render(
  <ToastProvider>
    <GstReturnsPage
      invoices={props.invoices || []}
      purchases={props.purchases || []}
      customers={props.customers || [{ id: 1, name: 'Ram' }]}
      items={props.items || ITEMS}
      storeInfo={props.storeInfo || STORE}
    />
  </ToastProvider>
);

const readiness = () => screen.getByText('Before you file').closest('.card');
/** The headline figure, read off the label next to it rather than by its
 *  value — ₹90.00 also appears as a CGST column figure. */
const payable = () => screen.getByText('Total payable in cash').nextElementSibling.textContent;

/**
 * Whether a readiness row is a pass or needs attention, read off the MARKER
 * rather than the wording. The label alone says nothing: it is computed
 * separately, so a check whose pass/fail flag was broken still reads
 * correctly while showing a tick beside a problem.
 */
const markerFor = (matcher) => {
  const row = within(readiness()).getByText(matcher).closest('li');
  return row.firstElementChild.textContent.trim();
};

describe('before you file', () => {
  it('passes a clean month', () => {
    show({ invoices: [invoice('INV-1', [line(100, 18)])] });
    expect(markerFor('Your GSTIN is on file')).toBe('✓');
    expect(markerFor('Every sale is intra-state')).toBe('✓');
    expect(markerFor('Every item sold has an HSN code')).toBe('✓');
  });

  it('says so when the store has no GSTIN, since the return is filed under it', () => {
    show({ storeInfo: { name: 'Uzhavan', stateCode: '33' }, invoices: [invoice('INV-1', [line(100, 18)])] });
    expect(markerFor(/No GSTIN in Store Settings/)).toBe('!');
  });

  it('names the invoice that charged CGST+SGST to another state', () => {
    show({ invoices: [invoice('INV-9', [line(100, 18)], { buyerGstin: '29AAAAA0000A1Z5' })] });
    expect(markerFor(/1 sale to a buyer registered in another state/)).toBe('!');
    expect(within(readiness()).getByText(/INV-9/)).toBeInTheDocument();
  });

  it('warns about an item with no HSN code', () => {
    show({ items: [{ id: 1, name: 'rope', unit: 'Piece' }], invoices: [invoice('INV-1', [line(100, 18)])] });
    expect(markerFor(/HSN row with no code/)).toBe('!');
  });

  it('asks for 0% sales to be classified rather than guessing', () => {
    show({ invoices: [invoice('INV-1', [line(500, 0)])] });
    expect(markerFor(/sold at 0%/)).toBe('!');
  });

  it('states that unpaid sales are included, which is the usual surprise', () => {
    show({ invoices: [invoice('INV-1', [line(100, 18)], { paidAmount: 0 })] });
    expect(within(readiness()).getByText(/not on the payment/)).toBeInTheDocument();
  });
});

describe('the figures', () => {
  it('shows what is payable in cash', () => {
    // 1000 at 18% = 90 CGST + 90 SGST, no purchases, so ₹180 is due.
    show({ invoices: [invoice('INV-1', [line(1000, 18)])] });
    expect(payable()).toBe('₹180.00');
  });

  it('offsets input credit against the liability', () => {
    show({
      invoices: [invoice('INV-1', [line(1000, 18)])],
      purchases: [{ id: 'PUR-1', date: THIS_MONTH, items: [line(500, 18)] }],
    });
    // 180 out, 90 in → 90 payable.
    expect(payable()).toBe('₹90.00');
  });

  it('separates a registered buyer from the counter', () => {
    show({ invoices: [
      invoice('INV-1', [line(100, 18)], { buyerGstin: '33AAAAA0000A1Z5' }),
      invoice('INV-2', [line(200, 18)]),
    ] });
    expect(screen.getByText(/Table 4A — B2B \(1 invoice\)/)).toBeInTheDocument();
    expect(screen.getByText(/Table 7 — B2C/)).toBeInTheDocument();
  });

  it('reports the chosen month only', () => {
    // The whole point of the page is one month's return. A sale from an
    // earlier month leaking in would overstate the liability and could not be
    // spotted from the totals.
    const [y, m] = currentMonth().split('-');
    const prev = Number(m) === 1 ? `${Number(y) - 1}-12-20` : `${y}-${String(Number(m) - 1).padStart(2, '0')}-20`;
    show({ invoices: [
      invoice('INV-NOW', [line(1000, 18)]),
      invoice('INV-OLD', [line(5000, 18)], { date: prev }),
    ] });
    expect(payable()).toBe('₹180.00');
    expect(screen.queryByText('INV-OLD')).toBeNull();
  });

  it('says a nil return is still due when nothing was sold', () => {
    show({ invoices: [] });
    expect(screen.getByText(/nil return is still due/)).toBeInTheDocument();
  });

  it('does not pretend it can submit to the portal', () => {
    show({ invoices: [invoice('INV-1', [line(100, 18)])] });
    expect(screen.getByText(/cannot submit to the portal itself/)).toBeInTheDocument();
  });
});
