/**
 * GSTR-1 and GSTR-3B arithmetic.
 *
 * These figures are filed with the government and the shopkeeper signs for
 * them, so the tests are about the ways the sums can be wrong rather than
 * about the shape of the output: tax claimed on the wrong head, a credit
 * netted where it may not be, a 0% line counted as taxable, an invoice range
 * sorted as text.
 */
import { describe, it, expect } from 'vitest';
import {
  gstr1, gstr3b, documentSummary, interStateFlags, uqcOf, gstDate, slabOf,
  b2bCsvRows, B2B_HEADERS, gstr3bCsvRows,
} from '../utils/gstReturns';

/** qty × price with the given rate split evenly across CGST and SGST. */
const line = (price, rate, extra = {}) => ({
  itemId: extra.itemId ?? 1, name: extra.name || 'urea', qty: extra.qty ?? 1,
  price, discount: 0, cgst: rate / 2, sgst: rate / 2, ...extra,
});

const invoice = (id, items, extra = {}) => ({
  id, customerId: 1, date: '2026-11-10', items, total: 0, roundOff: 0, ...extra,
});

const TN_GSTIN = '33AAAAA0000A1Z5';
const KA_GSTIN = '29AAAAA0000A1Z5';

describe('slabs', () => {
  it('names the combined rate, the way a return does', () => {
    expect(slabOf({ cgst: 9, sgst: 9 })).toBe(18);
    expect(slabOf({ cgst: 2.5, sgst: 2.5 })).toBe(5);
    expect(slabOf({})).toBe(0);
  });
});

describe('B2B — table 4A', () => {
  it('reports one row per invoice per rate, not per line', () => {
    const inv = invoice('INV-1', [line(100, 18), line(200, 18), line(50, 5)], { buyerGstin: TN_GSTIN });
    const r = gstr1([inv], [{ id: 1, name: 'Agro Ltd' }]);
    expect(r.b2b).toHaveLength(2);
    const at18 = r.b2b.find((x) => x.rate === 18);
    expect(at18.taxable).toBe(300);
    expect(at18.cgst).toBe(27);
    expect(at18.sgst).toBe(27);
    expect(r.b2b.find((x) => x.rate === 5).taxable).toBe(50);
  });

  it('carries the buyer name and the invoice number', () => {
    const r = gstr1([invoice('INV-7', [line(100, 18)], { buyerGstin: TN_GSTIN })], [{ id: 1, name: 'Agro Ltd' }]);
    expect(r.b2b[0]).toMatchObject({ id: 'INV-7', customer: 'Agro Ltd', gstin: TN_GSTIN });
  });

  it('sends a malformed GSTIN to B2C rather than filing it as B2B', () => {
    // A typo'd GSTIN that the portal would reject must not be uploaded as a
    // B2B row; the tax is still right, the buyer simply gets no credit.
    const r = gstr1([invoice('INV-1', [line(100, 18)], { buyerGstin: 'NOTAGSTIN' })], []);
    expect(r.b2b).toHaveLength(0);
    expect(r.b2cs).toHaveLength(1);
    expect(r.b2cs[0].taxable).toBe(100);
  });

  it('counts invoices, not rows, in its total', () => {
    const inv = invoice('INV-1', [line(100, 18), line(50, 5)], { buyerGstin: TN_GSTIN });
    expect(gstr1([inv], []).b2bTotals.invoices).toBe(1);
  });
});

describe('B2CS — table 7', () => {
  it('aggregates counter sales by rate', () => {
    const r = gstr1([
      invoice('INV-1', [line(100, 18)]),
      invoice('INV-2', [line(300, 18)]),
      invoice('INV-3', [line(200, 5)]),
    ], []);
    expect(r.b2cs.map((x) => x.rate)).toEqual([5, 18]);
    expect(r.b2cs.find((x) => x.rate === 18).taxable).toBe(400);
  });

  it('counts an invoice once per rate, however many lines it has', () => {
    // Three 18% lines on one bill is ONE invoice against the 18% row. Counting
    // lines would overstate the document count on the return.
    const r = gstr1([invoice('INV-1', [line(10, 18), line(20, 18), line(30, 18)])], []);
    expect(r.b2cs[0].invoices).toBe(1);
  });

  it('places the supply in the store\'s own state', () => {
    const r = gstr1([invoice('INV-1', [line(100, 18)])], [], { stateCode: '29' });
    expect(r.b2cs[0].pos).toBe('29');
  });
});

describe('HSN — table 12', () => {
  const items = [
    { id: 1, name: 'urea', hsnCode: '3102', unit: 'Bag' },
    { id: 2, name: 'spray', hsnCode: '3808', unit: 'Litre' },
    { id: 3, name: 'rope', unit: 'Piece' },        // no HSN
  ];

  it('groups by code, rate and unit, summing quantity', () => {
    const r = gstr1([
      invoice('INV-1', [line(100, 18, { itemId: 1, qty: 2 })]),
      invoice('INV-2', [line(100, 18, { itemId: 1, qty: 3 })]),
    ], [], { items });
    const row = r.hsn.find((h) => h.hsn === '3102');
    expect(row.qty).toBe(5);
    expect(row.taxable).toBe(500);
    expect(row.uqc).toBe('BAG-BAGS');
  });

  it('keeps the same code on different rates apart', () => {
    const r = gstr1([invoice('INV-1', [
      line(100, 18, { itemId: 1 }), line(100, 5, { itemId: 1 }),
    ])], [], { items });
    expect(r.hsn.filter((h) => h.hsn === '3102')).toHaveLength(2);
  });

  it('flags lines with no HSN instead of dropping them', () => {
    const r = gstr1([invoice('INV-1', [line(100, 18, { itemId: 3, name: 'rope' })])], [], { items });
    expect(r.missingHsnLines).toBe(1);
    expect(r.hsn[0].taxable).toBe(100);   // still reported — the sale happened
  });

  it('covers B2B and B2C alike', () => {
    const r = gstr1([
      invoice('INV-1', [line(100, 18, { itemId: 1 })], { buyerGstin: TN_GSTIN }),
      invoice('INV-2', [line(100, 18, { itemId: 1 })]),
    ], [], { items });
    expect(r.hsn.find((h) => h.hsn === '3102').taxable).toBe(200);
  });
});

describe('UQC', () => {
  it('maps the shop\'s unit names to the return\'s codes', () => {
    expect(uqcOf('Piece')).toBe('PCS-PIECES');
    expect(uqcOf('kg')).toBe('KGS-KILOGRAMS');
    expect(uqcOf('Litre')).toBe('LTR-LITRES');
  });
  it('falls back to OTHERS rather than inventing a code', () => {
    expect(uqcOf('sachet')).toBe('OTH-OTHERS');
    expect(uqcOf('')).toBe('OTH-OTHERS');
    expect(uqcOf(undefined)).toBe('OTH-OTHERS');
  });
});

describe('documents issued — table 13', () => {
  it('sorts by number, not as text', () => {
    // "INV-9" > "INV-10" as a string. Sorting that way reports a range that
    // leaves most of the month's bills outside it.
    const d = documentSummary([{ id: 'INV-9' }, { id: 'INV-10' }, { id: 'INV-2' }]);
    expect(d.from).toBe('INV-2');
    expect(d.to).toBe('INV-10');
    expect(d.total).toBe(3);
  });

  it('reports nothing cancelled, because the app cannot cancel', () => {
    expect(documentSummary([{ id: 'INV-1' }]).cancelled).toBe(0);
  });
});

describe('inter-state sales', () => {
  it('flags a registered buyer in another state', () => {
    const flags = interStateFlags([invoice('INV-1', [line(100, 18)], { buyerGstin: KA_GSTIN })], '33');
    expect(flags).toHaveLength(1);
    expect(flags[0]).toMatchObject({ id: 'INV-1', buyerState: '29' });
  });

  it('says nothing about a buyer in the home state', () => {
    expect(interStateFlags([invoice('INV-1', [line(100, 18)], { buyerGstin: TN_GSTIN })], '33')).toHaveLength(0);
  });

  it('says nothing about an unregistered buyer, who has no state', () => {
    expect(interStateFlags([invoice('INV-1', [line(100, 18)])], '33')).toHaveLength(0);
  });
});

describe('GSTR-3B', () => {
  it('keeps 0% sales out of the taxable box and in the nil box', () => {
    const s = gstr3b([invoice('INV-1', [line(100, 18), line(400, 0)])], []);
    expect(s.outward.taxable).toBe(100);
    expect(s.outward.cgst).toBe(9);
    expect(s.nilRated.taxable).toBe(400);
  });

  it('takes input credit from the period\'s purchases', () => {
    const s = gstr3b([], [{ id: 'PUR-1', items: [line(1000, 18)] }]);
    expect(s.itc.cgst).toBe(90);
    expect(s.itc.sgst).toBe(90);
    expect(s.itc.taxable).toBe(1000);
  });

  it('nets each head on its own — CGST credit cannot pay SGST', () => {
    // The case that matters: a lopsided purchase, e.g. a bill where only the
    // central half was recorded. Netting the two heads together would show
    // nothing to pay when ₹50 of SGST is genuinely due.
    const sales = [invoice('INV-1', [line(1000, 0, { cgst: 5, sgst: 5 })])];   // 50 CGST, 50 SGST
    const buys = [{ id: 'PUR-1', items: [line(1000, 0, { cgst: 20, sgst: 0 })] }]; // 200 CGST, 0 SGST
    const s = gstr3b(sales, buys);
    expect(s.payable.cgst).toBe(0);
    expect(s.payable.sgst).toBe(50);
    expect(s.totalPayable).toBe(50);
    expect(s.carried.cgst).toBe(150);
    expect(s.carried.sgst).toBe(0);
  });

  it('never shows a negative liability', () => {
    const s = gstr3b([invoice('INV-1', [line(100, 18)])], [{ id: 'PUR-1', items: [line(10000, 18)] }]);
    expect(s.payable.cgst).toBe(0);
    expect(s.payable.sgst).toBe(0);
    expect(s.carried.cgst).toBeGreaterThan(0);
  });

  it('charges tax on an unpaid invoice, because GST follows the bill', () => {
    const unpaid = invoice('INV-1', [line(1000, 18)], { paidAmount: 0, status: 'unpaid' });
    expect(gstr3b([unpaid], []).outward.cgst).toBe(90);
  });

  it('files a nil return cleanly when nothing happened', () => {
    const s = gstr3b([], []);
    expect(s.outward).toMatchObject({ taxable: 0, cgst: 0, sgst: 0 });
    expect(s.totalPayable).toBe(0);
  });
});

describe('the two returns agree with each other', () => {
  it('GSTR-1 turnover equals 3B taxable plus 3B nil-rated', () => {
    // If these drift apart the portal will say so, and it is the kind of gap
    // that is very hard to find afterwards.
    const invoices = [
      invoice('INV-1', [line(100, 18), line(250, 5)], { buyerGstin: TN_GSTIN }),
      invoice('INV-2', [line(75.5, 18), line(300, 0)]),
      invoice('INV-3', [line(33.33, 5, { qty: 3 })]),
    ];
    const one = gstr1(invoices, []);
    const b = gstr3b(invoices, []);
    expect(one.totals.taxable).toBeCloseTo(b.outward.taxable + b.nilRated.taxable, 2);
    expect(one.totals.cgst).toBeCloseTo(b.outward.cgst, 2);
    expect(one.totals.sgst).toBeCloseTo(b.outward.sgst, 2);
  });
});

describe('export shapes', () => {
  it('writes the date the way the portal reads it', () => {
    expect(gstDate('2026-11-09')).toBe('09-11-2026');
    expect(gstDate('2026-11-09 14:30')).toBe('09-11-2026');
    expect(gstDate('')).toBe('');
  });

  it('emits one CSV field per column heading', () => {
    const r = gstr1([invoice('INV-1', [line(100, 18)], { buyerGstin: TN_GSTIN })], []);
    const rows = b2bCsvRows(r.b2b);
    expect(rows[0]).toHaveLength(B2B_HEADERS.length);
  });

  it('puts the 3B boxes out in filing order', () => {
    const rows = gstr3bCsvRows(gstr3b([invoice('INV-1', [line(100, 18)])], []));
    expect(rows.map((r) => r[0])).toEqual(['3.1(a)', '3.1(c)', '4(A)(5)', '6.1', '']);
  });
});
