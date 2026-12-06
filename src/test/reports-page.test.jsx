/**
 * Reports page.
 *
 * The brief was "same design, don't remove current data" — so the thing worth
 * guarding is not the new overview row, it is that nothing the page already
 * reported got dropped on the way to it.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { execFileSync } from 'child_process';

const ROOT = join(__dirname, '..', '..');
const REL = 'src/pages/ReportsPage.jsx';
const current = readFileSync(join(ROOT, REL), 'utf8');

/** The page as it was before the redesign. */
const original = execFileSync('git', ['show', `HEAD:${REL}`], { cwd: ROOT, encoding: 'utf8' });

const panelTitles = (src) => (src.match(/<Card title="([^"]+)"/g) || []).map((m) => m.slice(13, -1));

describe('the redesign kept everything the page already reported', () => {
  it('keeps every panel', () => {
    const before = panelTitles(original);
    expect(before.length).toBeGreaterThan(0);
    expect(panelTitles(current)).toEqual(expect.arrayContaining(before));
  });

  it('keeps every figure the KPI strip carried', () => {
    // The four new headline tiles do NOT cover other-expenses or the
    // paid/due split, so the original strip stays rather than being replaced.
    for (const label of ['Sales Total', 'Sales Paid', 'Purchases', 'Other Expenses', 'Net Profit']) {
      expect(current, `KPI "${label}"`).toContain(`label="${label}"`);
    }
  });

  it('keeps the exports and the period filter', () => {
    for (const fn of ['exportExcel', 'exportGstCsv', 'exportB2bCsv']) {
      expect(current, fn).toContain(fn);
    }
    expect(current).toMatch(/\["today", "month", "custom", "all"\]/);
  });

  it('keeps every derived figure the page computed', () => {
    const derived = [
      'salesTotal', 'salesTaxable', 'salesPaid', 'salesDue', 'cogsTotal',
      'purTotal', 'purPaid', 'purDue', 'expTotal', 'grossProfit', 'netProfit',
      'cashProfit', 'margin', 'byCustomer', 'byItem', 'expenseByCategory',
    ];
    for (const name of derived) {
      expect(current, `derived value ${name}`).toMatch(new RegExp(`\\b${name}\\b`));
    }
  });

  it('wraps every section so all of them animate', () => {
    // The chart overview that briefly sat on top of this page was removed on
    // request; the section reveal stayed, because that was asked for
    // separately and applies to the original panels too.
    const opens = (current.match(/<Section\b/g) || []).length;
    const closes = (current.match(/<\/Section>/g) || []).length;
    expect(opens).toBe(closes);
    expect(opens).toBeGreaterThanOrEqual(5);
  });

  it('is back to the original KPI strip, with no chart kit left behind', () => {
    for (const gone of ['StatCard', 'ColumnChart', 'ArcChart', 'compactCurrency', 'headlineStats']) {
      expect(current, `${gone} should be gone`).not.toContain(gone);
    }
    expect(current).toContain('md:grid-cols-5');
  });
});
