/**
 * A tax invoice has to add up.
 *
 *   subtotal + CGST + SGST + roundOff === payable
 *
 * Documents saved before `roundOff` was recorded take `payable` from the
 * stored total but recompute the line figures. Those can differ by paise,
 * because the stored total was rounded to the rupee when the bill was raised.
 * The legacy branch reported `roundOff: 0` regardless, so a real invoice
 * (INV-002) printed lines summing to ₹999.99 under a stated payable of
 * ₹1,000.00 with a round-off row reading zero.
 */
import { describe, it, expect } from 'vitest';
import { documentFigures, round2, num } from '../utils/helpers';

/** One line of ₹980.39 at CGST 1% + SGST 1% — tax lands on a half paisa. */
const LINE = { qty: 1, price: 980.39, discount: 0, cgst: 1, sgst: 1 };
const reconciles = (f) =>
  Math.abs(round2(num(f.subtotal) + num(f.totalTax) + num(f.roundOff)) - round2(num(f.payable))) < 0.005;

describe('legacy documents (no stored roundOff)', () => {
  it('derives the round-off instead of reporting zero', () => {
    const f = documentFigures({ items: [LINE], total: 1000 });
    expect(f.legacy).toBe(true);
    expect(f.roundOff).toBeCloseTo(0.01, 2);
    expect(reconciles(f), 'lines do not add to the stated payable').toBe(true);
  });

  it('reports no round-off when there is genuinely none', () => {
    const f = documentFigures({ items: [{ qty: 1, price: 400, discount: 0, cgst: 9, sgst: 9 }], total: 472 });
    expect(f.roundOff).toBe(0);
    expect(reconciles(f)).toBe(true);
  });

  it('does not disguise a gap of a rupee or more as rounding', () => {
    // An edited total or a line removed after the fact is a real discrepancy.
    // Labelling it "round off" would hide it, so it stays visible.
    const f = documentFigures({ items: [LINE], total: 1200 });
    expect(f.roundOff).toBe(0);
    expect(reconciles(f), 'a large discrepancy was absorbed into round-off').toBe(false);
  });

  it('falls back to the computed total when none was stored', () => {
    const f = documentFigures({ items: [LINE] });
    expect(f.payable).toBeCloseTo(999.99, 2);
    expect(reconciles(f)).toBe(true);
  });
});

describe('documents with a stored roundOff', () => {
  it('uses the stored value and still reconciles', () => {
    const f = documentFigures({ items: [LINE], total: 1000, roundOff: 0.01 });
    expect(f.legacy).toBe(false);
    expect(f.roundOff).toBeCloseTo(0.01, 2);
    expect(reconciles(f)).toBe(true);
  });

  it('honours a stored zero rather than deriving one', () => {
    // An explicit 0 means "this document had no rounding" and must be trusted.
    const f = documentFigures({ items: [LINE], total: 999.99, roundOff: 0 });
    expect(f.roundOff).toBe(0);
    expect(reconciles(f)).toBe(true);
  });
});

describe('the identity holds for both shapes', () => {
  for (const [name, doc] of [
    ['legacy, rounds up',    { items: [LINE], total: 1000 }],
    ['legacy, exact',        { items: [{ qty: 2, price: 100, discount: 0, cgst: 9, sgst: 9 }], total: 236 }],
    ['stored roundOff',      { items: [LINE], total: 1000, roundOff: 0.01 }],
    ['zero-rated lines',     { items: [{ qty: 3, price: 50, discount: 0, cgst: 0, sgst: 0 }], total: 150 }],
  ]) {
    it(name, () => expect(reconciles(documentFigures(doc))).toBe(true));
  }
});
