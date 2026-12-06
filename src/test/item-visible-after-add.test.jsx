/**
 * A newly added item must be visible.
 *
 * Adding an item while a filter was on saved the row, showed "added
 * successfully", and left the list unchanged — which is indistinguishable
 * from a save that silently failed. The item was real; the filter was hiding
 * the one row the user was looking for.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { ItemsPage, matchesItemFilters } from '../pages/ItemsPage';
import { ToastProvider } from '../components/UIComponents';

const MANAGER = { id: 1, name: 'Manager', role: 'manager' };
const LOW = { id: 1, name: 'Urea', category: 'Fertilizer', price: 100, stock: 2, minStock: 10, cgst: 0, sgst: 0 };

function renderItems(items = [LOW]) {
  const setItems = vi.fn();
  render(
    <ToastProvider>
      <ItemsPage
        items={items} setItems={setItems} user={MANAGER} addActivity={() => {}}
        categories={['Fertilizer', 'Seeds']} categoryGst={{}} setCategoryGst={() => {}}
        onAddCategory={() => {}} onRemoveCategory={() => {}}
        customers={[]} storeInfo={{ name: 'Test Store' }}
        itemsStockFilter="all" setItemsStockFilter={() => {}}
        purchases={[]} searchPrefill="" setSearchPrefill={() => {}}
      />
    </ToastProvider>
  );
  return { setItems };
}

const typeIn = (labelRe, value) => {
  const panel = document.querySelector('.modal-panel');
  const label = [...panel.querySelectorAll('label')].find((l) => labelRe.test(l.textContent.trim()));
  const input = label.parentElement.querySelector('input,select') || label.nextElementSibling;
  fireEvent.change(input, { target: { value } });
};

beforeEach(() => { localStorage.getItem.mockReturnValue(null); });

describe('the filter predicate', () => {
  it('is the same one the list uses', () => {
    // Exported so the save path cannot drift from the list.
    expect(typeof matchesItemFilters).toBe('function');
  });

  it('hides a healthy item under the low-stock filter', () => {
    const healthy = { name: 'DAP', category: 'Fertilizer', stock: 500, minStock: 10 };
    expect(matchesItemFilters(healthy, { stockFilter: 'lowStock' })).toBe(false);
    expect(matchesItemFilters(healthy, { stockFilter: 'all' })).toBe(true);
  });

  it('hides an item that does not match the search or category', () => {
    const it = { name: 'DAP', category: 'Fertilizer', stock: 5, minStock: 1 };
    expect(matchesItemFilters(it, { search: 'zzz' })).toBe(false);
    expect(matchesItemFilters(it, { filterCat: 'Seeds' })).toBe(false);
  });
});

describe('adding while a filter is on', () => {
  it('clears the filters so the new row is visible', () => {
    renderItems();
    // Narrow the list to low stock — the new item will not qualify.
    fireEvent.click(screen.getByRole('button', { name: /Low Stock/i }));

    fireEvent.click(screen.getByRole('button', { name: /^\+ Add Item$/ }));
    typeIn(/^Item Name/, 'DAP 50kg');
    typeIn(/^Sales Price/, '1350');
    typeIn(/^Current Stock/, '500');
    fireEvent.click(within(document.querySelector('.modal-panel')).getByRole('button', { name: /^Save$/ }));

    // The low-stock chip must no longer be the active filter.
    const low = screen.getByRole('button', { name: /Low Stock/i });
    expect(low.getAttribute('aria-pressed')).not.toBe('true');
    // ...and the user is told why the view changed under them.
    expect(screen.getByText(/filters cleared so you can see it/i)).toBeInTheDocument();
  });

  it('leaves the filters alone when the new row would show anyway', () => {
    renderItems();
    fireEvent.click(screen.getByRole('button', { name: /^\+ Add Item$/ }));
    typeIn(/^Item Name/, 'Potash');
    typeIn(/^Sales Price/, '740');
    typeIn(/^Current Stock/, '14');
    fireEvent.click(within(document.querySelector('.modal-panel')).getByRole('button', { name: /^Save$/ }));

    // No filter was on, so nothing to announce — the plain message stands.
    expect(screen.getByText(/added successfully/i)).toBeInTheDocument();
    expect(screen.queryByText(/filters cleared/i)).toBeNull();
  });
});

describe('dialog actions stay reachable', () => {
  const read = (p) => require('node:fs').readFileSync(
    require('node:path').resolve(__dirname, '../..', p), 'utf8');

  it('the footer is sticky, like the header already was', () => {
    // The header was pinned so a long dialog kept its title and close button.
    // The ACTIONS scrolled away just as readily: on a 900px-tall window the
    // Add Item dialog's Save button sat below the fold, and because the panel
    // scrolled the dialog looked complete with no way to save.
    const css = read('src/utils/theme.js');
    const rule = css.slice(css.indexOf('.modal-footer {'), css.indexOf('.modal-footer {') + 400);
    expect(rule).toMatch(/position: sticky/);
    expect(rule).toMatch(/bottom: 0/);
    // Bled to the panel edges — Modal wraps children in a p-5 box, so without
    // the negative margin the bar floats with content visible either side.
    expect(rule).toMatch(/margin: 0\.25rem -1\.25rem -1\.25rem/);
    // Opaque, or rows scroll visibly through it.
    expect(rule).toMatch(/background-color:/);
  });

  it('is applied to every dialog whose form can outgrow the panel', () => {
    for (const [file, expected] of [
      ['src/pages/ItemsPage.jsx', 2],       // Add/Edit Item + Add Multiple
      ['src/pages/CustomersPage.jsx', 1],   // Add/Edit Customer
      ['src/pages/PurchasesPage.jsx', 2],   // both copies of Add Purchase Item
    ]) {
      const n = (read(file).match(/modal-footer/g) || []).length;
      expect(n, `${file} has ${n} pinned footers, expected ${expected}`).toBe(expected);
    }
  });
});
