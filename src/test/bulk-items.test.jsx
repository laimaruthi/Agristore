/**
 * "Add Multiple Items" — the GST fields.
 *
 * The bulk grid collected a name, a category, a price, a discount, stock, and
 * raw CGST/SGST boxes. It had no HSN code, no unit and no cost price at all,
 * and saveBulk dropped anything it did not know about. HSN is a required
 * column on a GST tax invoice, so a shop that stocked up through this screen
 * raised invalid invoices against every item it added — quietly, because
 * nothing on the screen said a field was missing.
 *
 * These tests pin the whole set to what the single-item form stores.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ItemsPage } from '../pages/ItemsPage';
import { ToastProvider } from '../components/UIComponents';

const MANAGER = { id: 1, name: 'Manager', role: 'manager' };

function renderItems() {
  const setItems = vi.fn();
  render(
    <ToastProvider>
      <ItemsPage
        items={[]}
        setItems={setItems}
        user={MANAGER}
        addActivity={() => {}}
        categories={['Seeds', 'Fertilizer']}
        categoryGst={{}}
        setCategoryGst={() => {}}
        onAddCategory={() => {}}
        onRemoveCategory={() => {}}
        customers={[]}
        storeInfo={{ name: 'Test Store' }}
        itemsStockFilter="all"
        setItemsStockFilter={() => {}}
        purchases={[]}
        searchPrefill=""
        setSearchPrefill={() => {}}
      />
    </ToastProvider>
  );
  fireEvent.click(screen.getByRole('button', { name: /add multiple/i }));
  return { setItems };
}

/** The saved array, read back out of the setItems updater. */
function savedRows(setItems) {
  expect(setItems).toHaveBeenCalled();
  const updater = setItems.mock.calls.at(-1)[0];
  return typeof updater === 'function' ? updater([]) : updater;
}

beforeEach(() => {
  localStorage.getItem.mockReturnValue(null);
});

describe('bulk item entry carries the GST fields', () => {
  it('offers a GST rate, an HSN code and a unit on every row', () => {
    renderItems();
    // One total rate per row rather than two half-rate boxes: a supplier's
    // price list quotes the total, and the halves are arithmetic.
    expect(screen.getAllByLabelText(/Total GST % for row/).length).toBeGreaterThan(0);
    expect(screen.getAllByLabelText(/HSN code for row/).length).toBeGreaterThan(0);
    expect(screen.getAllByLabelText(/Unit for row/).length).toBeGreaterThan(0);
    expect(screen.getAllByLabelText(/Purchase price for row/).length).toBeGreaterThan(0);
    expect(screen.getAllByLabelText(/Expiry date for row/).length).toBeGreaterThan(0);
  });

  it('splits a total GST rate into equal CGST and SGST halves', () => {
    renderItems();
    fireEvent.change(screen.getAllByLabelText(/Total GST % for row/)[0], { target: { value: '18' } });
    expect(screen.getByText('CGST 9 + SGST 9')).toBeInTheDocument();
  });

  it('saves the GST fields instead of dropping them', () => {
    const { setItems } = renderItems();

    fireEvent.change(screen.getAllByPlaceholderText('Item name')[0], { target: { value: 'Urea 50kg' } });
    fireEvent.change(screen.getAllByLabelText(/Total GST % for row/)[0], { target: { value: '5' } });
    fireEvent.change(screen.getAllByLabelText(/HSN code for row/)[0], { target: { value: '3102' } });
    fireEvent.change(screen.getAllByLabelText(/Unit for row/)[0], { target: { value: 'Bag' } });
    fireEvent.change(screen.getAllByLabelText(/Purchase price for row/)[0], { target: { value: '240' } });
    fireEvent.change(screen.getAllByLabelText(/Expiry date for row/)[0], { target: { value: '2027-06-30' } });

    fireEvent.click(screen.getByRole('button', { name: /Save 1 Items/i }));

    const [row] = savedRows(setItems);
    expect(row).toMatchObject({
      name: 'Urea 50kg',
      hsnCode: '3102',
      unit: 'Bag',
      // 240 typed is the ALL-IN cost: the column is always tax-inclusive, so
      // 240 / 1.05 is stored. The displayed figure stays 240.
      purchasePrice: 228.57,
      expiryDate: '2027-06-30',
      cgst: 2.5,
      sgst: 2.5,
    });
  });

  it('defaults the unit rather than saving an empty one', () => {
    const { setItems } = renderItems();
    fireEvent.change(screen.getAllByPlaceholderText('Item name')[0], { target: { value: 'Loose seed' } });
    fireEvent.click(screen.getByRole('button', { name: /Save 1 Items/i }));
    expect(savedRows(setItems)[0].unit).toBe('Piece');
  });
});

describe('bulk entry: the GST rate arriving after the price', () => {
  /** Fills row 1's name so the row is saved. */
  const nameRow = () => fireEvent.change(screen.getAllByPlaceholderText('Item name')[0], { target: { value: 'Urea 50kg' } });
  const setGst = (v) =>
    fireEvent.change(screen.getAllByLabelText(/Total GST % for row 1/i)[0], { target: { value: v } });
  const save = () => fireEvent.click(screen.getByRole('button', { name: /Save \d+ Item/i }));

  /** Nth numeric cell of row 1 carrying this placeholder, by column order. */
  const priceBox = () => screen.getAllByLabelText(/Price .*for row 1/i)[0];
  const costBox = () => screen.getAllByLabelText(/Purchase .*for row 1/i)[0];

  it('re-derives the COST when the rate is set after the cost was typed', () => {
    // The sales price was re-split on a rate change but the cost price was
    // not. Typing ₹118 inclusive and THEN choosing 18% left the cost stored
    // as 118 instead of 100 — cost overstated, so profit is understated on
    // every sale of that item and stock value is inflated.
    const { setItems } = renderItems();
    nameRow();
    fireEvent.change(costBox(), { target: { value: '118' } });   // cost typed first
    setGst('18');                                                 // rate chosen after
    save();

    const row = savedRows(setItems).at(-1);
    expect(Number(row.purchasePrice), 'cost kept the gross figure').toBeCloseTo(100, 2);
  });

  it('still re-derives the SALES price in the same situation', () => {
    const { setItems } = renderItems();
    nameRow();
    fireEvent.change(priceBox(), { target: { value: '118' } });
    setGst('18');
    save();

    const row = savedRows(setItems).at(-1);
    expect(Number(row.price)).toBeCloseTo(100, 2);
  });

  it('re-derives both prices when a CATEGORY sets the rate', () => {
    // Picking a category can rewrite the rate too, and it had the same gap.
    const setItems = vi.fn();
    render(
      <ToastProvider>
        <ItemsPage
          items={[]} setItems={setItems} user={MANAGER} addActivity={() => {}}
          categories={['Seeds', 'Fertilizer']}
          categoryGst={{ Fertilizer: 18 }}
          setCategoryGst={() => {}} onAddCategory={() => {}} onRemoveCategory={() => {}}
          customers={[]} storeInfo={{ name: 'Test Store' }}
          itemsStockFilter="all" setItemsStockFilter={() => {}}
          purchases={[]} searchPrefill="" setSearchPrefill={() => {}}
        />
      </ToastProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: /add multiple/i }));
    fireEvent.change(screen.getAllByPlaceholderText('Item name')[0], { target: { value: 'DAP' } });
    fireEvent.change(screen.getAllByLabelText(/Price .*for row 1/i)[0], { target: { value: '118' } });
    fireEvent.change(screen.getAllByLabelText(/Purchase .*for row 1/i)[0], { target: { value: '118' } });

    // Category carries 18% — chosen last, after both figures were typed.
    fireEvent.change(screen.getAllByLabelText(/Category for row 1/i)[0], { target: { value: 'Fertilizer' } });
    fireEvent.click(screen.getByRole('button', { name: /Save \d+ Item/i }));

    const row = savedRows(setItems).at(-1);
    expect(Number(row.price)).toBeCloseTo(100, 2);
    expect(Number(row.purchasePrice)).toBeCloseTo(100, 2);
  });
});

describe('the GST % box shows what was typed', () => {
  const gstBox = () => screen.getAllByLabelText(/Total GST % for row 1/i)[0];

  it('reads back the percentage, not the fraction', () => {
    // The box is a PERCENTAGE field — you type 7 for 7%. It was rendered
    // from gstRate(), which returns (cgst + sgst) / 100, so typing 7 showed
    // 0.07 back. The split underneath was right (3.5 + 3.5), which is what
    // made it look like only the box was broken.
    renderItems();
    fireEvent.change(gstBox(), { target: { value: '7' } });

    expect(gstBox().value, 'the box shows the fraction, not the percent').toBe('7');
    expect(screen.getByText(/CGST 3\.5 \+ SGST 3\.5/)).toBeInTheDocument();
  });

  it('does not shrink the rate each time the box is touched', () => {
    // The real damage: the value read back was 100x too small, so the next
    // edit halved THAT. 7 -> 0.07 -> 0.035 -> 0.0007, collapsing toward zero
    // with every interaction, and the saved rate went with it.
    renderItems();
    fireEvent.change(gstBox(), { target: { value: '18' } });
    expect(gstBox().value).toBe('18');

    // Re-submitting the value the box currently holds must be a no-op.
    fireEvent.change(gstBox(), { target: { value: gstBox().value } });
    expect(gstBox().value, 'the rate shrank on a second edit').toBe('18');
    expect(screen.getByText(/CGST 9 \+ SGST 9/)).toBeInTheDocument();
  });
});

describe('the bulk cost column is always tax-inclusive', () => {
  it('divides the typed cost by the row\'s GST rate', () => {
    // A supplier bill quotes one all-in number, so the cost column does not
    // follow the "Sales prices below include GST" checkbox above it. Storing
    // the typed figure as the base would overstate cost and understate profit
    // on every sale of the item.
    const { setItems } = renderItems();
    fireEvent.change(screen.getAllByPlaceholderText('Item name')[0], { target: { value: 'DAP' } });
    fireEvent.change(screen.getAllByLabelText(/Total GST % for row/)[0], { target: { value: '18' } });
    fireEvent.change(screen.getAllByLabelText(/Purchase price for row/)[0], { target: { value: '1180' } });
    fireEvent.click(screen.getByRole('button', { name: /Save 1 Items/i }));
    expect(Number(savedRows(setItems)[0].purchasePrice)).toBeCloseTo(1000, 2);
  });

  it('has no inclusive/exclusive checkbox left to get wrong', () => {
    // Both columns are fixed to tax-inclusive, so the checkbox had nothing to
    // decide. It was also hiding a bug: the cost column already STORED as
    // inclusive while still DISPLAYING gated on the checkbox, so typing 1180
    // with it off showed 1000 back immediately.
    renderItems();
    const boxes = screen.queryAllByRole('checkbox');
    expect(boxes.filter((b) => /include GST/i.test(b.getAttribute('aria-label') || b.closest('label')?.textContent || ''))).toHaveLength(0);
  });

  it('treats the SALES column as inclusive too', () => {
    const { setItems } = renderItems();
    fireEvent.change(screen.getAllByPlaceholderText('Item name')[0], { target: { value: 'Potash' } });
    fireEvent.change(screen.getAllByLabelText(/Total GST % for row/)[0], { target: { value: '20' } });
    fireEvent.change(screen.getAllByLabelText(/^price for row 1/i)[0], { target: { value: '1200' } });
    fireEvent.click(screen.getByRole('button', { name: /Save 1 Items/i }));
    expect(Number(savedRows(setItems)[0].price)).toBeCloseTo(1000, 2);
  });
});
