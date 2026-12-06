/**
 * The transaction-completed overlay, and the pages that mount it.
 *
 * It is reserved for the three events that move money and leave a document
 * worth quoting later — invoice raised, purchase recorded, payment taken.
 * Everything else that succeeds stays on the toast, which draws its own tick.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import InvoicesPage from '../pages/InvoicesPage';
import { ToastProvider } from '../components/UIComponents';
import TransactionSuccess from '../components/TransactionSuccess';
import { readFileSync } from 'fs';
import { join } from 'path';

beforeEach(() => {
  localStorage.getItem.mockReturnValue(null);
  window.matchMedia = vi.fn().mockImplementation((q) => ({
    matches: q.includes('prefers-reduced-motion'), media: q, onchange: null,
    addListener: vi.fn(), removeListener: vi.fn(),
    addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
  }));
});

describe('TransactionSuccess', () => {
  it('announces itself without claiming to be a dialog', () => {
    // role="dialog" would promise an interaction that is not there, and would
    // oblige it to take focus — at a counter that means the next barcode scan
    // goes into nothing.
    render(<TransactionSuccess title="Invoice created" headline="INV-1" sub="Ram" amount="₹500" onDone={() => {}} />);
    // Queried from the document, not the render container: this is portalled
    // into <body> so that no ancestor transform or filter can re-anchor it
    // away from the viewport.
    const el = document.querySelector('.inv-done');
    expect(el).toHaveAttribute('role', 'status');
    expect(el).toHaveAttribute('aria-live', 'polite');
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it('clears itself after its moment', () => {
    vi.useFakeTimers();
    const onDone = vi.fn();
    render(<TransactionSuccess title="Invoice created" headline="INV-1" onDone={onDone} duration={1500} />);
    expect(onDone).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1600);
    expect(onDone).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('gets out of the way on any key or click', () => {
    // The next sale is already being rung up; nobody waits for an animation.
    vi.useFakeTimers();
    const onDone = vi.fn();
    render(<TransactionSuccess title="Invoice created" headline="INV-1" onDone={onDone} duration={9000} />);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }));
    expect(onDone).toHaveBeenCalledTimes(1);
    // And the pending timer must not fire a second time.
    vi.advanceTimersByTime(10000);
    expect(onDone).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
});

describe('the overlay reaches every view of the invoices page', () => {
  // The bug this covers: the overlay was mounted only in the list branch, but
  // saving an invoice switches the view to `detail`. The confirmation never
  // played at the moment it was for — it sat in state until you pressed Back,
  // then played over the list, describing an invoice you had already left.
  const props = {
    invoices: [{ id: 'INV-1', customerId: 1, date: '2026-01-01', total: 500, items: [], payments: [] }],
    setInvoices: () => {}, customers: [{ id: 1, name: 'Ram', phone: '9' }], setCustomers: () => {},
    items: [], setItems: () => {}, user: { id: 1, role: 'manager' }, addActivity: () => {},
    storeInfo: { name: 'S' }, invoiceState: { view: 'list', custId: '', invItems: [], selected: null },
    setInvoiceState: () => {}, setPage: () => {}, companies: [], categoryGst: {},
    searchPrefill: '', setSearchPrefill: () => {},
  };

  const renderAt = (invoiceState) => render(
    <ToastProvider>
      <InvoicesPage {...props} invoiceState={{ ...props.invoiceState, ...invoiceState }} />
    </ToastProvider>
  );

  it('routes all three view branches through one wrapper', () => {
    // jsdom cannot easily drive a full sale, so this pins the structure that
    // makes the bug impossible: no branch returns without the wrapper.
    const src = readFileSync(join(__dirname, '..', 'pages', 'InvoicesPage.jsx'), 'utf8');
    // Only the page's OWN view branches, which sit at two or four spaces of
    // indentation. Returns deeper than that belong to helper components in
    // the same file and have nothing to do with the overlay.
    const bare = src.match(/^ {2,4}return \(\s*$/gm) || [];
    const wrapped = src.match(/^ {2,4}return withOverlay\(/gm) || [];
    expect(wrapped.length).toBe(3);
    expect(bare, 'a page-level view branch returning without the overlay wrapper').toHaveLength(0);
  });

  it('renders the list view without crashing', () => {
    renderAt({ view: 'list' });
    expect(screen.getByText(/INV-1/)).toBeInTheDocument();
  });

  it('renders the detail view without crashing', () => {
    const sel = props.invoices[0];
    renderAt({ view: 'detail', selected: sel });
    expect(document.body.textContent).toContain('INV-1');
  });
});

describe('every page that mounts the overlay routes all its branches through it', () => {
  // The original bug: the overlay was mounted in only one of InvoicesPage's
  // three return points, so saving (which switches to the detail view) left
  // the confirmation waiting until you pressed Back.
  //
  // Counting has to be SCOPE-AWARE. These files also define module-level
  // helper components whose returns are at the same indentation as the page's
  // own — an earlier version of this test counted those as view branches,
  // which is how two of them ended up wrapped and throwing.
  const branchesOf = (page) => {
    const src = readFileSync(join(__dirname, '..', 'pages', `${page}.jsx`), 'utf8').split('\n');
    let fn = null;
    const out = { wrapped: 0, bare: [] };
    src.forEach((line, i) => {
      const m = line.match(/^(?:export )?(?:default )?function (\w+)|^const (\w+) = \(/);
      if (m) fn = m[1] || m[2];
      if (fn !== page) return;                       // helper component, not a view
      if (/^ {2,4}return withOverlay\($/.test(line)) out.wrapped += 1;
      else if (/^ {2,4}return \($/.test(line)) out.bare.push(i + 1);
    });
    return out;
  };

  it.each([
    ['InvoicesPage', 3],
    ['PurchasesPage', 4],
    ['ItemsPage', 1],
    ['CustomersPage', 1],
  ])('%s wraps all %i of its own view branches', (page, expected) => {
    const { wrapped, bare } = branchesOf(page);
    expect(wrapped).toBe(expected);
    expect(bare, `a view branch in ${page} returning without the overlay`).toEqual([]);
  });
});

describe('bulk actions get ONE confirmation, not one per row', () => {
  // This is the thing that made item-add look risky: twenty overlays at two
  // seconds each is forty seconds of standing still. A bulk save is a single
  // action, so it gets a single overlay carrying the count — the worry is
  // handled here rather than by leaving bulk out.
  it.each([
    ['ItemsPage.jsx', /items added in bulk/],
    ['CustomersPage.jsx', /customers imported from/],
  ])('%s sets one overlay for the whole batch', (file, marker) => {
    const src = readFileSync(join(__dirname, '..', 'pages', file), 'utf8');
    const idx = src.search(marker);
    expect(idx, 'the bulk success site').toBeGreaterThan(-1);
    // The setJustCreated that follows the bulk toast carries a COUNT, which
    // only makes sense for one overlay describing the whole batch.
    const after = src.slice(idx, idx + 420);
    expect(after).toMatch(/setJustCreated\(/);
    expect(after).toMatch(/\.length/);
  });

  it('never calls the overlay from inside a row loop', () => {
    for (const file of ['ItemsPage.jsx', 'CustomersPage.jsx']) {
      const src = readFileSync(join(__dirname, '..', 'pages', file), 'utf8');
      // A setJustCreated inside a .map/.forEach body would fire per row.
      expect(src, file).not.toMatch(/\.(map|forEach)\([^)]*\)\s*=>\s*\{[^}]*setJustCreated/s);
    }
  });
});

describe('withOverlay is only used where it is in scope', () => {
  // The regression this covers: a bulk edit wrapped `return (` with
  // `return withOverlay(` across a whole file, and caught two module-level
  // HELPER components in ItemsPage along with the page itself. withOverlay is
  // a closure inside the page component, so the helpers threw
  // "ReferenceError: withOverlay is not defined" the moment one rendered —
  // the Add Item dialog took the whole app down.
  it.each(['InvoicesPage', 'PurchasesPage', 'ItemsPage', 'CustomersPage'])(
    '%s calls it only from the page component',
    (page) => {
      const src = readFileSync(join(__dirname, '..', 'pages', `${page}.jsx`), 'utf8').split('\n');
      let fn = null;
      const offenders = [];
      src.forEach((line, i) => {
        const m = line.match(/^(?:export )?(?:default )?function (\w+)|^const (\w+) = \(/);
        if (m) fn = m[1] || m[2];
        if (line.includes('withOverlay(') && !line.includes('const withOverlay') && fn !== page) {
          offenders.push(`line ${i + 1} inside ${fn}`);
        }
      });
      expect(offenders, `withOverlay used outside ${page}`).toEqual([]);
    }
  );
});

describe('dialogs escape their page entirely', () => {
  // position:fixed is only relative to the viewport while NO ancestor
  // establishes a containing block — and transform, filter, backdrop-filter,
  // perspective and will-change all do. The app's own page transition put a
  // transform on the wrapper around every page, which re-anchored every
  // dialog to that wrapper and cut the bottom off the tall ones.
  //
  // Fixing that one transform fixes today's bug; portalling fixes the class.
  it.each([
    ['components/UIComponents.jsx', 'Modal'],
    ['components/TransactionSuccess.jsx', 'TransactionSuccess'],
  ])('%s renders through a portal', (file) => {
    const src = readFileSync(join(__dirname, '..', file), 'utf8');
    expect(src).toMatch(/createPortal\(/);
    expect(src).toMatch(/document\.body/);
  });

  it('the page wrapper does not keep a transform after animating', () => {
    // animation-fill-mode:both leaves the last keyframe applied, and
    // `transform: none` in a keyframe computes to the identity MATRIX, which
    // is not none and still makes a containing block. `backwards` releases
    // the property instead.
    const css = readFileSync(join(__dirname, '..', 'index.css'), 'utf8');
    const rule = css.slice(css.indexOf('.page-enter {'), css.indexOf('@keyframes page-in'));
    expect(rule).toMatch(/animation:[^;]*\bbackwards\b/);
    expect(rule).not.toMatch(/animation:[^;]*\bboth\b/);
  });
});
