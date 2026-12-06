// ── Period comparison ─────────────────────────────────────────────────────────
// Month-over-month figures for the page summary strips.
//
// The rule this module exists to enforce: a delta is only ever shown when it
// can be DERIVED from dated records the app actually stores. Stock value, for
// instance, has no history — the app keeps the current stock level and nothing
// else — so "stock value is down 4.3%" is unknowable, and inventing it would
// put a fabricated number next to real money. Those tiles get no delta at all.
//
// Everything here works off the record's own date string, in the same
// "YYYY-MM-DD" / "YYYY-MM-DDTHH:mm" / "YYYY-MM-DD HH:mm" shapes the rest of
// the app writes.

import { num, today } from "./helpers";

/** Date part of any of the stored timestamp shapes. */
export const datePart = (d) => (d ? String(d).split(" ")[0].split("T")[0] : "");

/** "YYYY-MM" for a stored date. */
export const monthOf = (d) => datePart(d).slice(0, 7);

/** "YYYY-MM" for today. */
export const currentMonth = () => today().slice(0, 7);

/** "YYYY-MM" for the month before `key` (defaults to this month). */
export function previousMonth(key = currentMonth()) {
  const [y, m] = key.split("-").map(Number);
  if (!y || !m) return "";
  const d = new Date(y, m - 1, 1);
  d.setMonth(d.getMonth() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/**
 * Sums `valueOf` over the records falling in a given month.
 * @param {Array} records
 * @param {(r:any)=>string} dateOf
 * @param {(r:any)=>number} valueOf  defaults to counting records
 */
export function sumForMonth(records, dateOf, valueOf = () => 1, key = currentMonth()) {
  let total = 0;
  for (const r of records || []) {
    if (monthOf(dateOf(r)) === key) total += num(valueOf(r));
  }
  return total;
}

/**
 * Month-over-month comparison.
 * @returns {{current:number, previous:number, pct:number|null, diff:number}}
 *   `pct` is null when there is no previous figure to compare against —
 *   "up 100%" from zero is noise, not information.
 */
export function monthOverMonth(records, dateOf, valueOf = () => 1) {
  const thisKey = currentMonth();
  const lastKey = previousMonth(thisKey);
  const current = sumForMonth(records, dateOf, valueOf, thisKey);
  const previous = sumForMonth(records, dateOf, valueOf, lastKey);
  const pct = previous > 0 ? ((current - previous) / previous) * 100 : null;
  return { current, previous, pct, diff: current - previous };
}

/**
 * Formats a delta for a tile.
 *
 * `goodWhenUp` flips which direction is green: more sales is good, more
 * expenses is not. Returning null means "say nothing", which is what every
 * figure without real history gets.
 *
 * @returns {{text:string, tone:'up'|'down'|'flat'}|null}
 */
export function formatDelta(pct, { goodWhenUp = true, digits = 1 } = {}) {
  if (pct == null || !Number.isFinite(pct)) return null;
  const rounded = Number(pct.toFixed(digits));
  if (rounded === 0) return { text: "— 0%", tone: "flat" };
  const better = rounded > 0 ? goodWhenUp : !goodWhenUp;
  return {
    text: `${rounded > 0 ? "▲" : "▼"} ${Math.abs(rounded)}%`,
    tone: better ? "up" : "down",
  };
}

/** Same, for an absolute money/count change rather than a percentage. */
export function formatDiff(diff, format, { goodWhenUp = true } = {}) {
  if (diff == null || !Number.isFinite(diff) || diff === 0) return null;
  const better = diff > 0 ? goodWhenUp : !goodWhenUp;
  return {
    text: `${diff > 0 ? "▲" : "▼"} ${format ? format(Math.abs(diff)) : Math.abs(diff)}`,
    tone: better ? "up" : "down",
  };
}

export default { datePart, monthOf, currentMonth, previousMonth, sumForMonth, monthOverMonth, formatDelta, formatDiff };
