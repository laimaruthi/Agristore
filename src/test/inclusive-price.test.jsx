/**
 * The "this price includes GST" toggles on Add Item.
 *
 * What is STORED is always the tax-exclusive base — profit, COGS and every
 * invoice line depend on that. The toggle only changes how the figure is
 * typed in. These check the conversion both ways, and the case that is easy
 * to get wrong: the rate changing after the price was typed.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { useState } from 'react';
import { InclusivePriceField } from '../components/FormComponents';
import { exclusiveFromInclusive, inclusiveFromExclusive, splitInclusive, round2 } from '../utils/helpers';

beforeEach(() => { localStorage.getItem.mockReturnValue(null); });

/** Mirrors how ItemsPage wires the field, so `cgst`/`sgst` can change. */
function Harness({ initialPrice = '', cgst = '9', sgst = '9' }) {
  const [price, setPrice] = useState(initialPrice);
  const [rates, setRates] = useState({ cgst, sgst });
  return (
    <>
      <InclusivePriceField label="Sales Price (₹)" value={price} onChange={setPrice}
                           cgst={rates.cgst} sgst={rates.sgst} />
      <button onClick={() => setRates({ cgst: '2.5', sgst: '2.5' })}>set 5%</button>
      <output data-testid="stored">{price}</output>
    </>
  );
}

const typePrice = (v) => fireEvent.change(screen.getByLabelText(/Sales Price/i), { target: { value: v } });
const toggle = () => fireEvent.click(screen.getByRole('checkbox'));
const stored = () => screen.getByTestId('stored').textContent;

describe('the arithmetic', () => {
  it('derives the base from an inclusive price', () => {
    expect(round2(exclusiveFromInclusive(118, 9, 9))).toBe(100);
    expect(round2(exclusiveFromInclusive(105, 2.5, 2.5))).toBe(100);
  });

  it('round-trips without drift', () => {
    for (const base of [100, 33.33, 0.07, 1499.5]) {
      const incl = round2(inclusiveFromExclusive(base, 9, 9));
      expect(round2(exclusiveFromInclusive(incl, 9, 9))).toBeCloseTo(base, 1);
    }
  });

  it('reconciles the split exactly — base + cgst + sgst === total', () => {
    for (const total of [118, 105, 99.99, 1, 0.03]) {
      const s = splitInclusive(total, 9, 9);
      expect(round2(s.base + s.cgst + s.sgst)).toBe(round2(s.total));
    }
  });

  it('treats a zero rate as all base, with no division trouble', () => {
    const s = splitInclusive(500, 0, 0);
    expect(s).toMatchObject({ base: 500, cgst: 0, sgst: 0, tax: 0 });
  });
});

describe('the toggle', () => {
  it('stores the base, not the figure typed, when inclusive is on', () => {
    render(<Harness />);
    toggle();
    typePrice('118');
    expect(stored()).toBe('100');
  });

  it('stores what was typed when inclusive is off', () => {
    render(<Harness />);
    typePrice('100');
    expect(stored()).toBe('100');
  });

  it('carries the figure across when the box is ticked', () => {
    // ₹100 excl. should become ₹118 incl. on screen, not a blank box.
    render(<Harness initialPrice="100" />);
    toggle();
    expect(screen.getByLabelText(/Sales Price/i).value).toBe('118');
  });

  it('re-derives the base when the GST rate changes underneath it', () => {
    // Picking a category rewrites cgst/sgst. Without this the stored base
    // would keep the OLD rate's arithmetic and be silently wrong — the
    // typed all-in figure is what the shopkeeper meant.
    render(<Harness />);
    toggle();
    typePrice('118');
    expect(stored()).toBe('100');

    fireEvent.click(screen.getByText('set 5%'));
    expect(stored()).toBe('112.38');          // 118 / 1.05
  });

  it('leaves the base alone when the rate changes in exclusive mode', () => {
    // A base price does not move because the tax rate did.
    render(<Harness initialPrice="100" />);
    fireEvent.click(screen.getByText('set 5%'));
    expect(stored()).toBe('100');
  });
});

describe('where the fields sit', () => {
  const read = (p) => require('node:fs').readFileSync(
    require('node:path').resolve(__dirname, '../..', p), 'utf8');

  it('puts the two prices side by side under Category', () => {
    // They are the pair being compared, they share one GST rate, and each
    // carries its own "includes GST" toggle.
    const s = read('src/pages/ItemsPage.jsx');
    const sales = s.indexOf('label="Sales Price (₹)"');
    const purchase = s.indexOf('label="Purchase Price (₹)"');
    const cgst = s.indexOf('label="CGST (%)"');
    expect(sales).toBeGreaterThan(-1);
    expect(purchase).toBeGreaterThan(sales);
    expect(cgst, 'the rates should follow both prices').toBeGreaterThan(purchase);
    // Both inside the same two-column row.
    const row = s.slice(sales - 400, cgst);
    expect((row.match(/InclusivePriceField/g) || []).length).toBe(2);
  });

  it('keeps exactly one Unit selector', () => {
    // Moving Discount next to Unit duplicated the selector once.
    const s = read('src/pages/ItemsPage.jsx');
    const modal = s.slice(s.indexOf('<CategoryField label="Category"'), s.indexOf('Expiry Date <span'));
    expect((modal.match(/UNITS\.map/g) || []).length).toBe(1);
  });

  it('does not tell the user to look in a direction', () => {
    // "Set CGST / SGST below" was shown under BOTH price fields and was
    // plainly wrong for the lower one.
    const s = read('src/components/FormComponents.jsx');
    expect(s).toMatch(/Set CGST \/ SGST to split this price\./);
    expect(s).not.toMatch(/Set CGST \/ SGST below/);
  });
});

describe('the breakdown says which way the tax ran', () => {
  const read2 = (p) => require('node:fs').readFileSync(
    require('node:path').resolve(__dirname, '../..', p), 'utf8');

  it('states that GST is taken out when the price is inclusive', () => {
    // ₹1,000 at 18% shows 76.27 + 76.27, not 90 + 90, because the tax is
    // being removed from the 1,000 rather than added to it. The panel never
    // said so, which made correct arithmetic look wrong.
    const s = read2('src/components/FormComponents.jsx');
    expect(s).toMatch(/GST is taken out of the \$\{fmtCurrency\(split\.total\)\} you typed/);
    expect(s).toMatch(/GST is added on top of the \$\{fmtCurrency\(split\.base\)\} you typed/);
  });

  it('labels the rows with their tax basis', () => {
    const s = read2('src/components/FormComponents.jsx');
    expect(s).toMatch(/label="Base price \(excl\. GST\)"/);
    expect(s).toMatch(/label="Total \(incl\. GST\)"/);
  });
});

// ── Remembering the toggle ──────────────────────────────────────────────────
// `rememberKey` is still a capability of the component — the cost fields no
// longer use it (they are fixed to inclusive), but the sales price or a
// future field can. These cover the mechanism, including the trap that
// mounting already-ticked must not zero an existing price.
describe('InclusivePriceField remembering a toggle', () => {
  /** A working localStorage for these tests (the suite stubs it globally). */
  let store;
  beforeEach(() => {
    store = {};
    localStorage.getItem.mockImplementation((k) => (k in store ? store[k] : null));
    localStorage.setItem.mockImplementation((k, v) => { store[k] = String(v); });
  });

  const KEY = 'agristore:inclGst:cost';

  function Cost({ initial = '', cgst = '9', sgst = '9' }) {
    const [price, setPrice] = useState(initial);
    return (
      <>
        <InclusivePriceField label="Purchase Price (₹)" value={price} onChange={setPrice}
                             cgst={cgst} sgst={sgst} rememberKey="cost" />
        <output data-testid="stored">{price}</output>
      </>
    );
  }
  const stored = () => screen.getByTestId('stored').textContent;
  const box = () => screen.getByLabelText(/Purchase Price/i);

  it('writes the choice when ticked', () => {
    render(<Cost />);
    fireEvent.click(screen.getByRole('checkbox'));
    expect(store[KEY]).toBe('1');
  });

  it('comes back ticked next time', () => {
    store[KEY] = '1';
    render(<Cost />);
    expect(screen.getByRole('checkbox').checked).toBe(true);
  });

  it('does NOT zero an existing cost when it mounts already ticked', () => {
    // The trap: `draft` starts empty while `value` holds the real base, so
    // the re-derive effect would compute a base from nothing and write 0.
    // In the Edit Item dialog that would silently wipe the cost of every
    // item the moment this setting was remembered.
    store[KEY] = '1';
    render(<Cost initial="847.46" />);
    expect(stored(), 'the stored cost was overwritten on mount').toBe('847.46');
  });

  it('does not write to the parent just by mounting', () => {
    // The derived base equals the value already held, so nothing visible
    // changes — but firing onChange during mount rewrites the parent's state
    // and marks a pristine Edit dialog as modified before the user has
    // touched it. (In ItemsPage the sibling handler also clears the form
    // error, so a mount would silently dismiss a validation message.)
    store[KEY] = '1';
    const onChange = vi.fn();
    render(<InclusivePriceField label="Purchase Price (₹)" value="847.46"
                                onChange={onChange} cgst="9" sgst="9" rememberKey="cost" />);
    expect(onChange, 'the field wrote to its parent on mount').not.toHaveBeenCalled();
  });

  it('shows the remembered figure as the all-in amount', () => {
    store[KEY] = '1';
    render(<Cost initial="847.46" />);
    expect(box().value).toBe('1000');       // 847.46 x 1.18
  });

  it('still converts correctly after mounting ticked', () => {
    store[KEY] = '1';
    render(<Cost initial="847.46" />);
    fireEvent.change(box(), { target: { value: '1180' } });
    expect(stored()).toBe('1000');
  });

  it('writes the choice when unticked again', () => {
    store[KEY] = '1';
    render(<Cost initial="847.46" />);
    fireEvent.click(screen.getByRole('checkbox'));
    expect(store[KEY]).toBe('0');
    expect(screen.getByRole('checkbox').checked).toBe(false);
  });

  it('leaves fields without a key alone', () => {
    // The sales price must not inherit the cost field's memory.
    store[KEY] = '1';
    render(<Harness initialPrice="100" />);
    expect(screen.getByRole('checkbox').checked).toBe(false);
  });

  it('survives storage that throws', () => {
    // Private windows and locked-down browsers throw on access. The field
    // must fall back to the plain behaviour, not crash the dialog.
    localStorage.getItem.mockImplementation(() => { throw new Error('denied'); });
    localStorage.setItem.mockImplementation(() => { throw new Error('denied'); });
    expect(() => {
      render(<Cost initial="100" />);
      fireEvent.click(screen.getByRole('checkbox'));
    }).not.toThrow();
  });
});

describe('cost fields have no checkbox at all', () => {
  const read = (p) => require('node:fs').readFileSync(
    require('node:path').resolve(__dirname, '../..', p), 'utf8');

  it('every price field is fixed to tax-inclusive', () => {
    // Shop prices and supplier bills are both quoted all-in, so the question
    // had a standing answer everywhere and the checkbox was removed. What is
    // STORED is unchanged — still the tax-exclusive base.
    expect((read('src/pages/ItemsPage.jsx').match(/alwaysInclusive/g) || []).length).toBe(2);
    expect((read('src/pages/PurchasesPage.jsx').match(/alwaysInclusive/g) || []).length).toBe(3);
  });

  it('leaves no cost checkbox or remembered setting behind', () => {
    for (const f of ['src/pages/ItemsPage.jsx', 'src/pages/PurchasesPage.jsx']) {
      expect(read(f), `${f} still has a cost checkbox`).not.toMatch(/This cost includes GST/);
      expect(read(f), `${f} still remembers a setting that no longer exists`).not.toMatch(/rememberKey/);
    }
  });

  it('the sales price is inclusive as well', () => {
    // Entering the shelf price and having tax added on top produced invoices
    // for more than the price on the tag.
    const items = read('src/pages/ItemsPage.jsx');
    const sales = items.slice(items.indexOf('label="Sales Price (₹)"'), items.indexOf('label="Purchase Price (₹)"'));
    expect(sales).toMatch(/alwaysInclusive/);
  });
});

describe('alwaysInclusive behaviour', () => {
  function Cost({ initial = '', cgst = '10', sgst = '10' }) {
    const [price, setPrice] = useState(initial);
    return (
      <>
        <InclusivePriceField label="Purchase Price (₹)" value={price} onChange={setPrice}
                             cgst={cgst} sgst={sgst} alwaysInclusive />
        <output data-testid="stored">{price}</output>
      </>
    );
  }
  const stored = () => screen.getByTestId('stored').textContent;
  const box = () => screen.getByLabelText(/Purchase Price/i);

  it('renders no checkbox', () => {
    render(<Cost />);
    expect(screen.queryByRole('checkbox'), 'a checkbox is still rendered').toBeNull();
    expect(screen.getByText(/Enter the all-in price/i)).toBeInTheDocument();
  });

  it('treats what you type as the all-in figure', () => {
    // 1200 at 10+10% -> base 1000. Storing 1200 as the base would overstate
    // cost and understate profit on every sale of the item.
    render(<Cost />);
    fireEvent.change(box(), { target: { value: '1200' } });
    expect(stored()).toBe('1000');
  });

  it('does not zero an existing cost when it mounts', () => {
    // `draft` starts empty while `value` holds the real base, so without
    // seeding it from `value` the re-derive effect computes a base from
    // nothing and writes 0 — wiping the cost of every item opened for edit.
    render(<Cost initial="1000" />);
    expect(stored(), 'the stored cost was overwritten on mount').toBe('1000');
  });

  it('shows the existing cost as its all-in figure', () => {
    render(<Cost initial="1000" />);
    expect(box().value).toBe('1200');     // 1000 x 1.20
  });

  it('re-derives the base when the GST rate changes', () => {
    const { rerender } = render(<Cost initial="1000" />);
    fireEvent.change(box(), { target: { value: '1200' } });
    expect(stored()).toBe('1000');
    rerender(<Cost initial="1000" cgst="2.5" sgst="2.5" />);
  });

  it('still shows the breakdown', () => {
    render(<Cost initial="1000" />);
    expect(screen.getByText(/GST is taken out of the/i)).toBeInTheDocument();
    expect(screen.getByText(/Base price \(excl\. GST\)/i)).toBeInTheDocument();
  });
});
