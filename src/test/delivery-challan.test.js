/**
 * The printed delivery challan.
 *
 * This document leaves the shop with the goods and is counted against by
 * whoever receives them, so two things matter more than they would on screen:
 * every interpolated field must be escaped (item names arrive from Excel
 * imports), and a quantity must carry its unit.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const src = () => readFileSync(resolve(root, 'src/pages/InvoicesPage.jsx'), 'utf8');

/** The body of printDeliveryChallan. */
const challan = () => {
  const s = src();
  const start = s.indexOf('const printDeliveryChallan');
  return s.slice(start, s.indexOf('const getDatePart', start));
};

describe('delivery challan', () => {
  it('escapes every user-supplied field it interpolates', () => {
    // Item names come from Excel imports and customer/store details are free
    // text; unescaped, either could inject script into the print window.
    const c = challan();
    for (const field of ['custName', 'custAddr', 'custPhone', 'storeName', 'storeAddr', 'storePhone', 'storeEmail']) {
      const decl = c.match(new RegExp(`const ${field} = ([^;]+);`));
      expect(decl, `${field} is not declared`).toBeTruthy();
      expect(decl[1], `${field} is interpolated without escaping`).toMatch(/esc\(/);
    }
    expect(c).toMatch(/esc\(l\.name\)/);
  });

  it('prints the unit alongside the quantity', () => {
    // "6" and "6 Bag" are different instructions to whoever counts the load.
    // The unit is not frozen on the line, so it comes from the item master —
    // the same lookup the printed invoice uses.
    const c = challan();
    expect(c).toMatch(/const unitOf = \(l\) =>/);
    expect(c).toMatch(/items\.find\(\(it\) => String\(it\.id\) === String\(l\.itemId\)\)\?\.unit/);
    expect(c).toMatch(/\$\{esc\(l\.qty\)\} \$\{unitOf\(l\)\}/);
  });

  it('states the consignment total so the receiver can verify it', () => {
    const c = challan();
    expect(c).toMatch(/const totalQty = inv\.items\.reduce/);
    expect(c).toMatch(/Consignment/);
    expect(c).toMatch(/lines? delivered|line\$\{/);
  });

  it('shows store and customer contact details when they exist', () => {
    // They were absent from a printed challan only because the records were
    // empty — the template has always carried them, conditionally.
    const c = challan();
    expect(c).toMatch(/\$\{custAddr \? /);
    expect(c).toMatch(/\$\{custPhone \? /);
    expect(c).toMatch(/\$\{storeAddr\}/);
  });

  it('keeps both signature lines', () => {
    const c = challan();
    expect(c).toMatch(/Delivered By/);
    expect(c).toMatch(/Received By \(Customer Signature\)/);
  });

  it('tells the user when the popup was blocked instead of failing silently', () => {
    expect(challan()).toMatch(/Popup blocked/);
  });
});
