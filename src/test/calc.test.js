// ── Unit tests for money math (helpers.js) ──────────────────────────────────
// These guard the calculation layer used by invoices, purchases, dashboard,
// and reports: line base/tax/total, rounding, cost-of-goods, and the
// NaN-safe currency formatter.
import { describe, it, expect } from 'vitest';
import {
  num, round2, fmtCurrency,
  lineBase, lineTax, lineTotal, lineCost, invoiceCOGS,
  gstRate, splitInclusive, exclusiveFromInclusive, inclusiveFromExclusive,
  lineBaseR, lineCgst, lineSgst, lineTotalR, documentTotals, documentFigures, gstSummary,
  isValidGstin, normalizeGstin, gstinStateCode, isB2B, hasGstin, newInvId, b2bSalesRows,
} from '../utils/helpers';

describe('num (numeric coercion guard)', () => {
  it('passes through finite numbers and numeric strings', () => {
    expect(num(5)).toBe(5);
    expect(num(-2.5)).toBe(-2.5);
    expect(num('42')).toBe(42);
    expect(num('3.14')).toBeCloseTo(3.14);
  });
  it('coerces undefined / null / NaN / Infinity / junk to 0', () => {
    expect(num(undefined)).toBe(0);
    expect(num(null)).toBe(0);
    expect(num(NaN)).toBe(0);
    expect(num(Infinity)).toBe(0);
    expect(num('abc')).toBe(0);
    expect(num({})).toBe(0);
  });
});

describe('round2 (paise rounding)', () => {
  it('rounds to two decimals', () => {
    expect(round2(1.236)).toBe(1.24);
    expect(round2(1.234)).toBe(1.23);
    expect(round2(10 / 3)).toBe(3.33);
  });
  it('is FP-safe for additive drift', () => {
    expect(round2(0.1 + 0.2)).toBe(0.3);
  });
  it('treats junk as 0', () => {
    expect(round2(undefined)).toBe(0);
    expect(round2('x')).toBe(0);
  });
});

describe('fmtCurrency', () => {
  it('formats with Indian grouping and 2 decimals', () => {
    expect(fmtCurrency(1234567.89)).toBe('₹12,34,567.89');
    expect(fmtCurrency(0)).toBe('₹0.00');
    expect(fmtCurrency(-500)).toBe('₹-500.00');
  });
  it('clamps to 2 decimals', () => {
    expect(fmtCurrency(10.999)).toBe('₹11.00');
  });
  it('never renders NaN — undefined/null/NaN become ₹0.00', () => {
    expect(fmtCurrency(undefined)).toBe('₹0.00');
    expect(fmtCurrency(null)).toBe('₹0.00');
    expect(fmtCurrency(NaN)).toBe('₹0.00');
    expect(fmtCurrency('not a number')).toBe('₹0.00');
  });
});

describe('line-item math', () => {
  const line = { qty: 2, price: 100, discount: 10, cgst: 9, sgst: 9, cost: 60 };

  it('lineBase applies quantity, price and discount%', () => {
    expect(lineBase(line)).toBe(180); // 2 × 100 × (1 − 0.10)
    expect(lineBase({ qty: 3, price: 50, discount: 0 })).toBe(150);
  });
  it('lineTax applies (cgst + sgst)% to the base', () => {
    expect(lineTax(line)).toBeCloseTo(32.4); // 180 × 0.18
  });
  it('lineTotal = base + tax', () => {
    expect(lineTotal(line)).toBeCloseTo(212.4);
  });
  it('lineCost = qty × unit cost', () => {
    expect(lineCost(line)).toBe(120); // 2 × 60
  });
  it('coerces string fields (form inputs arrive as strings)', () => {
    expect(lineBase({ qty: '2', price: '100', discount: '10' })).toBe(180);
    expect(lineTax({ qty: '1', price: '100', cgst: '9', sgst: '9' })).toBeCloseTo(18);
  });
  it('never produces NaN when fields are missing', () => {
    expect(lineBase({})).toBe(0);
    expect(lineTax({ qty: 5, price: 10 })).toBe(0); // no gst → 0 tax, not NaN
    expect(lineTotal({ qty: 1, price: 10 })).toBe(10);
    expect(lineCost({ qty: 4 })).toBe(0); // no cost recorded
  });
});

describe('tax-inclusive split', () => {
  it('backs the base price out of an all-in figure', () => {
    const s = splitInclusive(118, 9, 9);
    expect(s.base).toBe(100);
    expect(s.cgst).toBe(9);
    expect(s.sgst).toBe(9);
    expect(s.total).toBe(118);
  });

  it('is the exact inverse of lineTax for one unit', () => {
    const s = splitInclusive(118, 9, 9);
    const line = { qty: 1, price: s.base, discount: 0, cgst: 9, sgst: 9 };
    expect(round2(lineTotal(line))).toBe(118);
  });

  it('base + cgst + sgst always reconciles to the total exactly', () => {
    // Amounts chosen to land on rounding boundaries (100/1.18 = 84.7457…).
    for (const [amt, c, g] of [[100, 9, 9], [999.99, 6, 6], [0.01, 2.5, 2.5], [57, 14, 14], [1234.56, 9, 9]]) {
      const s = splitInclusive(amt, c, g);
      expect(round2(s.base + s.cgst + s.sgst)).toBe(s.total);
      expect(s.tax).toBe(round2(s.cgst + s.sgst));
    }
  });

  it('apportions tax in the ratio of the two rates, not blindly in half', () => {
    const s = splitInclusive(118, 12, 6);
    expect(s.base).toBe(100);
    expect(s.cgst).toBe(12);
    expect(s.sgst).toBe(6);
  });

  it('treats a zero-GST item as all base — no divide-by-zero', () => {
    const s = splitInclusive(250, 0, 0);
    expect(s).toEqual({ base: 250, cgst: 0, sgst: 0, tax: 0, total: 250 });
  });

  it('coerces string inputs and never yields NaN', () => {
    expect(splitInclusive('118', '9', '9').base).toBe(100);
    const s = splitInclusive(undefined, null, NaN);
    expect(s.base).toBe(0);
    expect(s.tax).toBe(0);
  });

  it('round-trips exclusive → inclusive → exclusive', () => {
    expect(round2(exclusiveFromInclusive(inclusiveFromExclusive(250, 6, 6), 6, 6))).toBe(250);
    expect(round2(inclusiveFromExclusive(100, 9, 9))).toBe(118);
  });

  it('gstRate sums the two halves as a fraction', () => {
    expect(gstRate(9, 9)).toBeCloseTo(0.18);
    expect(gstRate('2.5', '2.5')).toBeCloseTo(0.05);
    expect(gstRate(undefined, undefined)).toBe(0);
  });
});

describe('printed document must foot', () => {
  // Amounts picked so the per-line tax lands on a half-paise — the case that
  // used to make the printed CGST column disagree with the CGST total row.
  const awkward = [
    { qty: 3, price: 33.33, discount: 0, cgst: 9, sgst: 9 },
    { qty: 1, price: 0.05, discount: 0, cgst: 9, sgst: 9 },
    { qty: 7, price: 14.99, discount: 5, cgst: 9, sgst: 9 },
  ];

  it('the CGST and SGST columns add up to their totals', () => {
    const t = documentTotals(awkward);
    expect(round2(awkward.reduce((s, l) => s + lineCgst(l), 0))).toBe(t.cgst);
    expect(round2(awkward.reduce((s, l) => s + lineSgst(l), 0))).toBe(t.sgst);
  });

  it('the line Total column adds up to the grand total', () => {
    const t = documentTotals(awkward);
    expect(round2(awkward.reduce((s, l) => s + lineTotalR(l), 0))).toBe(t.total);
  });

  it('the Taxable column adds up to the subtotal', () => {
    const t = documentTotals(awkward);
    expect(round2(awkward.reduce((s, l) => s + lineBaseR(l), 0))).toBe(t.subtotal);
  });

  it('subtotal + totalTax === total, and totalTax === cgst + sgst', () => {
    for (const items of [awkward, [{ qty: 1, price: 0.01, cgst: 2.5, sgst: 2.5 }], []]) {
      const t = documentTotals(items);
      expect(round2(t.subtotal + t.totalTax)).toBe(t.total);
      expect(round2(t.cgst + t.sgst)).toBe(t.totalTax);
    }
  });

  it('each printed line is self-verifiable: CGST === Taxable x rate', () => {
    for (const l of awkward) {
      expect(lineCgst(l)).toBe(round2(lineBaseR(l) * l.cgst / 100));
      expect(lineTotalR(l)).toBe(round2(lineBaseR(l) + lineCgst(l) + lineSgst(l)));
    }
  });

  it('handles missing items and zero-GST lines without NaN', () => {
    expect(documentTotals()).toEqual({ subtotal: 0, cgst: 0, sgst: 0, totalTax: 0, total: 0, payable: 0, roundOff: 0 });
    const t = documentTotals([{ qty: 2, price: 50 }]);
    expect(t).toEqual({ subtotal: 100, cgst: 0, sgst: 0, totalTax: 0, total: 100, payable: 100, roundOff: 0 });
  });
});

describe('gstSummary (GST-wise sales)', () => {
  const invoices = [
    { id: 'A', items: [
      { qty: 2, price: 100, discount: 0, cgst: 9, sgst: 9 },   // 18% slab
      { qty: 1, price: 50,  discount: 0, cgst: 2.5, sgst: 2.5 }, // 5% slab
    ] },
    { id: 'B', items: [
      { qty: 3, price: 10, discount: 0, cgst: 9, sgst: 9 },    // 18% slab again
      { qty: 1, price: 80, discount: 0 },                       // no GST → 0% slab
    ] },
  ];

  it('groups lines by combined rate, lowest slab first', () => {
    const { rows } = gstSummary(invoices);
    expect(rows.map((r) => r.rate)).toEqual([0, 5, 18]);
  });

  it('sums taxable value and the CGST/SGST split per slab', () => {
    const { rows } = gstSummary(invoices);
    const s18 = rows.find((r) => r.rate === 18);
    expect(s18.taxable).toBe(230);   // 200 + 30
    expect(s18.cgst).toBe(20.7);
    expect(s18.sgst).toBe(20.7);
    expect(s18.tax).toBe(41.4);
    expect(s18.total).toBe(271.4);
    expect(s18.lines).toBe(2);
  });

  it('keeps zero-rated sales as their own 0% slab, not dropped', () => {
    const { rows } = gstSummary(invoices);
    const s0 = rows.find((r) => r.rate === 0);
    expect(s0.taxable).toBe(80);
    expect(s0.tax).toBe(0);
  });

  it('slab rows add up to the grand totals', () => {
    const { rows, totals } = gstSummary(invoices);
    expect(round2(rows.reduce((s, r) => s + r.taxable, 0))).toBe(totals.taxable);
    expect(round2(rows.reduce((s, r) => s + r.cgst, 0))).toBe(totals.cgst);
    expect(round2(rows.reduce((s, r) => s + r.sgst, 0))).toBe(totals.sgst);
    expect(round2(rows.reduce((s, r) => s + r.total, 0))).toBe(totals.total);
  });

  it('agrees with documentTotals over the same invoices', () => {
    const { totals } = gstSummary(invoices);
    const perDoc = invoices.map((i) => documentTotals(i.items));
    expect(totals.taxable).toBe(round2(perDoc.reduce((s, d) => s + d.subtotal, 0)));
    expect(totals.tax).toBe(round2(perDoc.reduce((s, d) => s + d.totalTax, 0)));
    expect(totals.total).toBe(round2(perDoc.reduce((s, d) => s + d.total, 0)));
  });

  it('handles no invoices and malformed rows without throwing', () => {
    expect(gstSummary()).toEqual({ rows: [], totals: { taxable: 0, cgst: 0, sgst: 0, tax: 0, total: 0, invoices: 0 } });
    expect(gstSummary([{ id: 'x' }]).rows).toEqual([]);
    expect(gstSummary([{ items: [{}] }]).rows[0].rate).toBe(0);
  });
});

describe('round-off to the nearest rupee', () => {
  const at = (total) => documentTotals([{ qty: 1, price: total, discount: 0 }]);

  it('rounds the payable DOWN below half a rupee', () => {
    expect(at(117.49).payable).toBe(117);
    expect(at(117.49).roundOff).toBe(-0.49);
  });

  it('rounds the payable UP from half a rupee', () => {
    expect(at(117.5).payable).toBe(118);
    expect(at(117.5).roundOff).toBe(0.5);
  });

  it('leaves a whole-rupee total untouched', () => {
    expect(at(1298).payable).toBe(1298);
    expect(at(1298).roundOff).toBe(0);
  });

  it('never alters the tax — GSTR-1 figures must survive intact', () => {
    const items = [{ qty: 3, price: 33.33, discount: 0, cgst: 9, sgst: 9 }];
    const t = documentTotals(items);
    // Payable moved, tax did not.
    expect(t.payable).not.toBe(t.total);
    expect(t.cgst).toBe(round2(lineCgst(items[0])));
    expect(t.sgst).toBe(round2(lineSgst(items[0])));
    expect(t.totalTax).toBe(round2(t.cgst + t.sgst));
  });

  it('payable = total + roundOff, exactly', () => {
    for (const p of [0.01, 0.49, 0.5, 0.99, 117.99, 1500.01, 9999.5]) {
      const t = at(p);
      expect(round2(t.total + t.roundOff)).toBe(t.payable);
      expect(Math.abs(t.roundOff)).toBeLessThanOrEqual(0.5);
    }
  });

  it('rounds to nearest, so it does not drift one way over many documents', () => {
    // 100 totals spread evenly across the paise range: the adjustments should
    // very nearly cancel rather than accumulating against the shop.
    let net = 0;
    for (let i = 0; i < 100; i++) net += at(100 + i / 100).roundOff;
    expect(Math.abs(net)).toBeLessThan(1);
  });
});

describe('documentFigures (saved documents)', () => {
  const items = [{ qty: 1, price: 117.99, discount: 0 }];

  it('uses the stored round-off for newer records', () => {
    const f = documentFigures({ items, total: 118, roundOff: 0.01 });
    expect(f.payable).toBe(118);
    expect(f.roundOff).toBe(0.01);
    expect(f.legacy).toBe(false);
  });

  it('leaves pre-round-off records exactly as they were settled', () => {
    // No roundOff field: the stored total stands, and no adjustment is shown.
    const f = documentFigures({ items, total: 117.99 });
    expect(f.payable).toBe(117.99);
    expect(f.roundOff).toBe(0);
    expect(f.legacy).toBe(true);
  });

  it('survives a malformed document without throwing', () => {
    expect(documentFigures({}).payable).toBe(0);
    expect(documentFigures().roundOff).toBe(0);
  });
});

describe('GSTIN validation', () => {
  const VALID = "33AACCA1234A1Z5";

  it('accepts a well-formed GSTIN', () => {
    expect(isValidGstin(VALID)).toBe(true);
  });

  it('normalises case and stray spaces before checking', () => {
    expect(isValidGstin(" 33aacca1234a1z5 ")).toBe(true);
    expect(normalizeGstin(" 33aacca1234a1z5 ")).toBe(VALID);
  });

  it('flags the ways people get it wrong — to warn, not to block', () => {
    expect(isValidGstin("33AACCA1234A1Z")).toBe(false);    // 14 chars
    expect(isValidGstin("33AACCA1234A1Z55")).toBe(false);  // 16 chars
    expect(isValidGstin("AA33ACCA1234A1Z5")).toBe(false);  // state code not numeric
    expect(isValidGstin("33AACCA1234A1X5")).toBe(false);   // 14th char must be Z
    expect(isValidGstin("")).toBe(false);
    expect(isValidGstin(null)).toBe(false);
    expect(isValidGstin(undefined)).toBe(false);
  });

  it('reads the state code off the front', () => {
    expect(gstinStateCode(VALID)).toBe("33");
    expect(gstinStateCode("")).toBe("");
  });

  it('separates "looks right" from "was entered"', () => {
    expect(hasGstin(VALID)).toBe(true);
    expect(hasGstin("whatever")).toBe(true);   // present but malformed
    expect(hasGstin("   ")).toBe(false);
    expect(hasGstin("")).toBe(false);
    expect(hasGstin(null)).toBe(false);
  });

  it('classifies as B2B on a GSTIN being PRESENT, not well-formed', () => {
    // A typo must not silently reclassify a B2B sale as retail, which would
    // then be filed in aggregate instead of invoice-wise.
    expect(isB2B({ buyerGstin: VALID })).toBe(true);
    expect(isB2B({ buyerGstin: "33AACCA12" })).toBe(true);
    expect(isB2B({ buyerGstin: "" })).toBe(false);
    expect(isB2B({})).toBe(false);
    expect(isB2B()).toBe(false);
  });
});

describe('invoice numbering', () => {
  it('runs B2B and retail as separate series', () => {
    const existing = [{ id: 'INV-001' }, { id: 'INV-002' }, { id: 'B2B-INV-001' }];
    expect(newInvId(existing)).toBe('INV-003');
    expect(newInvId(existing, { b2b: true })).toBe('B2B-INV-002');
  });

  it('never counts a B2B number as a retail one', () => {
    // An unanchored /INV-(\d+)/ would read "B2B-INV-009" as retail 9 and
    // jump the retail series to 010, leaving a gap in a statutory sequence.
    expect(newInvId([{ id: 'B2B-INV-009' }])).toBe('INV-001');
  });

  it('still recognises a suffixed legacy id, so a number is never reissued', () => {
    expect(newInvId([{ id: 'INV-001-abc' }])).toBe('INV-002');
    expect(newInvId([{ id: 'B2B-INV-004-x' }], { b2b: true })).toBe('B2B-INV-005');
  });

  it('starts each series at 001', () => {
    expect(newInvId([])).toBe('INV-001');
    expect(newInvId([], { b2b: true })).toBe('B2B-INV-001');
  });

  it('survives malformed or missing ids', () => {
    expect(newInvId([{ id: null }, {}, { id: 'nonsense' }])).toBe('INV-001');
    expect(newInvId()).toBe('INV-001');
  });
});

describe('b2bSalesRows (GSTR-1 B2B table)', () => {
  const customers = [{ id: 1, name: 'Acme Traders' }];
  const line = { qty: 1, price: 100, discount: 0, cgst: 9, sgst: 9 };
  const invoices = [
    { id: 'B2B-INV-002', date: '2026-11-20', customerId: 1, buyerGstin: '33AACCA1234A1Z5', items: [line], total: 118, roundOff: 0 },
    { id: 'INV-001', date: '2026-11-10', customerId: 1, items: [line], total: 118, roundOff: 0 },           // B2C
    { id: 'B2B-INV-001', date: '2026-11-05', customerId: 1, buyerGstin: 'ODDGSTIN', items: [line], total: 118, roundOff: 0 },
  ];

  it('includes only B2B invoices', () => {
    const { rows } = b2bSalesRows(invoices, customers);
    expect(rows.map((r) => r.id)).toEqual(['B2B-INV-001', 'B2B-INV-002']);
  });

  it('is ordered by date, as a return expects', () => {
    const { rows } = b2bSalesRows(invoices, customers);
    expect(rows.map((r) => r.date)).toEqual(['2026-11-05', '2026-11-20']);
  });

  it('carries one row per invoice with the buyer and the tax split', () => {
    const r = b2bSalesRows(invoices, customers).rows[1];
    expect(r.customer).toBe('Acme Traders');
    expect(r.gstin).toBe('33AACCA1234A1Z5');
    expect(r.taxable).toBe(100);
    expect(r.cgst).toBe(9);
    expect(r.sgst).toBe(9);
    expect(r.total).toBe(118);
    expect(r.slabs).toEqual([18]);
  });

  it('flags a malformed GSTIN without excluding the sale', () => {
    // It still has to be filed; the buyer's credit is what is at risk.
    const { rows, totals } = b2bSalesRows(invoices, customers);
    expect(rows.find((r) => r.id === 'B2B-INV-001').gstinLooksValid).toBe(false);
    expect(totals.suspect).toBe(1);
  });

  it('totals the rows it returned', () => {
    const { rows, totals } = b2bSalesRows(invoices, customers);
    expect(totals.invoices).toBe(2);
    expect(totals.taxable).toBe(round2(rows.reduce((t, r) => t + r.taxable, 0)));
    expect(totals.tax).toBe(round2(totals.cgst + totals.sgst));
  });

  it('handles empty and malformed input', () => {
    expect(b2bSalesRows().rows).toEqual([]);
    expect(b2bSalesRows([], []).totals.invoices).toBe(0);
    expect(b2bSalesRows([{ buyerGstin: '33AACCA1234A1Z5' }], []).rows[0].customer).toBe('—');
  });
});

describe('invoiceCOGS', () => {
  it('sums qty × frozen line cost', () => {
    const inv = { items: [
      { qty: 2, cost: 50 },
      { qty: 1, cost: 30 },
    ] };
    expect(invoiceCOGS(inv)).toBe(130);
  });
  it('falls back to a cost lookup for legacy lines without a frozen cost', () => {
    const inv = { items: [
      { qty: 2, cost: 50 },          // frozen → 100
      { qty: 3, itemId: 'X' },       // legacy → lookup 10 → 30
    ] };
    const lookup = (l) => (l.itemId === 'X' ? 10 : 0);
    expect(invoiceCOGS(inv, lookup)).toBe(130);
  });
  it('prefers the frozen cost over the lookup', () => {
    const inv = { items: [{ qty: 1, cost: 7, itemId: 'X' }] };
    expect(invoiceCOGS(inv, () => 999)).toBe(7);
  });
  it('treats missing cost with no lookup as 0 (not NaN)', () => {
    expect(invoiceCOGS({ items: [{ qty: 5 }] })).toBe(0);
    expect(invoiceCOGS({})).toBe(0);
    expect(invoiceCOGS(null)).toBe(0);
  });
});

describe('invoice reconciliation invariants', () => {
  // Mirrors how InvoicesPage/PurchasesPage build a saved invoice: round base
  // and tax to paise, then derive the total from them.
  const buildInvoice = (items) => {
    const sub = round2(items.reduce((s, l) => s + lineBase(l), 0));
    const tax = round2(items.reduce((s, l) => s + lineTax(l), 0));
    const total = round2(sub + tax);
    const cogs = round2(items.reduce((s, l) => s + lineCost(l), 0));
    return { items, subtotal: sub, totalTax: tax, total, cogs };
  };

  it('subtotal + totalTax always equals total exactly', () => {
    const cases = [
      [{ qty: 3, price: 33.33, discount: 0, cgst: 9, sgst: 9, cost: 20 }],
      [{ qty: 7, price: 14.99, discount: 5, cgst: 6, sgst: 6, cost: 9 },
       { qty: 2, price: 100, discount: 0, cgst: 9, sgst: 9, cost: 70 }],
      [{ qty: 1, price: 0.01, discount: 0, cgst: 2.5, sgst: 2.5, cost: 0 }],
    ];
    for (const items of cases) {
      const inv = buildInvoice(items);
      expect(round2(inv.subtotal + inv.totalTax)).toBe(inv.total);
    }
  });

  it('gross profit = taxable sales − COGS', () => {
    const inv = buildInvoice([{ qty: 4, price: 100, discount: 0, cgst: 9, sgst: 9, cost: 60 }]);
    expect(inv.subtotal).toBe(400);          // pre-tax sales
    expect(inv.cogs).toBe(240);              // 4 × 60
    expect(inv.subtotal - inv.cogs).toBe(160); // gross profit
  });
});

// ── Buyer GSTIN: presence vs format ─────────────────────────────────────────
// The buyer GSTIN is mandatory on a B2B invoice but deliberately NOT
// format-restricted. Two bugs have now come from deciding "is this B2B?" with
// isValidGstin instead of hasGstin: the first dropped the GSTIN on save, so
// B2B invoices stored as B2C and vanished from the report; the second hid it
// on the printed tax invoice, which is the buyer's input-tax-credit document.
// These assertions pin the distinction so the next edit can't conflate them.
describe('GSTIN presence is not GSTIN validity', () => {
  const malformed = '567898576454';   // 12 chars — real data, entered by hand
  const wellFormed = '33AACCA1234A1Z5';

  it('treats a malformed but present GSTIN as B2B', () => {
    expect(hasGstin(malformed)).toBe(true);
    expect(isValidGstin(malformed)).toBe(false);
    expect(isB2B({ buyerGstin: malformed })).toBe(true);
  });

  it('treats blank and whitespace-only as B2C', () => {
    for (const v of ['', '   ', null, undefined]) {
      expect(hasGstin(v), String(v)).toBe(false);
      expect(isB2B({ buyerGstin: v }), String(v)).toBe(false);
    }
  });

  it('still reports a malformed number as suspect, without excluding it', () => {
    const rows = b2bSalesRows(
      [{ id: 'B2B-INV-001', date: '2026-11-29', buyerGstin: malformed, items: [] },
       { id: 'B2B-INV-002', date: '2026-11-29', buyerGstin: wellFormed, items: [] }],
      []
    );
    expect(rows.rows).toHaveLength(2);              // both file
    expect(rows.totals.suspect).toBe(1);            // one is flagged
    expect(rows.rows.find(r => r.id === 'B2B-INV-001').gstinLooksValid).toBe(false);
  });
});
