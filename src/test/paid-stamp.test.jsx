/**
 * The PAID stamp.
 *
 * A stamp is a CLAIM about the document, and the document is kept — printed,
 * downloaded, sent over WhatsApp. So the only thing really worth testing is
 * that it never appears on a bill with money still owing.
 */
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { readFileSync } from 'fs';
import { join } from 'path';
import PaidStamp from '../components/PaidStamp';

const css = readFileSync(join(__dirname, '..', 'index.css'), 'utf8');
const stampRule = css.slice(css.indexOf('.paid-stamp {'), css.indexOf('.paid-stamp-svg'));

const stamp = (props) => render(<PaidStamp {...props} />).container.querySelector('.paid-stamp');

describe('PaidStamp', () => {
  it('appears on a fully settled bill', () => {
    expect(stamp({ total: 1000, paid: 1000 })).not.toBeNull();
  });

  it('never appears while anything is still owing', () => {
    expect(stamp({ total: 1000, paid: 999.5 }), 'part paid').toBeNull();
    expect(stamp({ total: 1000, paid: 0 }), 'unpaid').toBeNull();
    expect(stamp({ total: 1000, paid: undefined }), 'no payment recorded').toBeNull();
  });

  it('tolerates the rounding a per-line tax split leaves behind', () => {
    // An exactly-settled bill can land a fraction either side of zero, which
    // is why the rest of the app uses the same half-paisa tolerance.
    expect(stamp({ total: 131.999, paid: 132 }), 'a hair overpaid').not.toBeNull();
    expect(stamp({ total: 132.004, paid: 132 }), 'a hair under, within tolerance').not.toBeNull();
    expect(stamp({ total: 132.5, paid: 132 }), 'genuinely short').toBeNull();
  });

  it('is decoration — the status is stated in words elsewhere', () => {
    const el = stamp({ total: 100, paid: 100 });
    expect(el).toHaveAttribute('aria-hidden', 'true');
  });

  it('is a round stamp, drawn rather than typeset', () => {
    // Curved text needs a real path; SVG textPath is the only way to set type
    // around a circle without shipping an image, and it stays sharp when the
    // PDF renders at print resolution rather than screen.
    const el = stamp({ total: 100, paid: 100, storeName: 'My Store' });
    expect(el.querySelectorAll('.paid-stamp-ring')).toHaveLength(2);
    expect(el.querySelector('textPath')).not.toBeNull();
    expect(el.textContent).toContain('MY STORE');
  });

  it('trims a long store name rather than letting it wrap round the arc', () => {
    const el = stamp({ total: 100, paid: 100, storeName: 'A'.repeat(60) });
    expect(el.querySelector('textPath').textContent.length).toBeLessThanOrEqual(26);
  });

  it('says SETTLED on money paid out, not PAID', () => {
    const el = stamp({ total: 100, paid: 100, label: 'SETTLED' });
    expect(el.textContent).toContain('SETTLED');
  });

  it('carries the settlement date when there is one', () => {
    const el = stamp({ total: 100, paid: 100, date: '2026-03-15' });
    expect(el.textContent).toMatch(/\d/);
  });

  it('is struck OVER the page, not hidden behind it', () => {
    // Underneath the content the mark was sliced into fragments: the
    // document's panels have opaque white backgrounds, so only the slivers of
    // ring falling in the gaps between them came through. A struck stamp sits
    // on top, at an opacity low enough to read the figures through.
    const z = stampRule.match(/z-index:\s*(\d+)/);
    expect(z, 'the stamp declares a z-index').not.toBeNull();
    expect(Number(z[1]), 'above the document content, which sits at 1').toBeGreaterThan(1);

    const op = Number(stampRule.match(/opacity:\s*\.?(\d+)/)[1].padStart(2, '0')) / 100;
    expect(op, 'faint enough to read through').toBeLessThanOrEqual(0.4);
    expect(op, 'solid enough to be a mark').toBeGreaterThanOrEqual(0.15);
    expect(stampRule, 'never takes a click').toMatch(/pointer-events:\s*none/);
  });

  it('switches ink for print, where the card is re-grounded on white', () => {
    // A single hardcoded colour cannot serve a dark themed card on screen AND
    // a white printed page; the first version used the print green and was
    // invisible on screen.
    expect(css).toMatch(/--stamp-ink:\s*var\(--t-accent-green/);
    expect(css).toMatch(/@media print[\s\S]{0,400}--stamp-ink:\s*#047857/);
  });
});
