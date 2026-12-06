/**
 * GST on the Purchases side.
 *
 * Three separate places can set a tax rate here, and they must agree with how
 * the Items page behaves — a shop keeps one rate per category, and an item
 * bought at 18% is sold at 18%.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import PurchasesPage from '../pages/PurchasesPage';
import { ToastProvider } from '../components/UIComponents';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const read = (p) => readFileSync(resolve(root, p), 'utf8');

const MANAGER = { id: 1, name: 'Manager', role: 'manager' };

function renderPurchases(extra = {}) {
  const setPurchaseItems = vi.fn();
  render(
    <ToastProvider>
      <PurchasesPage
        purchases={[]} setPurchases={() => {}}
        purchaseItems={[]} setPurchaseItems={setPurchaseItems}
        purchaseCategories={['Fertilizer', 'Seeds']}
        setPurchaseCategories={() => {}}
        companies={[]} setCompanies={() => {}}
        items={[]} setItems={() => {}}
        user={MANAGER} addActivity={() => {}}
        categoryGst={{ Fertilizer: 18 }} setCategoryGst={() => {}}
        purchaseState={{ view: 'manage-items', compId: '', purItems: [], selected: null }}
        setPurchaseState={() => {}}
        storeInfo={{ name: 'Test Store' }}
        onAddPurchaseCategory={() => {}} onRemovePurchaseCategory={() => {}}
        {...extra}
      />
    </ToastProvider>
  );
  return { setPurchaseItems };
}

beforeEach(() => { localStorage.getItem.mockReturnValue(null); });

describe('choosing a category on a purchase item', () => {
  it('applies the rate that category already carries', () => {
    // The Items page fills CGST/SGST from categoryGst when a category is
    // picked. Purchases passed categoryGst in but ignored it, so the same
    // category gave 18% on one screen and 0% on the other — and a purchase
    // saved at 0% records no input tax against a supplier bill that charged
    // it.
    renderPurchases();
    fireEvent.click(screen.getByRole('button', { name: /New Purchase Item/i }));

    const category = screen.getByLabelText(/^Category$/i);
    fireEvent.change(category, { target: { value: 'Fertilizer' } });

    expect(screen.getByLabelText(/CGST %/i).value).toBe('9');
    expect(screen.getByLabelText(/SGST %/i).value).toBe('9');
  });
});

describe('both copies of the form behave the same', () => {
  it('neither hand-rolls its own category handler', () => {
    // The add-purchase-item form is rendered twice, byte-identical. Fixing
    // one and not the other is the obvious way for this to half-work, so the
    // handler lives in one named function both call.
    const s = read('src/pages/PurchasesPage.jsx');
    const uses = s.match(/onChange=\{pickPurchaseCategory\}/g) || [];
    expect(uses.length, 'the two forms do not share one category handler').toBe(2);
  });
});

describe('the line price conversion', () => {
  it('unwinds an all-in price using the selected item\'s own rate', () => {
    // addLine converts at SUBMIT time from item.cgst/item.sgst, so there is
    // no window where a stale rate is baked into the stored figure — the bug
    // the bulk item grid had.
    const s = read('src/pages/PurchasesPage.jsx');
    const fn = s.slice(s.indexOf('const addLine = ()'), s.indexOf('const removeLine'));
    expect(fn).toMatch(/exclusiveFromInclusive\(typedPrice, item\.cgst, item\.sgst\)/);
    expect(fn).toMatch(/addPurPriceIncl/);
  });
});
